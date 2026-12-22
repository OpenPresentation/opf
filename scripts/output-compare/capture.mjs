// Draws prepared slides at one pixel per slide unit in each engine (docs/output-comparison.md). Every engine gets the same SVG
// with its fonts embedded, a white page and a device scale of 1, twice: whole, and with its text hidden.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { root } from "./set.mjs";

const fromRender = createRequire(path.join(root, "packages/render/package.json"));
export const sharp = fromRender("sharp");
const distribution = (file) => import(pathToFileURL(path.join(root, "packages/render/dist", file)).href);

/**
 * The engines, in order. `reference` is what an engine is compared with in the same run: browsers with Chromium (color emoji),
 * Chromium and the PDF with the Node PNG that the golden gate pins.
 */
export const ENGINES = Object.freeze({
  "node-png": { label: "Node PNG (resvg)", reference: null },
  chromium: { label: "Chromium", reference: "node-png" },
  firefox: { label: "Firefox", reference: "chromium" },
  webkit: { label: "WebKit (Playwright, not Safari)", reference: "chromium" },
  "browser-png": { label: "Browser PNG export (Chromium)", reference: "chromium" },
  pdf: { label: "Vector PDF (PDFium)", reference: "node-png" },
});

const version = (name) => fromRender(`${name}/package.json`).version;
export const page = (svg) => `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;background:#fff;overflow:hidden}svg{display:block}</style></head><body>${svg}</body></html>`;

/** The page is drawn when its images are decoded and every face it uses is loaded; a face that failed is an error, not a picture. */
async function settle(tab) {
  const failed = await tab.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.querySelectorAll("image")].map((node) => {
      const picture = new Image();
      picture.src = node.href?.baseVal || node.getAttribute("href") || node.getAttribute("xlink:href") || "";
      return picture.decode().catch(() => {});
    }));
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    return [...document.fonts].filter((face) => face.status === "error" || face.status === "loading").map((face) => `${face.family} ${face.weight}: ${face.status}`);
  });
  if (failed.length) throw new Error(`fonts did not load: ${failed.join(", ")}`);
}

async function openBrowser(name) {
  const playwright = fromRender("playwright");
  const executablePath = process.env[`OPF_COMPARE_${name.toUpperCase()}`] || undefined;
  // Grayscale text smoothing without hinting, as the other engines draw it: colored edges would hide what differs.
  return playwright[name].launch({ executablePath, ...(name === "chromium" ? { args: ["--disable-lcd-text", "--font-render-hinting=none"] } : {}) });
}

async function browserEngine(name) {
  const browser = await openBrowser(name);
  const directory = mkdtempSync(path.join(tmpdir(), "opf-compare-"));
  const context = await browser.newContext({ deviceScaleFactor: 1, colorScheme: "light", reducedMotion: "reduce" });
  await context.route(/^https?:/u, (route) => route.abort());
  const tab = await context.newPage();
  return {
    version: browser.version(),
    async draw(svg, { width, height }) {
      const file = path.join(directory, "slide.html");
      writeFileSync(file, page(svg));
      await tab.setViewportSize({ width: Math.ceil(width), height: Math.ceil(height) });
      await tab.goto(pathToFileURL(file).href);
      await settle(tab);
      return tab.screenshot({ type: "png", animations: "disabled" });
    },
    async close() {
      await browser.close();
      rmSync(directory, { recursive: true, force: true });
    },
  };
}

async function browserPngEngine() {
  const { build } = fromRender("esbuild");
  const bundle = await build({
    stdin: { contents: "import {toPng} from './dist/export-browser.js';window.opfToPng=async(svg)=>{const bytes=await toPng(svg,{scale:1});let text='';for(let i=0;i<bytes.length;i+=8192)text+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(text);};", resolveDir: path.join(root, "packages/render"), loader: "js" },
    bundle: true, platform: "browser", format: "iife", write: false, logLevel: "error",
  });
  const browser = await openBrowser("chromium");
  const context = await browser.newContext({ deviceScaleFactor: 1 });
  await context.route(/^https?:/u, (route) => route.abort());
  const tab = await context.newPage();
  await tab.setContent("<!doctype html><meta charset=utf-8>");
  await tab.addScriptTag({ content: bundle.outputFiles[0].text });
  return {
    version: browser.version(),
    draw: async (svg) => Buffer.from(await tab.evaluate((source) => window.opfToPng(source), svg), "base64"),
    close: () => browser.close(),
  };
}

async function nodePngEngine() {
  const { toPng } = await distribution("index.js");
  return { version: version("@resvg/resvg-js"), draw: (svg, { fontFiles }) => toPng(svg, { scale: 1, fonts: { fontFiles, useBundledFonts: false } }), close() {} };
}

async function pdfEngine() {
  const { toPdf } = await distribution("index.js");
  const { PDFiumLibrary } = await import(pathToFileURL(fromRender.resolve("@hyzyla/pdfium")).href);
  const library = await PDFiumLibrary.init();
  return {
    version: `@hyzyla/pdfium ${version("@hyzyla/pdfium")}`,
    async draw(svg, { width, height, fontFiles }) {
      const bytes = await toPdf([svg], { fonts: { fontFiles, useBundledFonts: false } });
      const document = await library.loadDocument(new Uint8Array(bytes));
      try {
        const sheet = document.getPage(0);
        const drawn = await sheet.render({ width: Math.ceil(width), height: Math.ceil(height), render: ({ data, width: w, height: h }) => sharp(Buffer.from(data), { raw: { width: w, height: h, channels: 4 } }).png().toBuffer() });
        return Buffer.from(drawn.data);
      } finally {
        document.destroy();
      }
    },
    close: () => library.destroy(),
  };
}

export function openEngine(name) {
  if (name === "node-png") return nodePngEngine();
  if (name === "browser-png") return browserPngEngine();
  if (name === "pdf") return pdfEngine();
  if (ENGINES[name]) return browserEngine(name);
  throw new Error(`Unknown engine ${name}; expected ${Object.keys(ENGINES).join(", ")}`);
}

/**
 * Draws the cases in one engine into <out>/captures/<engine>/<case>.png and <case>.textless.png.
 * Returns { version, seconds, failures: [{ id, message }] }; a case that cannot be drawn never stops the others.
 */
export async function captureEngine(name, cases, out) {
  const directory = path.join(out, "captures", name);
  mkdirSync(directory, { recursive: true });
  const started = performance.now(), failures = [];
  const engine = await openEngine(name);
  try {
    for (const entry of cases) {
      try {
        const whole = await engine.draw(entry.svg, entry);
        const textless = await engine.draw(entry.textless, entry);
        writeFileSync(path.join(directory, `${entry.id}.png`), whole);
        writeFileSync(path.join(directory, `${entry.id}.textless.png`), textless);
      } catch (error) {
        failures.push({ id: entry.id, message: String(error.message ?? error).split("\n")[0].slice(0, 300) });
      }
    }
  } finally {
    await engine.close();
  }
  return { version: engine.version, seconds: Math.round((performance.now() - started) / 100) / 10, failures };
}

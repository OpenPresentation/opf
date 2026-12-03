// Renders the OPF 0.37.1 default decks to PDF with the published opf, N at a time, with a log.
import { readdirSync, mkdirSync, writeFileSync, appendFileSync } from "node:fs";
import { spawn } from "node:child_process";
import path from "node:path";
const ROOT = "C:/opf-work/decks-study", REPO = ROOT + "/opf-src", OUT = ROOT + "/opf-defaults-0371";
const OPF = ROOT + "/opf0371/node_modules/.bin/opf.cmd";
const list = [];
const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
for (const f of walk(REPO + "/examples/gallery").filter((f) => f.endsWith(".opf.json")).sort()) list.push(["ex-gallery", f]);
for (const f of readdirSync(REPO + "/examples/technical").filter((f) => f.endsWith(".opf.json")).sort()) list.push(["ex-technical", REPO + "/examples/technical/" + f]);
for (const f of readdirSync(REPO + "/examples/markdown").filter((f) => f.endsWith(".md")).sort()) list.push(["ex-markdown", REPO + "/examples/markdown/" + f]);
for (const f of readdirSync(OUT + "/src/layouts").sort()) list.push(["layouts", OUT + "/src/layouts/" + f]);
list.push(["starter", OUT + "/src/starter/starter.opf.json"]);
writeFileSync(OUT + "/render.log", "");
let i = 0, ok = 0, fail = 0;
const run = (group, src) => new Promise((res) => {
  const slug = path.basename(src).replace(/\.json$/, "").replace(/\.md$/, "").replace(/\.opf$/, "");
  mkdirSync(`${OUT}/pdf/${group}`, { recursive: true });
  const t0 = Date.now();
  const p = spawn(OPF, ["convert", src, `${OUT}/pdf/${group}/${slug}.pdf`, "--force"], { shell: true });
  let o = ""; p.stdout.on("data", (d) => o += d); p.stderr.on("data", (d) => o += d);
  p.on("close", (code) => {
    const good = code === 0 && /"ok": *true/.test(o);
    good ? ok++ : fail++;
    appendFileSync(OUT + "/render.log", `${group}\t${slug}\t${good ? "ok" : "FAIL code=" + code + " " + (o.match(/"code": *"[^"]*"/g) || []).join(" ")}\t${Math.round((Date.now() - t0) / 1000)}s\n`);
    res();
  });
});
const worker = async () => { while (i < list.length) { const [g, s] = list[i++]; await run(g, s); } };
await Promise.all(Array.from({ length: 6 }, worker));
appendFileSync(OUT + "/render.log", `total ${list.length} ok ${ok} fail ${fail}\n`);
console.log(`total ${list.length} ok ${ok} fail ${fail}`);

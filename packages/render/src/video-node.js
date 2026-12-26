// opf#1865: a deck as an MP4 from Node. The recording runs in a Chrome or Edge that is installed on the computer, started without a window and with
// an empty profile of its own; it gets the drawn slides and clips from this process, over an address only this computer can reach.
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { planVideo } from "./video-plan.js";
import { recorder } from "./video-page-runtime.js";

const failure = (code, message) => Object.assign(new Error(message), { name: "OPFVideoError", code });
const STALLED = 120_000;

/** A Chrome, Edge or Chromium on this computer: `OPF_BROWSER`, else the usual places. Undefined when there is none. */
export function findBrowser(env = process.env, platform = process.platform) {
  if (env.OPF_BROWSER) return env.OPF_BROWSER;
  const names = platform === "darwin"
    ? ["/Applications", path.join(os.homedir(), "Applications")].flatMap((folder) => ["Google Chrome", "Microsoft Edge", "Chromium"].map((name) => `${folder}/${name}.app/Contents/MacOS/${name}`))
    : platform === "win32"
      ? [env.PROGRAMFILES, env["PROGRAMFILES(X86)"], env.LOCALAPPDATA].filter(Boolean).flatMap((folder) => ["Google\\Chrome\\Application\\chrome.exe", "Microsoft\\Edge\\Application\\msedge.exe"].map((name) => path.win32.join(folder, name)))
      : (env.PATH ?? "").split(path.delimiter).filter(Boolean).flatMap((folder) => ["google-chrome", "google-chrome-stable", "microsoft-edge", "microsoft-edge-stable", "chromium", "chromium-browser"].map((name) => path.join(folder, name)));
  return names.find((name) => existsSync(name));
}

const read = async (request) => { const parts = []; for await (const part of request) parts.push(part); return Buffer.concat(parts); };

/**
 * Record `deck` and resolve `{ bytes, duration, width, height, frames, sound }`. `mediaResolver(source, { path, kind })` gives a clip's or captions
 * file's bytes; without them the clip's picture is recorded and `onDiagnostic` hears it. `browser` is the browser's path. `fps`, `height`,
 * `clickSeconds`, `onProgress` and `signal` as in `recordVideo`; the rest as in `planVideo`.
 */
export async function toVideo(deck, { mediaResolver, browser = findBrowser(), fps, height, clickSeconds, onProgress, onDiagnostic, signal, ...options } = {}) {
  if (!browser || !existsSync(browser)) throw failure("video-browser-missing", browser ? `There is no browser at ${browser}.` : "A video is recorded with Chrome or Edge, and neither was found. Install one, or give its path in OPF_BROWSER.");
  signal?.throwIfAborted();
  const { plan, media } = planVideo(deck, options), files = new Map();
  for (const [source, { name, ...context }] of media) {
    let bytes;
    try { bytes = await mediaResolver?.(source, context); } catch (error) { onDiagnostic?.({ code: "clip-not-embedded", path: context.path, message: `${error?.message ?? error} The clip's picture is recorded instead.` }); continue; }
    if (bytes) files.set(name, { bytes, type: context.kind === "captions" ? "text/vtt" : bytes[0] === 0x1a ? "video/webm" : "video/mp4" });
    else onDiagnostic?.({ code: "clip-not-embedded", path: context.path, message: `The ${context.kind === "video" ? "clip" : "captions file"} "${source.length > 80 ? `${source.slice(0, 77)}...` : source}" could not be read; ${context.kind === "video" ? "its picture is recorded instead" : "the clip is recorded without captions"}.` });
  }

  const root = `/${randomBytes(24).toString("hex")}/`, profile = await mkdtemp(path.join(os.tmpdir(), "opf-video-"));
  let child, timer, abort;
  const server = http.createServer();
  try {
    return await new Promise((resolve, reject) => {
      let result, stderr = "";
      const alive = () => { clearTimeout(timer); timer = setTimeout(() => reject(failure("video-recording-stalled", "The browser stopped recording.")), STALLED); };
      abort = () => reject(signal.reason);
      signal?.addEventListener("abort", abort, { once: true });
      server.on("error", reject);
      server.on("request", async (request, response) => {
        const send = (status, type, body = "") => { response.writeHead(status, { "content-type": type, "content-length": Buffer.byteLength(body), "cache-control": "no-store", "x-content-type-options": "nosniff" }); response.end(body); };
        try {
          // The path holds a secret that only the browser started below was given.
          if (!request.url.startsWith(root)) return send(404, "text/plain");
          alive();
          const name = request.url.slice(root.length);
          if (request.method === "GET") {
            if (name === "") return send(200, "text/html; charset=utf-8", `<!doctype html><html><head><meta charset="utf-8"><title>Recording</title></head><body><script type="module" src="recorder.js"></script></body></html>`);
            if (name === "recorder.js") return send(200, "text/javascript; charset=utf-8", recorder);
            if (name === "plan") return send(200, "application/json", JSON.stringify({ plan, options: { fps, height, clickSeconds }, media: [...files.keys()] }));
            const file = files.get(decodeURIComponent(name.replace(/^media\//, "")));
            if (!file) return send(404, "text/plain");
            const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.range ?? ""), from = range ? Number(range[1]) : 0, to = Math.min(range?.[2] ? Number(range[2]) : Infinity, file.bytes.length - 1);
            if (from > to) return send(416, "text/plain");
            response.writeHead(range ? 206 : 200, { "content-type": file.type, "accept-ranges": "bytes", "content-length": to - from + 1, ...(range ? { "content-range": `bytes ${from}-${to}/${file.bytes.length}` } : {}) });
            return response.end(file.bytes.subarray(from, to + 1));
          }
          const body = await read(request);
          send(204, "text/plain");
          if (name === "progress") onProgress?.(JSON.parse(body).done);
          else if (name === "diagnostic") onDiagnostic?.(JSON.parse(body));
          else if (name === "result") result = new Uint8Array(body.buffer, body.byteOffset, body.length);
          else if (name === "done") resolve({ bytes: result, ...JSON.parse(body) });
          else if (name === "failed") { const { code, message } = JSON.parse(body); reject(failure(code ?? "video-encoding-failed", message)); }
        } catch (error) { reject(error); }
      });
      server.listen(0, "127.0.0.1", () => {
        // Chrome refuses to run as root with its sandbox; that is how many containers run.
        const args = ["--headless=new", `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--disable-background-networking", "--disable-sync", "--mute-audio", "--autoplay-policy=no-user-gesture-required", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", ...(process.getuid?.() === 0 ? ["--no-sandbox"] : []), `http://127.0.0.1:${server.address().port}${root}`];
        child = spawn(browser, args, { stdio: ["ignore", "ignore", "pipe"], windowsHide: true });
        child.stderr.on("data", (data) => { stderr = (stderr + data).slice(-2000); });
        child.on("error", (error) => reject(failure("video-browser-failed", `The browser did not start: ${error.message}`)));
        child.on("exit", (code) => reject(failure("video-browser-failed", `The browser closed before the video was finished (exit ${code}). ${stderr.trim().split("\n").at(-1) ?? ""}`.trim())));
        alive();
      });
    });
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", abort);
    server.closeAllConnections?.();
    server.close();
    if (child && child.exitCode === null && child.signalCode === null) { const gone = new Promise((resolve) => child.once("exit", resolve)); child.kill(); await Promise.race([gone, new Promise((resolve) => setTimeout(resolve, 3000))]); if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL"); }
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {});
  }
}

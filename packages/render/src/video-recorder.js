// opf#1865: records a planned deck (`planVideo`) as an MP4 in a browser, with the browser's own encoders (WebCodecs): every slide, clip and
// transition at its time on core's `presentationTimeline`, frame by frame, so the result does not depend on how fast the computer is.
import { presentationTimeline } from "@openpresentation/opf";
import { prepareSlideSvg, sanitizeSvgTree } from "./deck-runtime.js";
import { clipsOf } from "./live-clips.js";
import { writeMp4 } from "./mp4-writer.js";
import { morphPlan, setMorph } from "./morph.js";
import { REVEAL_MS, clipStep, drawingAt, revealSteps } from "./reveal-steps.js";
import { SAMPLE_RATE, changeSpeed, mix } from "./video-sound.js";

const DEFAULTS = { fps: 30, height: 1080 };
const failure = (code, message) => Object.assign(new Error(message), { name: "OPFVideoError", code });
const nextTask = () => new Promise((resolve) => { const { port1, port2 } = new MessageChannel(); port1.onmessage = () => { port1.close(); resolve(); }; port2.postMessage(0); });
const once = (target, type, work) => new Promise((resolve, reject) => {
  const done = (settle) => (event) => { target.removeEventListener(type, ok); target.removeEventListener("error", bad); settle(event); };
  const ok = done(resolve), bad = done(() => reject(new Error("could not be decoded")));
  target.addEventListener(type, ok); target.addEventListener("error", bad);
  work?.();
});

/** CSS `ease-in-out`, the player's transitions: cubic-bezier(.42, 0, .58, 1). */
export function ease(progress) {
  const curve = (t, a, b) => 3 * (1 - t) * (1 - t) * t * a + 3 * (1 - t) * t * t * b + t * t * t;
  let low = 0, high = 1;
  for (let step = 0; step < 24; step++) { const middle = (low + high) / 2; if (curve(middle, 0.42, 0.58) < progress) low = middle; else high = middle; }
  return curve((low + high) / 2, 0, 1);
}

/** The cues of a WebVTT file: `{ from, to, lines }` in seconds. Styling and positions are left out. */
export function readCues(source) {
  const seconds = (value) => value.split(":").reduce((sum, part) => sum * 60 + Number(part), 0);
  return source.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").split(/\n{2,}/).flatMap((block) => {
    const lines = block.split("\n"), at = lines.findIndex((line) => line.includes("-->"));
    const times = at < 0 ? null : /^\s*((?:\d+:)?\d+:\d+\.\d+)\s+-->\s+((?:\d+:)?\d+:\d+\.\d+)/.exec(lines[at]);
    if (!times) return [];
    const words = lines.slice(at + 1).map((line) => line.replace(/<[^>]*>/g, "").replace(/&(amp|lt|gt|nbsp|lrm|rlm);/g, (_, name) => ({ amp: "&", lt: "<", gt: ">", nbsp: "\u00a0", lrm: "\u200e", rlm: "\u200f" })[name]).trim()).filter(Boolean);
    return words.length ? [{ from: seconds(times[1]), to: seconds(times[2]), lines: words }] : [];
  });
}

/** Where a clip's file is `local` seconds after it starts to play. */
export function clipTime({ trim, speed = 1, loop }, seconds, local) {
  const from = trim?.from ?? 0, to = Math.min(trim?.to ?? Infinity, seconds), played = local * speed, span = Math.max(0.001, to - from);
  return from + (loop ? played % span : Math.min(played, span));
}

async function encoderFor(width, height, fps, bitrate) {
  // High, then Main and Baseline profile, at the lowest level that holds the picture.
  const level = width * height * fps <= 1920 * 1088 * 30 ? "28" : width * height * fps <= 1920 * 1088 * 60 ? "2a" : "34";
  for (const profile of ["6400", "4d00", "42e0"]) {
    const config = { codec: `avc1.${profile}${level}`, width, height, framerate: fps, bitrate, latencyMode: "quality", avc: { format: "avc" } };
    if ((await VideoEncoder.isConfigSupported(config).catch(() => undefined))?.supported) return config;
  }
  throw failure("video-encoder-missing", "This browser cannot encode H.264 video. Use a current Chrome, Edge or Safari.");
}
async function soundEncoder() {
  for (const [codec, bitrate] of [["mp4a.40.2", 160000], ["opus", 128000]]) {
    const config = { codec, bitrate, sampleRate: SAMPLE_RATE, numberOfChannels: 2 };
    if ((await AudioEncoder.isConfigSupported(config).catch(() => undefined))?.supported) return config;
  }
  return undefined;
}

/**
 * Record `plan` and resolve `{ blob, duration, width, height, frames, sound }` (`duration` in seconds). `address(name)` gives the URL of a clip or
 * captions file the plan names, from this page's own origin or a `blob:`; without one the slide keeps the clip's picture. `fps` 1 to 60 (30),
 * `height` in pixels (1080), `clickSeconds` the length of a slide that waits for a click, `onProgress(0..1)`, `signal`, `onDiagnostic`.
 */
export async function recordVideo(plan, { address = () => undefined, fps = DEFAULTS.fps, height: wantedHeight = DEFAULTS.height, clickSeconds, bitrate, onProgress, onDiagnostic, signal, document: doc = globalThis.document } = {}) {
  if (typeof VideoEncoder !== "function" || typeof AudioEncoder !== "function") throw failure("video-encoder-missing", "This browser has no video encoder (WebCodecs). Use a current Chrome, Edge or Safari over https.");
  if (!(fps >= 1 && fps <= 60) || !(wantedHeight >= 144 && wantedHeight <= 2160)) throw new RangeError("fps is 1 to 60 and height 144 to 2160.");
  // H.264 takes even sizes only.
  const height = Math.round(wantedHeight / 2) * 2, width = Math.round((height * plan.width) / plan.height / 2) * 2, scale = width / plan.width;
  const stage = doc.createElement("div"), cleanups = [() => stage.remove()];
  stage.style.cssText = `position:fixed;left:-20000px;top:0;width:${plan.width}px;height:${plan.height}px;visibility:hidden`;
  stage.setAttribute("aria-hidden", "true");
  doc.body.append(stage);
  let encoder, sound;
  try {
    // ---- the pages, with the box of each clip as the browser lays the drawing out ------------------
    const pagesOf = plan.slides.map((slide) => (slide.hidden ? [] : slide.pages.map((svg) => {
      const steps = revealSteps(svg);
      if (!steps.length && !svg.includes("data-opf-video-area")) return { svg, steps, clips: [], arrivals: [] };
      const template = doc.createElement("template");
      template.innerHTML = prepareSlideSvg(svg, { idPrefix: "video-" });
      const node = template.content.firstElementChild;
      sanitizeSvgTree(node);
      node.style.cssText = "position:absolute;inset:0;width:100%;height:100%";
      stage.replaceChildren(node);
      const base = stage.getBoundingClientRect();
      const boxOf = (element, room = 0) => { const at = element.getBoundingClientRect(); return { x: at.left - base.left - room, y: at.top - base.top - room, width: at.width + room * 2, height: at.height + room * 2 }; };
      return {
        svg, steps, clips: clipsOf(node).map(({ path, clip, area }) => ({ path, clip, box: boxOf(area), step: clipStep(steps, area) })),
        // opf#250: what each click shows, and how it arrives.
        arrivals: steps.map((step) => [...node.querySelectorAll(`[data-opf-reveal="${step}"]`)].map((part) => ({ effect: part.getAttribute("data-opf-effect"), box: boxOf(part, 9) }))),
      };
    })));
    stage.replaceChildren();

    // ---- the clips: their files, lengths, captions and sound -------------------------------------
    const media = new Map(), said = new Set();
    const lost = (name, path, message) => { if (!said.has(name)) onDiagnostic?.({ code: "clip-not-embedded", path, message }); said.add(name); };
    for (const page of pagesOf.flat()) for (const { path, clip } of page.clips) {
      if (media.has(clip.src)) continue;
      const url = address(clip.src);
      if (!url) { media.set(clip.src, undefined); continue; } // The plan's maker has reported it.
      const video = doc.createElement("video");
      video.muted = true; video.preload = "auto"; video.playsInline = true;
      try {
        await once(video, "loadeddata", () => { video.src = url; });
        if (!video.videoWidth || !Number.isFinite(video.duration)) throw new Error("has no picture or no length");
        media.set(clip.src, { video, seconds: video.duration, at: -1 });
        cleanups.push(() => { video.removeAttribute("src"); video.load(); });
      } catch (error) { media.set(clip.src, undefined); lost(clip.src, path, `The clip ${error.message}; its picture is recorded instead.`); }
    }
    const playing = (page) => page.clips.filter(({ clip }) => media.get(clip.src));

    // ---- the timeline ----------------------------------------------------------------------------
    // The plan has each slide's own timing already; core puts them on one clock. A clip that did not load counts as the time of a click slide.
    const shown = plan.slides.map((slide, index) => {
      const clip = pagesOf[index].flatMap((page) => page.clips)[0]?.clip, waits = slide.advance.after === "video";
      const { after, ...rest } = slide.advance;
      return { hidden: slide.hidden === true, ...(clip ? { video: clip } : {}), design: { advance: waits && !(clip && media.get(clip.src) && !clip.loop) ? rest : after === undefined ? rest : slide.advance, transition: slide.transition } };
    });
    const timeline = presentationTimeline({ slides: shown }, { clickSeconds, clipSeconds: (source) => media.get(source)?.seconds, pages: (index) => plan.slides[index].pages.length, steps: (index, page) => pagesOf[index][page].steps.length, clipStep: (index) => pagesOf[index].flatMap((page) => page.clips)[0]?.step ?? 0 });
    const frames = Math.max(1, Math.round((timeline.duration * fps) / 1000));

    // ---- drawing ---------------------------------------------------------------------------------
    const canvas = doc.createElement("canvas"); canvas.width = width; canvas.height = height;
    const context = canvas.getContext("2d", { alpha: false });
    const pictures = new Map();
    const scaled = ({ x, y, width, height }) => ({ x: x * scale, y: y * scale, width: width * scale, height: height * scale });
    /** A slide's page after `count` clicks: its picture and the boxes of its clips, in pixels of the recording. The last few are kept. */
    const pageOf = async (index, number, count) => {
      const key = `${index}:${number}:${count}`, page = pagesOf[index][number];
      if (!pictures.has(key)) {
        const image = new Image(width, height), url = URL.createObjectURL(new Blob([drawingAt(page.svg, count)], { type: "image/svg+xml" }));
        try { image.src = url; await image.decode(); } finally { URL.revokeObjectURL(url); }
        const still = await createImageBitmap(image, { resizeWidth: width, resizeHeight: height, resizeQuality: "high" });
        pictures.set(key, { still, clips: playing(page).filter((entry) => entry.step <= count).map((entry) => ({ ...entry, box: scaled(entry.box) })) });
        if (pictures.size > 4) { const [oldest, { still: old }] = pictures.entries().next().value; old.close(); pictures.delete(oldest); }
      }
      return pictures.get(key);
    };
    const captions = new Map();
    for (const page of pagesOf.flat()) for (const { clip, path } of playing(page)) if (clip.captions && !captions.has(clip.captions)) {
      const url = address(clip.captions);
      captions.set(clip.captions, url ? await fetch(url).then((response) => response.text()).then(readCues).catch(() => { lost(clip.captions, path, "The captions could not be read."); return []; }) : []);
    }
    const caption = (target, { box, clip }, at) => {
      const cue = captions.get(clip.captions)?.find((entry) => at >= entry.from && at < entry.to);
      if (!cue) return;
      const size = Math.max(12, box.height * 0.05), line = size * 1.35;
      target.font = `${size}px system-ui, sans-serif`; target.textAlign = "center"; target.textBaseline = "middle";
      const lines = cue.lines.flatMap((words) => words.split(" ").reduce((rows, word) => { const row = rows.at(-1), next = row ? `${row} ${word}` : word; if (row && target.measureText(next).width > box.width * 0.9) rows.push(word); else rows[rows.length - 1] = next; return rows; }, [""]));
      lines.forEach((words, row) => {
        const y = box.y + box.height - line * (lines.length - row - 0.5) - size * 0.4, wide = target.measureText(words).width + size * 0.5;
        target.fillStyle = "rgba(0,0,0,.8)"; target.fillRect(box.x + (box.width - wide) / 2, y - line / 2, wide, line);
        target.fillStyle = "#fff"; target.fillText(words, box.x + box.width / 2, y);
      });
    };
    /** The parts of a click on their way in, over the slide as it was: they fade, or an edge moves over all that wipe, from the reading side. */
    const arrive = (target, still, parts, progress) => {
      const wipes = parts.filter((part) => part.effect === "wipe").map((part) => part.box), left = Math.min(...wipes.map((box) => box.x)), right = Math.max(...wipes.map((box) => box.x + box.width)), edge = (right - left) * progress;
      const groups = { appear: [1], fade: [1 - (1 - progress) ** 2], wipe: [1, direction > 0 ? left : right - edge, edge] };
      for (const [effect, [alpha, from, wide]] of Object.entries(groups)) {
        const boxes = parts.filter((part) => part.effect === effect).map((part) => part.box);
        if (!boxes.length) continue;
        target.save();
        if (wide !== undefined) { target.beginPath(); target.rect(from, 0, wide, height); target.clip(); }
        target.beginPath();
        for (const box of boxes) target.rect(box.x, box.y, box.width, box.height);
        target.clip();
        target.globalAlpha = alpha;
        target.drawImage(still, 0, 0);
        target.restore();
      }
    };
    /** Draw a slide as it is at `time` (milliseconds on the timeline). Says whether it moves. */
    const drawSlide = async (target, entry, time) => {
      let number = entry.pages.findIndex((page) => time < page.end);
      if (number < 0) number = entry.pages.length - 1;
      const { start, steps = [] } = entry.pages[number], count = steps.filter((at) => time >= at).length, page = await pageOf(entry.index, number, count);
      // A part that has just arrived comes in over the slide as it was, unless the slide itself has only just started.
      const arrived = count ? steps[count - 1] : 0, progress = count && arrived > start && time - arrived < REVEAL_MS ? (time - arrived) / REVEAL_MS : 1;
      if (progress < 1) {
        target.drawImage((await pageOf(entry.index, number, count - 1)).still, 0, 0);
        arrive(target, page.still, pagesOf[entry.index][number].arrivals[count - 1].map((part) => ({ ...part, box: scaled(part.box) })), progress);
      } else target.drawImage(page.still, 0, 0);
      for (const item of page.clips) {
        const { clip, box, step } = item, local = Math.max(0, time - (step ? steps[step - 1] : start)) / 1000;
        const file = media.get(clip.src), at = Math.min(clipTime(clip, file.seconds, local), file.seconds - 0.001);
        if (Math.abs(file.at - at) > 1e-4) { await once(file.video, "seeked", () => { file.video.currentTime = at; }); file.at = at; }
        const fit = Math.min(box.width / file.video.videoWidth, box.height / file.video.videoHeight), w = file.video.videoWidth * fit, h = file.video.videoHeight * fit;
        if (clip.fill) { target.fillStyle = clip.fill; target.fillRect(box.x, box.y, box.width, box.height); }
        target.drawImage(file.video, box.x + (box.width - w) / 2, box.y + (box.height - h) / 2, w, h);
        caption(target, item, at);
      }
      if (progress < 1) return undefined;
      return `${entry.index}:${number}:${count}:${page.clips.map(({ clip }) => media.get(clip.src).at.toFixed(4))}`;
    };
    const layers = [0, 1].map(() => { const layer = doc.createElement("canvas"); layer.width = width; layer.height = height; return layer.getContext("2d", { alpha: false }); });
    const direction = /^(?:ar|he|iw|fa|ur|ps|sd|ug|yi|dv|ckb)(?:-|$)/i.test(plan.language ?? "") ? -1 : 1;
    let held;
    /** A morph at `progress`: both slides as they are laid out in the page, their parts set to that moment, the new one over the old. */
    const morphing = async (before, entry) => {
      stage.replaceChildren();
      const pages = [[before.index, before.pages.length - 1, Infinity], [entry.index, 0, 0]].map(([index, number, count]) => {
        const template = doc.createElement("template");
        template.innerHTML = prepareSlideSvg(drawingAt(pagesOf[index][number].svg, count), { idPrefix: "video-" });
        const node = template.content.firstElementChild;
        sanitizeSvgTree(node);
        stage.append(node);
        return node;
      });
      return { pages, plan: morphPlan(...pages) };
    };
    const drawMorph = async ({ pages, plan }, progress) => {
      setMorph(plan, progress);
      for (const page of pages) {
        const image = new Image(width, height), url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(page)], { type: "image/svg+xml" }));
        try { image.src = url; await image.decode(); } finally { URL.revokeObjectURL(url); }
        context.drawImage(image, 0, 0, width, height);
      }
    };
    let morphed;
    const draw = async (time) => {
      let at = timeline.slides.findIndex((entry) => time < entry.end);
      if (at < 0) at = timeline.slides.length - 1;
      const entry = timeline.slides[at], before = timeline.slides[at - 1];
      if (time >= entry.start || !before) { held = undefined; return drawSlide(context, entry, time); }
      // The slide before stays as it ended; the new one is still until its own clock starts.
      if (held !== at) { await drawSlide(layers[0], before, before.end - 1); await drawSlide(layers[1], entry, entry.start); held = at; morphed = entry.transition.type === "morph" ? await morphing(before, entry) : undefined; }
      const progress = ease((time - (entry.start - entry.transition.duration)) / entry.transition.duration), shift = Math.round(width * (1 - progress)) * direction, [old, next] = layers.map((layer) => layer.canvas);
      if (morphed) { await drawMorph(morphed, progress); return undefined; }
      context.drawImage(old, entry.transition.type === "push" ? shift - width * direction : 0, 0);
      if (entry.transition.type === "fade") { context.globalAlpha = progress; context.drawImage(next, 0, 0); context.globalAlpha = 1; }
      else if (entry.transition.type === "wipe") { const w = Math.round(width * progress); if (w) context.drawImage(next, direction > 0 ? 0 : width - w, 0, w, height, direction > 0 ? 0 : width - w, 0, w, height); }
      else context.drawImage(next, shift, 0);
      return undefined;
    };

    // ---- sound -----------------------------------------------------------------------------------
    const sounds = [], decoded = new Map(), samples = (ms) => Math.round((ms * SAMPLE_RATE) / 1000);
    for (const entry of timeline.slides) for (const [number, page] of pagesOf[entry.index].entries()) for (const { clip, step } of playing(page)) {
      if (clip.muted) continue;
      const key = JSON.stringify([clip.src, clip.trim, clip.speed]), { seconds } = media.get(clip.src);
      if (!decoded.has(key)) decoded.set(key, await (async () => {
        try {
          const audio = await new OfflineAudioContext(2, 1, SAMPLE_RATE).decodeAudioData(await (await fetch(address(clip.src))).arrayBuffer());
          const from = Math.round((clip.trim?.from ?? 0) * SAMPLE_RATE), to = Math.round(Math.min(clip.trim?.to ?? Infinity, seconds) * SAMPLE_RATE);
          const channels = Array.from({ length: Math.min(2, audio.numberOfChannels) }, (_, index) => { const part = new Float32Array(Math.max(0, to - from)); part.set(audio.getChannelData(index).subarray(from, to)); return part; });
          return channels.some((channel) => channel.some((value) => value !== 0)) ? changeSpeed(channels, clip.speed ?? 1) : undefined;
        } catch { return undefined; } // A clip without sound.
      })());
      if (decoded.get(key)) sounds.push({ channels: decoded.get(key), loop: clip.loop === true, start: samples(step ? entry.pages[number].steps[step - 1] : entry.pages[number].start), end: samples(entry.pages[number].end) });
    }

    // ---- encoding --------------------------------------------------------------------------------
    let broken;
    const collect = (track) => (chunk, extra) => {
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      const described = extra?.decoderConfig?.description;
      if (described && !track.description) track.description = ArrayBuffer.isView(described) ? new Uint8Array(described.buffer.slice(described.byteOffset, described.byteOffset + described.byteLength)) : new Uint8Array(described.slice(0));
      track.samples.push({ data, time: Math.round((chunk.timestamp * track.scale) / 1e6), duration: Math.max(1, Math.round(((chunk.duration ?? 0) * track.scale) / 1e6)), key: chunk.type === "key" });
    };
    const error = (reason) => { broken ??= failure("video-encoding-failed", `The browser stopped encoding: ${reason?.message ?? reason}`); };
    const video = { kind: "video", scale: 90000, samples: [], width, height };
    encoder = new VideoEncoder({ output: collect(video), error });
    encoder.configure(await encoderFor(width, height, fps, bitrate ?? Math.round((width * height * fps * 8e6) / (1920 * 1080 * 30))));
    const config = sounds.length ? await soundEncoder() : undefined, audio = config && { kind: "audio", scale: SAMPLE_RATE, samples: [], channels: 2, sampleRate: SAMPLE_RATE, codec: config.codec };
    if (config) { sound = new AudioEncoder({ output: collect(audio), error }); sound.configure(config); }
    else if (sounds.length) onDiagnostic?.({ code: "video-sound-missing", path: "", message: "This browser cannot encode sound, so the video has none." });
    const total = config ? Math.round((frames / fps) * SAMPLE_RATE) : 0, checked = () => { signal?.throwIfAborted(); if (broken) throw broken; };
    let shownBefore, heard = 0;
    for (let frame = 0; frame < frames; frame++) {
      checked();
      const state = await draw((frame * 1000) / fps), key = frame % Math.round(fps * 2) === 0 || (state !== undefined && shownBefore === undefined);
      shownBefore = state;
      const picture = new VideoFrame(canvas, { timestamp: Math.round((frame * 1e6) / fps), duration: Math.round(1e6 / fps) });
      encoder.encode(picture, { keyFrame: key });
      picture.close();
      for (const until = Math.min(total, Math.round(((frame + 1) / fps) * SAMPLE_RATE) + 1); heard < until; ) {
        const count = Math.min(SAMPLE_RATE / 2, total - heard), data = new AudioData({ format: "f32-planar", sampleRate: SAMPLE_RATE, numberOfFrames: count, numberOfChannels: 2, timestamp: Math.round((heard * 1e6) / SAMPLE_RATE), data: mix(sounds, heard, count) });
        sound.encode(data); data.close(); heard += count;
      }
      while (encoder.encodeQueueSize > 8 && !broken) await nextTask();
      if (frame % fps === 0) { onProgress?.(frame / frames); await nextTask(); }
    }
    await encoder.flush();
    if (sound) await sound.flush();
    checked();
    if (!video.samples.length || !video.description) throw failure("video-encoding-failed", "The browser gave no encoded pictures.");
    // Sound is encoded in blocks: one that starts after the last picture would only make the file longer.
    if (audio) audio.samples = audio.samples.filter((sample) => sample.time < total);
    const tracks = [video, ...(audio?.samples.length ? [audio] : [])];
    onProgress?.(1);
    return { blob: new Blob(writeMp4(tracks), { type: "video/mp4" }), duration: frames / fps, width, height, frames, sound: tracks.length > 1 };
  } finally {
    for (const open of [encoder, sound]) if (open && open.state !== "closed") open.close();
    for (const cleanup of cleanups) cleanup();
  }
}

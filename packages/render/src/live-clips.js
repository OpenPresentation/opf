// opf#1865: the playing clips of a web presenter. The renderer draws a clip as its static form (the preview picture, or the media
// placeholder) and marks it with `data-opf-video`; engines never play a file. A presenter calls `mountLiveClips` after it draws a slide:
// a <video> goes over the static form of each clip, which stays visible until the first frame is ready, and stays for good, with a note,
// when the file does not load. Trim, speed, loop and sound follow the document; a clip that waits for the viewer shows a play button.

/** The clips an SVG slide draws: `{ path, clip, area }`, `clip` the authored values with defaults, `area` the element whose box is the frame. */
export function clipsOf(svg) {
  const found = [];
  for (const group of svg?.querySelectorAll?.("[data-opf-video]") ?? []) {
    const area = group.querySelector("[data-opf-video-area]");
    let clip;
    try { clip = JSON.parse(group.getAttribute("data-opf-video-clip") ?? ""); } catch { /* not a clip the renderer wrote */ }
    if (area && typeof clip?.src === "string") found.push({ path: group.getAttribute("data-opf-video"), clip, area });
  }
  return found;
}

/**
 * The address a page may load for a source: https anywhere, or whatever the deck's own origin serves (a file beside a deck on
 * localhost is http). Undefined for a data URI, an unresolved `asset:` reference and any other scheme.
 */
export function playableUrl(source, baseUrl) {
  if (typeof source !== "string" || !source || /^(?:data|asset|javascript|vbscript|file):/i.test(source.trim())) return undefined;
  try {
    const url = new URL(source, baseUrl);
    if (url.username || url.password) return undefined;
    if (url.protocol === "https:") return url.href;
    if (url.protocol === "blob:") return /^blob:/i.test(source) ? url.href : undefined;
    return url.protocol === "http:" && baseUrl && url.origin === new URL(baseUrl).origin ? url.href : undefined;
  } catch { return undefined; }
}

const CSS = "position:absolute;inset:0;width:100%;height:100%;object-fit:contain;opacity:0";

/**
 * Put a player over each clip of `svg`. `host` is the element that holds the SVG; `resolve(source)` gives the address to load (default:
 * `playableUrl` against `baseUrl`). `autoplay: false` (reduced motion, a paused show) leaves every clip waiting for its button.
 * `onend(clip)` runs when a clip that does not loop reaches its end, `onerror(clip, message)` when its file does not play.
 * Returns `{ clips, toggle(), pause(), resume(), freeze(), destroy() }`; `clips` are in source order.
 */
export function mountLiveClips({ host, svg, baseUrl, resolve = (source) => playableUrl(source, baseUrl), autoplay = true, onend, onerror, onstate, document: doc = host?.ownerDocument }) {
  const none = { clips: [], playing: false, place() {}, freeze: () => undefined, toggle: () => false, pause() {}, resume() {}, destroy() {} };
  if (!host || !svg || !doc) return none;
  const wanted = clipsOf(svg).map((entry) => ({ ...entry, url: resolve(entry.clip.src) })).filter((entry) => entry.url);
  if (!wanted.length) return none;
  const win = doc.defaultView ?? globalThis;
  const layer = doc.createElement("div");
  layer.setAttribute("data-opf-live-clips", "");
  layer.style.cssText = "position:absolute;inset:0;pointer-events:none;overflow:hidden";
  let destroyed = false;
  const cleanups = [];

  const clips = wanted.map(({ path, clip, area, url }) => {
    const from = clip.trim?.from ?? 0, to = clip.trim?.to ?? Infinity, name = clip.title || clip.alt || "Video";
    const box = doc.createElement("div");
    box.setAttribute("data-opf-live-clip", path);
    box.style.cssText = "position:absolute;pointer-events:auto;overflow:hidden";
    const video = doc.createElement("video");
    video.style.cssText = CSS;
    video.setAttribute("playsinline", "");
    video.setAttribute("aria-label", name);
    video.preload = "auto";
    video.muted = clip.muted === true;
    video.disableRemotePlayback = true;
    const button = doc.createElement("button");
    button.type = "button";
    button.style.cssText = "position:absolute;inset:0;margin:auto;width:72px;height:72px;border:0;border-radius:50%;background:rgb(0 0 0 / .65);color:#fff;font:28px/72px system-ui;cursor:pointer;padding:0";
    button.textContent = "▶";
    const sound = doc.createElement("button");
    sound.type = "button"; sound.hidden = true; sound.textContent = "Turn on sound";
    sound.style.cssText = "position:absolute;inset-inline-end:12px;top:12px;min-height:44px;padding:6px 14px;border:0;border-radius:22px;background:rgb(0 0 0 / .7);color:#fff;font:15px system-ui;cursor:pointer";
    box.append(video, button, sound);
    layer.append(box);

    const entry = { path, clip, area, box, video, ended: false, failed: false, wanted: false, get playing() { return entry.wanted && !entry.ended && !entry.failed; } };
    const paint = () => {
      const waiting = !entry.playing && !entry.failed;
      button.hidden = !waiting;
      button.setAttribute("aria-label", `${entry.ended ? "Play again" : "Play"}: ${name}`);
      onstate?.(entry);
    };
    const seek = () => { if (Math.abs(video.currentTime - from) > 0.01) video.currentTime = from; };
    const finish = () => {
      if (entry.ended || !entry.wanted) return;
      if (clip.loop) { video.currentTime = from; video.play().catch(() => {}); return; }
      entry.ended = true; entry.wanted = false; video.pause(); paint(); onend?.(entry);
    };
    entry.play = () => {
      if (destroyed || entry.failed) return;
      if (entry.ended) { entry.ended = false; seek(); }
      entry.wanted = true;
      video.playbackRate = clip.speed ?? 1;
      paint();
      video.play().catch((error) => {
        if (destroyed || !entry.wanted || error?.name !== "NotAllowedError") return;
        // The browser allows sound only after a click on the page: play without it, and offer it.
        if (!video.muted) { video.muted = true; sound.hidden = false; video.play().catch(() => { entry.wanted = false; paint(); }); }
        else { entry.wanted = false; paint(); }
      });
    };
    entry.pause = () => { entry.wanted = false; video.pause(); paint(); };
    const fail = () => {
      if (entry.failed || destroyed) return;
      entry.failed = true; entry.wanted = false;
      // Say so on the slide: a viewer that blocks video would otherwise look like a deck with a still picture.
      const note = doc.createElement("div");
      note.setAttribute("role", "note"); note.setAttribute("data-opf-clip-failed", "");
      note.textContent = "This video can’t play here";
      note.style.cssText = "position:absolute;inset-inline-start:12px;top:12px;max-width:calc(100% - 24px);padding:6px 12px;border-radius:16px;background:rgb(0 0 0 / .7);color:#fff;font:14px/20px system-ui";
      box.style.pointerEvents = "none";
      box.replaceChildren(note); onstate?.(entry); onerror?.(entry, `The clip ${clip.src.slice(0, 120)} could not be played; its preview is shown instead.`);
    };
    // The trim's end: checked on every frame the browser draws, since `timeupdate` runs only about four times a second.
    const watch = () => {
      if (destroyed) return;
      if (entry.wanted && video.currentTime >= to) finish();
      if (typeof video.requestVideoFrameCallback === "function") video.requestVideoFrameCallback(watch);
    };
    video.addEventListener("loadedmetadata", seek);
    video.addEventListener("loadeddata", () => { video.style.opacity = "1"; if (clip.fill) box.style.background = clip.fill; }, { once: true });
    video.addEventListener("timeupdate", () => { if (entry.wanted && video.currentTime >= to) finish(); });
    video.addEventListener("ended", finish);
    video.addEventListener("error", fail);
    watch();
    // A press on a clip plays or pauses it and never changes the slide.
    const toggle = (event) => { event.stopPropagation(); if (entry.playing) entry.pause(); else entry.play(); };
    button.addEventListener("click", toggle);
    video.addEventListener("click", toggle);
    sound.addEventListener("click", (event) => { event.stopPropagation(); video.muted = false; sound.hidden = true; });
    for (const type of ["pointerdown", "pointerup", "touchstart", "touchend"]) box.addEventListener(type, (event) => event.stopPropagation());
    // Captions load as text, so a file on another site needs that site's permission (CORS); without it the clip plays without them.
    const captions = typeof clip.captions === "string" ? resolve(clip.captions) : undefined;
    if (captions) {
      const abort = new AbortController();
      cleanups.push(() => abort.abort());
      win.fetch(captions, { signal: abort.signal, credentials: "omit" }).then((response) => (response.ok ? response.text() : Promise.reject(new Error(String(response.status))))).then((text) => {
        if (destroyed || !/^\uFEFF?WEBVTT/.test(text)) return;
        const track = doc.createElement("track"), address = win.URL.createObjectURL(new win.Blob([text], { type: "text/vtt" }));
        cleanups.push(() => win.URL.revokeObjectURL(address));
        track.kind = "captions"; track.label = "Captions"; track.default = true; track.src = address;
        video.append(track);
        track.track.mode = "showing";
      }).catch(() => {});
    }
    video.src = url;
    paint();
    return entry;
  });

  const place = () => {
    const base = layer.getBoundingClientRect();
    for (const { box, area } of clips) {
      const at = area.getBoundingClientRect();
      Object.assign(box.style, { left: `${at.left - base.left}px`, top: `${at.top - base.top}px`, width: `${at.width}px`, height: `${at.height}px` });
    }
  };
  host.append(layer);
  place();
  const observer = typeof win.ResizeObserver === "function" ? new win.ResizeObserver(place) : undefined;
  observer?.observe(host);
  win.addEventListener("resize", place);
  if (autoplay) for (const entry of clips) if (entry.clip.play !== "click") entry.play();
  let paused = [];
  return {
    clips,
    /** Put every player over its clip again: a clip that was not shown has a place now (opf#250). */
    place,
    get playing() { return clips.some((entry) => entry.playing); },
    /** Pause every playing clip, or play the first one that is not finished. Returns whether there was a clip to act on. */
    toggle() {
      const live = clips.filter((entry) => !entry.failed);
      if (!live.length) return false;
      if (live.some((entry) => entry.playing)) for (const entry of live) { if (entry.playing) entry.pause(); }
      else (live.find((entry) => !entry.ended) ?? live[0]).play();
      return true;
    },
    pause() { paused = clips.filter((entry) => entry.playing); for (const entry of paused) entry.pause(); },
    resume() { for (const entry of paused) entry.play(); paused = []; },
    /** The frames on screen as still pictures in a layer of their own, for the slide's way out. Undefined when no clip shows a frame. */
    freeze() {
      const still = layer.cloneNode(false);
      still.removeAttribute("data-opf-live-clips");
      for (const { box, video } of clips) {
        if (!box.isConnected || video.readyState < 2 || !video.videoWidth) continue;
        const canvas = doc.createElement("canvas");
        canvas.width = video.videoWidth; canvas.height = video.videoHeight;
        try { canvas.getContext("2d").drawImage(video, 0, 0); } catch { continue; }
        canvas.style.cssText = `position:absolute;object-fit:contain;left:${box.style.left};top:${box.style.top};width:${box.style.width};height:${box.style.height};background:${box.style.background}`;
        still.append(canvas);
      }
      return still.childElementCount ? still : undefined;
    },
    destroy() {
      destroyed = true;
      observer?.disconnect();
      win.removeEventListener("resize", place);
      for (const cleanup of cleanups) cleanup();
      for (const { video } of clips) { video.pause(); video.removeAttribute("src"); video.load(); }
      layer.remove();
    },
  };
}

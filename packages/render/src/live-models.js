// The live 3D models of a slideshow: `createModelStage` puts the turning model over the still picture that the renderer drew (`data-opf-model`, svg.js
// `renderModel`). It keeps the light, the materials, the camera and the tone of the still picture (model-still.js), so one gives way to the other
// without a jump. One stage serves the whole show: when the next slide shows the same file, the camera flies from where it is to the new view.
// This entry carries three.js; a host loads it only for a deck with models: `models: () => import("@openpresentation/opf-render/live-models")`.
import { modelCamera, modelPins, modelRoom, MODEL_FOV, MODEL_LABEL, placeModelLabels, projectModel, readModelFile } from "@openpresentation/opf/model-file";
import { AnimationMixer, DirectionalLight, NeutralToneMapping, PerspectiveCamera, PMREMGenerator, Scene, Vector3, WebGLRenderer } from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { LAMP, modelSight, ROOM_STRENGTH } from "./model-still.js";

/** The still pictures of the same models, for a host that draws the slides itself; a canvas reads the pictures on them. */
export { prepareModels } from "./export-browser-models.js";

const SVG = "http://www.w3.org/2000/svg";
/** How long the camera flies to the next view, and a model takes to come apart, in milliseconds. */
const FLIGHT = 1400, APART = 1300, HOME = 900;
/** Degrees a second a model turns by itself. */
const SPIN = 12;
const WORDS = Object.freeze({ model: "3D model", hint: "Drag, or use the arrow keys, to turn it", apart: "Take apart", whole: "Put together", reset: "Reset view" });
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/** The models an SVG slide draws live: `{ path, value, group, area }`. */
export function modelsOfSvg(svg) {
  const found = [];
  for (const group of svg?.querySelectorAll?.("[data-opf-model]") ?? []) {
    let value;
    try { value = JSON.parse(group.getAttribute("data-opf-model-value") ?? ""); } catch { /* not one the renderer wrote */ }
    const area = group.querySelector("[data-opf-model-area]");
    if (area && typeof value?.src === "string") found.push({ path: group.getAttribute("data-opf-model"), value, group, area });
  }
  return found;
}

/**
 * The stage of a slideshow. `read(source)` gives a model's bytes (a Uint8Array) or null, once per file; `file(source)` its parsed form where the host has one.
 * `reduced()` says whether the viewer asked for less motion: nothing then moves by itself. `words` replaces the English names of the controls. Throws
 * where the browser has no WebGL, and the still pictures stay.
 *
 * `show(svg, after)` brings the models of a drawn slide to life in a layer beside `after`; `carries(svg)` says whether one of them is on stage already;
 * `clear()` takes them off, `freeze()` gives them as a still layer for the slide's way out, `hold(true)` stops what moves, `destroy()` ends the stage.
 */
export function createModelStage({ document: doc, read, file, reduced = () => false, words = {}, onerror }) {
  const win = doc.defaultView, text = { ...WORDS, ...words };
  const canvas = doc.createElement("canvas");
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;pointer-events:none";
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.toneMapping = NeutralToneMapping;
  renderer.autoClear = false;
  const scene = new Scene(), room = new PMREMGenerator(renderer), lamp = new DirectionalLight(0xffffff, LAMP.strength), camera = new PerspectiveCamera(MODEL_FOV, 1, 0.01, 1000);
  scene.environment = room.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = ROOM_STRENGTH;
  lamp.position.set(...LAMP.from);
  scene.add(lamp);
  room.dispose();

  const layer = doc.createElement("div");
  layer.setAttribute("data-opf-live-models", "");
  layer.style.cssText = "position:absolute;inset:0;overflow:hidden;pointer-events:none";
  const names = doc.createElementNS(SVG, "svg");
  names.setAttribute("aria-hidden", "true");
  names.style.cssText = "position:absolute;inset:0;width:100%;height:100%;pointer-events:none";
  layer.append(canvas, names);

  const loaded = new Map();
  let entries = [], current, width = 1280, height = 720, frameRequest = 0, last = 0, held = false, destroyed = false, visit = 0;

  /** The file, ready to draw: three.js's scene and core's reading of the same bytes. */
  const load = (source) => {
    if (!loaded.has(source)) loaded.set(source, (async () => {
      const bytes = await read(source);
      if (!bytes) throw new Error("The file was not found.");
      const shape = file?.(source) ?? readModelFile(bytes);
      const gltf = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), "");
      const root = gltf.scene, clip = shape.comesApart ? gltf.animations[shape.apartIndex] : undefined, mixer = clip && new AnimationMixer(root), action = mixer?.clipAction(clip);
      if (action) { action.play(); action.paused = true; }
      root.traverse((node) => { node.frustumCulled = false; });
      root.visible = false;
      scene.add(root);
      const poses = new Map();
      const model = {
        shape, root,
        pose(apart) { if (!poses.has(apart)) poses.set(apart, shape.pose(apart)); return poses.get(apart); },
        set(apart) { if (action) { action.time = Math.min(apart, 0.9999) * clip.duration; mixer.update(0); } root.updateMatrixWorld(true); },
      };
      model.ready = model;
      return model;
    })().then((model) => { loaded.set(source, model); return model; }));
    return loaded.get(source);
  };

  /** Where the camera goes for the entry's view, whole (0) or apart (1), with the frame it looks through: a close look ends at the frame, a whole model may lean over it as it moves (`spare`). */
  const goal = (entry, apart, view = entry.value.view) => {
    const at = modelCamera(entry.model.pose(apart), view, entry.frame, height, modelRoom(entry.value, entry.value.scale));
    return { turn: at.turn, tilt: at.tilt, distance: at.distance, x: at.target[0], y: at.target[1], z: at.target[2], apart, left: entry.frame.x, top: entry.frame.y, width: entry.frame.width, height: entry.frame.height, spare: view.zoom <= 1 && entry.closer <= 1 ? 48 * entry.value.scale : 0 };
  };
  /** Where the camera stands for a model the viewer, or its own spin, has turned: as far away as it takes to keep it in its frame from this side. */
  const follow = (entry, soft) => {
    const to = goal(entry, entry.now.apart, { ...entry.value.view, turn: entry.now.turn, tilt: entry.now.tilt }), step = soft ? 0.15 : 1;
    to.distance /= entry.closer;
    for (const key of ["distance", "x", "y", "z", "spare"]) entry.now[key] += (to[key] - entry.now[key]) * step;
    return Math.abs(to.distance - entry.now.distance) > to.distance * 0.002;
  };
  const fly = (entry, to, duration) => {
    if (reduced() || !duration) { entry.now = { ...to }; entry.flight = undefined; }
    else {
      // The short way around.
      to.turn += Math.round((entry.now.turn - to.turn) / 360) * 360;
      entry.flight = { from: { ...entry.now }, to, duration, spent: 0 };
    }
    wake();
  };

  const cameraOf = ({ turn, tilt, distance, x, y, z }) => ({ turn, tilt, distance, target: [x, y, z] });
  const eye = new Vector3();
  function draw() {
    const { width: across, height: down } = canvas.getBoundingClientRect();
    if (!across || !down) return;
    const ratio = Math.min(2, win.devicePixelRatio || 1), w = Math.round(across * ratio), h = Math.round(down * ratio);
    if (canvas.width !== w || canvas.height !== h) renderer.setSize(w, h, false);
    renderer.setScissorTest(false);
    renderer.clear();
    renderer.setScissorTest(true);
    for (const entry of entries) {
      if (!entry.now || entry.away) continue;
      const { now } = entry, turn = (now.turn * Math.PI) / 180, tilt = (now.tilt * Math.PI) / 180, k = h / height;
      camera.aspect = width / height;
      camera.near = now.distance * 0.02;
      camera.far = now.distance * 20;
      camera.position.set(now.x + Math.sin(turn) * Math.cos(tilt) * now.distance, now.y + Math.sin(tilt) * now.distance, now.z + Math.cos(turn) * Math.cos(tilt) * now.distance);
      camera.lookAt(eye.set(now.x, now.y, now.z));
      // The middle of the picture is the middle of the frame, wherever that is on the slide.
      camera.setViewOffset(width, height, width / 2 - (now.left + now.width / 2), height / 2 - (now.top + now.height / 2), width, height);
      camera.updateProjectionMatrix();
      renderer.setScissor((now.left - now.spare) * k, h - (now.top + now.height + now.spare) * k, (now.width + now.spare * 2) * k, (now.height + now.spare * 2) * k);
      entry.model.set(now.apart);
      entry.model.root.visible = true;
      renderer.clearDepth();
      renderer.render(scene, camera);
      entry.model.root.visible = false;
      place(entry);
    }
  }

  /** The names stay on their parts: each holds on to the first point of its part that is in sight, and fades when there is none. */
  function place(entry) {
    const { now, value } = entry;
    if (!entry.labels.length) return;
    const frame = { x: now.left, y: now.top, width: now.width, height: now.height }, whole = now.apart < 0.5 ? 0 : 1, settled = now.apart === whole, view = cameraOf(now), time = last;
    // Looking for what is in sight reads the whole model, so it runs a few times a second while the model moves.
    if (settled && (!entry.looked || time - entry.looked.time > 120 || (!entry.flight && entry.looked.key !== JSON.stringify(now)))) {
      const posed = entry.model.pose(whole), sees = modelSight(posed, view, frame, height, 0.5 / value.scale);
      const pins = modelPins(posed, value.labels);
      entry.labels.forEach((label, index) => {
        const pin = pins[index];
        if (!pin) return;
        label.above = pin.above;
        // It keeps its point while that one is in sight.
        const point = label.point && label.pose === whole && sees(label.point) ? label.point : pin.points.find(sees);
        label.seen = point !== undefined;
        if (point) { label.point = point; label.pose = whole; }
      });
      entry.looked = { time, key: JSON.stringify(now) };
    }
    const shown = entry.labels.filter((label) => label.point && label.seen && settled);
    const at = shown.map((label) => { const point = projectModel(label.point, view, frame, height); return { x: frame.x + point.x, y: frame.y + point.y, above: label.above, textWidth: label.width - MODEL_LABEL.padding * 2 * value.scale }; });
    const places = placeModelLabels(at, frame, value.scale);
    if (settled && entry.bar) {
      // The buttons sit in the bottom corner that no name needs, else at the top.
      const wide = 250 * value.scale, high = 56 * value.scale, free = (left, top) => !places.some((box) => box.x < left + wide && box.x + box.width > left && box.y < top + high && box.y + box.height > top);
      const right = frame.x + frame.width - wide, low = frame.y + frame.height - high, spot = free(right, low) ? "right bottom" : free(frame.x, low) ? "left bottom" : free(right, frame.y) ? "right top" : "left top";
      if (entry.spot !== spot) { entry.spot = spot; for (const side of ["left", "right", "top", "bottom"]) entry.bar.style[side] = spot.includes(side) ? "8px" : ""; }
    }
    for (const label of entry.labels) {
      const index = shown.indexOf(label), wanted = index < 0 ? 0 : 1, step = reduced() ? 1 : 0.22;
      label.opacity += (wanted - label.opacity) * step;
      if (Math.abs(wanted - label.opacity) < 0.02) label.opacity = wanted; else entry.settling = true;
      label.node.style.opacity = String(label.opacity);
      if (index < 0) continue;
      const to = places[index], from = label.place;
      // A name that is already there glides to its new place; one that appears starts in it.
      const glide = from && label.opacity > 0.3 && step < 1 ? 0.3 : 1, x = from ? from.x + (to.x - from.x) * glide : to.x, y = from ? from.y + (to.y - from.y) * glide : to.y;
      if (Math.abs(x - to.x) + Math.abs(y - to.y) > 0.5) entry.settling = true;
      label.place = { x, y };
      const [line, dot, ...card] = label.node.children, { line: ends } = to, up = to.y + to.height / 2 < at[index].y;
      for (const [name, number] of [["x1", x + to.width / 2], ["y1", up ? y + to.height : y], ["x2", ends.x2], ["y2", ends.y2]]) line.setAttribute(name, number);
      dot.setAttribute("cx", ends.x2); dot.setAttribute("cy", ends.y2);
      for (const node of card) node.setAttribute("transform", `translate(${x - label.home.x} ${y - label.home.y})`);
    }
  }

  function tick(time) {
    frameRequest = 0;
    const passed = Math.min(50, time - last);
    last = time;
    let more = false;
    for (const entry of entries) {
      if (!entry.now || entry.away) continue;
      entry.settling = false;
      const { flight } = entry;
      if (flight) {
        flight.spent += passed;
        const part = Math.min(1, flight.spent / flight.duration), amount = ease(part);
        for (const key of Object.keys(flight.to)) entry.now[key] = part === 1 ? flight.to[key] : flight.from[key] + (flight.to[key] - flight.from[key]) * amount;
        if (part === 1) entry.flight = undefined;
        more = true;
      } else if (entry.spin && !held && !reduced()) { entry.now.turn += (passed * SPIN) / 1000; follow(entry, true); more = true; }
      else if (entry.held) { entry.held = follow(entry, true); more ||= entry.held; }
    }
    draw();
    if (more || entries.some((entry) => entry.settling)) wake();
  }
  const wake = () => { if (!frameRequest && !destroyed && entries.length) { if (!last || win.performance.now() - last > 200) last = win.performance.now(); frameRequest = win.requestAnimationFrame(tick); } };

  /** Turn, zoom and take apart by hand. */
  function controls(entry) {
    const { value } = entry, box = doc.createElement("div"), name = value.name || text.model, fingers = new Map();
    box.setAttribute("data-opf-live-model", entry.path);
    box.setAttribute("role", "group");
    box.setAttribute("aria-label", `${name}. ${text.hint}`);
    box.tabIndex = 0;
    box.style.cssText = `position:absolute;pointer-events:auto;touch-action:none;cursor:grab;left:${(entry.frame.x / width) * 100}%;top:${(entry.frame.y / height) * 100}%;width:${(entry.frame.width / width) * 100}%;height:${(entry.frame.height / height) * 100}%`;
    const bar = doc.createElement("div");
    bar.style.cssText = "position:absolute;right:8px;bottom:8px;display:flex;gap:8px;cursor:default";
    const button = (label, act) => {
      const node = doc.createElement("button");
      node.type = "button"; node.textContent = label;
      node.style.cssText = "min-height:40px;padding:6px 16px;border:0;border-radius:20px;background:rgb(0 0 0 / .72);color:#fff;font:600 14px system-ui;cursor:pointer";
      node.addEventListener("click", (event) => { event.stopPropagation(); act(); });
      bar.append(node);
      return node;
    };
    const take = value.apart !== undefined && entry.model.shape.comesApart ? button("", () => entry.toggle()) : undefined, home = button(text.reset, () => entry.home());
    home.hidden = true;
    const grab = () => { entry.spin = false; if (entry.flight) { entry.now.apart = entry.flight.to.apart; entry.flight = undefined; } home.hidden = false; entry.held = true; };
    entry.paint = () => { if (take) take.textContent = entry.open ? text.whole : text.apart; };
    entry.turn = (across, down) => { grab(); entry.now.turn += across; entry.now.tilt = Math.max(-89, Math.min(89, entry.now.tilt + down)); wake(); };
    entry.zoom = (factor) => { grab(); entry.closer = Math.max(0.4, Math.min(8, entry.closer * factor)); wake(); };
    entry.toggle = () => { entry.open = !entry.open; entry.spin = false; entry.held = false; entry.closer = 1; entry.paint(); fly(entry, { ...goal(entry, entry.open ? 1 : 0) }, APART); };
    entry.home = () => { entry.spin = value.spin; entry.held = false; entry.closer = 1; home.hidden = true; fly(entry, goal(entry, entry.open ? 1 : 0), HOME); };
    let moved = 0;
    box.addEventListener("pointerdown", (event) => {
      event.stopPropagation();
      if (event.target !== box || event.button) return;
      box.setPointerCapture(event.pointerId); fingers.set(event.pointerId, [event.clientX, event.clientY]); moved = fingers.size > 1 ? Infinity : 0; box.style.cursor = "grabbing";
    });
    box.addEventListener("pointermove", (event) => {
      const from = fingers.get(event.pointerId);
      if (!from) return;
      event.stopPropagation();
      const x = event.clientX - from[0], y = event.clientY - from[1], unit = (box.getBoundingClientRect().height || 1) / entry.frame.height;
      moved += Math.abs(x) + Math.abs(y);
      if (moved < 4) return;
      const other = [...fingers].find(([id]) => id !== event.pointerId)?.[1];
      if (other) entry.zoom(Math.hypot(event.clientX - other[0], event.clientY - other[1]) / Math.max(1, Math.hypot(from[0] - other[0], from[1] - other[1])));
      else entry.turn((-x / unit) * 0.35, (y / unit) * 0.3);
      fingers.set(event.pointerId, [event.clientX, event.clientY]);
    });
    for (const type of ["pointerup", "pointercancel"]) box.addEventListener(type, (event) => { event.stopPropagation(); fingers.delete(event.pointerId); if (!fingers.size) box.style.cursor = "grab"; });
    // A press on the model never changes the slide.
    for (const type of ["click", "touchstart", "touchend"]) box.addEventListener(type, (event) => event.stopPropagation());
    box.addEventListener("click", (event) => { if (event.target === box && moved < 4 && take) entry.toggle(); });
    box.addEventListener("dblclick", (event) => { event.stopPropagation(); if (event.target === box && !take) entry.home(); });
    // With Ctrl or Command, as a map in a page does; a trackpad's pinch arrives the same way.
    box.addEventListener("wheel", (event) => { if (!event.ctrlKey && !event.metaKey) return; event.preventDefault(); event.stopPropagation(); entry.zoom(Math.exp(-Math.max(-50, Math.min(50, event.deltaY)) * 0.01)); }, { passive: false });
    box.addEventListener("keydown", (event) => {
      if (event.target !== box || event.altKey || event.ctrlKey || event.metaKey) return;
      const act = { ArrowLeft: () => entry.turn(-10, 0), ArrowRight: () => entry.turn(10, 0), ArrowUp: () => entry.turn(0, 8), ArrowDown: () => entry.turn(0, -8), "+": () => entry.zoom(1.15), "=": () => entry.zoom(1.15), "-": () => entry.zoom(1 / 1.15), Home: () => entry.home(), ...(take ? { Enter: () => entry.toggle() } : {}) }[event.key];
      if (act) { event.preventDefault(); event.stopPropagation(); act(); }
    });
    box.append(bar);
    entry.bar = bar;
    entry.paint();
    return box;
  }

  function off(entry) {
    entry.box?.remove();
    for (const { node } of entry.labels ?? []) node.remove();
    entry.group.style.visibility = "";
  }
  const onSlide = (entry) => entry.area.getClientRects().length > 0;
  function leave(entry, away) {
    entry.away = away;
    for (const node of [entry.box, ...entry.labels.map((label) => label.node)]) node.style.display = away ? "none" : "";
  }
  /** One model of the slide, from the moment its file is there. */
  function enter(entry, model, from) {
    entry.model = model;
    entry.open = false;
    entry.closer = 1;
    entry.spin = entry.value.spin;
    entry.labels = [...entry.group.querySelectorAll("[data-opf-model-label]")].map((drawn) => {
      const node = drawn.cloneNode(true), card = node.querySelector("rect");
      node.removeAttribute("visibility");
      node.style.opacity = "0";
      names.append(node);
      return { node, width: Number(drawn.getAttribute("data-width")), home: { x: Number(card.getAttribute("x")), y: Number(card.getAttribute("y")) }, opacity: 0 };
    });
    const start = goal(entry, 0);
    entry.now = from ? { ...from } : { ...start };
    entry.box = controls(entry);
    layer.append(entry.box);
    entry.group.style.visibility = "hidden";
    entry.away = false;
    // A click brings it later (the slide's `reveal`): until then nothing of it is there.
    if (!onSlide(entry)) leave(entry, true);
    else if (entry.value.apart === "auto" && model.shape.comesApart) { entry.open = true; entry.paint(); fly(entry, goal(entry, 1), from ? FLIGHT : APART); }
    else if (from) fly(entry, start, FLIGHT);
    last = win.performance.now();
    draw();
    wake();
  }

  const stage = {
    carries(svg) {
      let slide = svg;
      if (typeof svg === "string") { const template = doc.createElement("template"); template.innerHTML = svg; slide = template.content; }
      return modelsOfSvg(slide).some(({ value }) => entries.some((entry) => entry.now && !entry.away && entry.value.src === value.src));
    },
    show(svg, after) {
      if (destroyed || current === svg) return;
      current = svg;
      const turn = ++visit, before = entries.filter((entry) => entry.now && !entry.away);
      for (const entry of entries) off(entry);
      entries = modelsOfSvg(svg);
      if (!entries.length) { stage.clear(); return; }
      const page = svg.viewBox?.baseVal;
      if (page?.width) ({ width, height } = page);
      names.setAttribute("viewBox", `0 0 ${width} ${height}`);
      if (layer.previousSibling !== after) after.after(layer);
      for (const entry of entries) {
        const number = (name) => Number(entry.area.getAttribute(name));
        entry.frame = { x: number("x"), y: number("y"), width: number("width"), height: number("height") };
        entry.labels = [];
        const same = before.findIndex(({ value }) => value.src === entry.value.src), flown = same < 0 ? undefined : before.splice(same, 1)[0], from = flown?.now;
        // The model flies on, so its picture must not come back on the slide that leaves.
        if (flown) flown.group.style.visibility = "hidden";
        const model = load(entry.value.src);
        if (model.ready) enter(entry, model, from);
        else model.then((ready) => { if (turn === visit && !destroyed) enter(entry, ready, from); }, (error) => { if (turn === visit) onerror?.(entry.path, `The 3D model is shown as a picture: ${error?.message ?? error}`); });
      }
      draw();
    },
    /** A click showed or took away parts of the slide. */
    step() {
      for (const entry of entries) {
        if (!entry.now || entry.away === !onSlide(entry)) continue;
        leave(entry, !entry.away);
        entry.flight = undefined;
        entry.open = false;
        entry.now = goal(entry, 0);
        if (!entry.away && entry.value.apart === "auto" && entry.model.shape.comesApart) { entry.open = true; fly(entry, goal(entry, 1), APART); }
        entry.paint();
      }
      draw();
      wake();
    },
    clear() { current = undefined; visit++; for (const entry of entries) off(entry); entries = []; win.cancelAnimationFrame(frameRequest); frameRequest = 0; layer.remove(); },
    freeze() {
      if (!entries.some((entry) => entry.now && !entry.away)) return undefined;
      const still = layer.cloneNode(false), copy = doc.createElement("canvas");
      still.removeAttribute("data-opf-live-models");
      copy.width = canvas.width; copy.height = canvas.height;
      copy.getContext("2d").drawImage(canvas, 0, 0);
      copy.style.cssText = canvas.style.cssText;
      still.append(copy, names.cloneNode(true));
      return still;
    },
    hold(on) { held = on; if (!on) wake(); },
    /** What the first model shows now: for tests and hosts that follow it. */
    get now() { const entry = entries[0]; return entry?.now && { ...entry.now, moving: Boolean(entry.flight), open: entry.open }; },
    destroy() {
      stage.clear();
      destroyed = true;
      observer?.disconnect();
      scene.traverse((node) => { node.geometry?.dispose?.(); for (const material of [node.material].flat()) material?.dispose?.(); });
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
  const observer = typeof win.ResizeObserver === "function" ? new win.ResizeObserver(() => { if (entries.length) draw(); }) : undefined;
  observer?.observe(canvas);
  // The browser took the graphics card away: the still pictures come back.
  canvas.addEventListener("webglcontextlost", () => { if (!destroyed) { stage.clear(); destroyed = true; } });
  return stage;
}

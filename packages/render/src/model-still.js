// The still picture of a 3D model, drawn without a graphics card: PDF, PNG, thumbnails and the picture a presentation program shows where it has
// no 3D. The camera is core's (`modelCamera`), and the light, the materials and the tone are those of the live view (live-models.js), so the
// still picture gives way to it without a jump.
import { MODEL_FOV, modelAxes } from "@openpresentation/opf/model-file";
import { deflate } from "pako";
import { MODEL_LIGHT, MODEL_MIRROR } from "./model-light.js";

/** How strong the room and the lamp shine; the live view uses the same. */
export const ROOM_STRENGTH = 0.62;
export const LAMP = Object.freeze({ strength: 1.1, from: Object.freeze([3, 6, 5]) });
const LAMP_DIRECTION = (() => { const length = Math.hypot(...LAMP.from); return LAMP.from.map((value) => value / length); })();
/** Samples per side of a pixel. */
const SAMPLES = 2;

const levels = MODEL_LIGHT.map(({ roughness, width, height, data }) => {
  const bytes = Uint8Array.from(atob(data), (char) => char.charCodeAt(0));
  return { roughness, width, height, light: Float32Array.from(bytes, (byte) => 2 ** ((byte / 255) * Math.log2(45)) - 1) };
});

function lightAt({ width, height, light }, x, y, z) {
  const u = (Math.atan2(x, z) / (2 * Math.PI) + 0.5) * width - 0.5, v = Math.min(height - 1, Math.max(0, (Math.asin(Math.max(-1, Math.min(1, y))) / Math.PI + 0.5) * height - 0.5));
  const x0 = Math.floor(u), y0 = Math.floor(v), fx = u - x0, fy = v - y0, a = (x0 + width) % width, b = (x0 + 1 + width) % width, y1 = Math.min(height - 1, y0 + 1);
  return (light[y0 * width + a] * (1 - fx) + light[y0 * width + b] * fx) * (1 - fy) + (light[y1 * width + a] * (1 - fx) + light[y1 * width + b] * fx) * fy;
}
/** The room's light from a direction, as a surface of that roughness gathers it. */
function room(x, y, z, roughness) {
  const at = Math.min(levels.length - 1, Math.max(0, roughness * (levels.length - 1))), low = Math.min(levels.length - 2, Math.floor(at)), part = at - low;
  return lightAt(levels[low], x, y, z) * (1 - part) + (part > 0 ? lightAt(levels[low + 1], x, y, z) * part : 0);
}

const mirrors = Float32Array.from(atob(MODEL_MIRROR), (char) => char.charCodeAt(0) / 255);
/** The two mirror shares of a surface of that roughness, seen under that angle (1 is straight on). */
function mirrorShare(roughness, facing, out) {
  const u = Math.min(15, Math.max(0, roughness * 16 - 0.5)), v = Math.min(15, Math.max(0, facing * 16 - 0.5)), x = Math.min(14, u | 0), y = Math.min(14, v | 0), fx = u - x, fy = v - y;
  for (let part = 0; part < 2; part++) {
    const at = (y * 16 + x) * 2 + part;
    out[part] = (mirrors[at] * (1 - fx) + mirrors[at + 2] * fx) * (1 - fy) + (mirrors[at + 32] * (1 - fx) + mirrors[at + 34] * fx) * fy;
  }
}
const shares = new Float64Array(2);

const toLinear = Float32Array.from({ length: 256 }, (_, value) => { const c = value / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const GAMMA = Float32Array.from({ length: 4097 }, (_, at) => { const value = (at / 4096) ** 2; return (value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055) * 255; });
/** Light (0 to 1) as a screen value (0 to 255). */
const toByte = (value) => { const at = Math.sqrt(value <= 0 ? 0 : value >= 1 ? 1 : value) * 4096, low = at | 0; return low >= 4096 ? 255 : GAMMA[low] + (GAMMA[low + 1] - GAMMA[low]) * (at - low); };

/** A texture's value at a point, between its nearest four pixels: `[r, g, b, a]`, 0 to 1, colors as light when `color`. */
function texel(texture, u, v, color, out) {
  const { width, height, data } = texture.pixels, wrap = (value, size, repeat) => (repeat ? ((value % size) + size) % size : Math.max(0, Math.min(size - 1, value)));
  const x = (u * texture.scale[0] + texture.offset[0]) * width - 0.5, y = (v * texture.scale[1] + texture.offset[1]) * height - 0.5, x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
  out[0] = out[1] = out[2] = out[3] = 0;
  for (let corner = 0; corner < 4; corner++) {
    const weight = (corner & 1 ? fx : 1 - fx) * (corner & 2 ? fy : 1 - fy), at = (wrap(y0 + (corner >> 1), height, texture.repeatY) * width + wrap(x0 + (corner & 1), width, texture.repeatX)) * 4;
    for (let part = 0; part < 4; part++) out[part] += weight * (color && part < 3 ? toLinear[data[at + part]] : data[at + part] / 255);
  }
  return out;
}

const sampled = new Float64Array(4), shaded = new Float64Array(4);
/** The color of a point of a surface, as three.js's standard material and neutral tone draw it: `[r, g, b]` in 0 to 255 and the opacity. */
function shade(material, nx, ny, nz, vx, vy, vz, u, v, tint) {
  let [r, g, b, alpha] = material.color, metallic = material.metallic, roughness = material.roughness, [er, eg, eb] = material.emissive;
  if (tint) { r *= tint[0]; g *= tint[1]; b *= tint[2]; }
  if (material.colorTexture?.pixels) { texel(material.colorTexture, u, v, true, sampled); r *= sampled[0]; g *= sampled[1]; b *= sampled[2]; alpha *= sampled[3]; }
  if (material.surfaceTexture?.pixels) { texel(material.surfaceTexture, u, v, false, sampled); roughness *= sampled[1]; metallic *= sampled[2]; }
  if (material.emissiveTexture?.pixels) { texel(material.emissiveTexture, u, v, true, sampled); er *= sampled[0]; eg *= sampled[1]; eb *= sampled[2]; }
  if (material.opacity === "opaque") alpha = 1;
  else if (material.opacity === "mask") alpha = alpha < material.cutoff ? 0 : 1;
  if (!material.unlit) {
    const facing = Math.max(1e-4, nx * vx + ny * vy + nz * vz), rough = Math.min(1, Math.max(0.0525, roughness));
    const f0r = 0.04 * (1 - metallic) + r * metallic, f0g = 0.04 * (1 - metallic) + g * metallic, f0b = 0.04 * (1 - metallic) + b * metallic;
    const dr = r * (1 - metallic), dg = g * (1 - metallic), db = b * (1 - metallic);
    // The room: what the surface scatters, and what it mirrors around the bounced view.
    const around = room(nx, ny, nz, 1) * ROOM_STRENGTH;
    const bend = rough ** 4; // A rough surface mirrors more from straight above it.
    let rx = 2 * facing * nx - vx, ry = 2 * facing * ny - vy, rz = 2 * facing * nz - vz;
    rx += (nx - rx) * bend; ry += (ny - ry) * bend; rz += (nz - rz) * bend;
    const length = Math.hypot(rx, ry, rz) || 1, mirrored = room(rx / length, ry / length, rz / length, rough) * ROOM_STRENGTH;
    mirrorShare(rough, facing, shares);
    const fab0 = shares[0], fab1 = shares[1], ems = 1 - fab0 - fab1;
    const single = (f0) => f0 * fab0 + fab1, multi = (f0) => { const average = f0 + (1 - f0) * 0.047619; return ((single(f0) * average) / (1 - ems * average)) * ems; };
    // As a plastic and as a metal, in the share the material is one.
    const plastic1 = single(0.04), plastic2 = multi(0.04), left = 1 - plastic1 - plastic2;
    const mirror = (own, diffuse) => mirrored * (plastic1 * (1 - metallic) + single(own) * metallic) + (plastic2 * (1 - metallic) + multi(own) * metallic + diffuse * left) * around;
    let lr = mirror(r, dr), lg = mirror(g, dg), lb = mirror(b, db);
    // The lamp.
    const [sx, sy, sz] = LAMP_DIRECTION, lit = nx * sx + ny * sy + nz * sz;
    if (lit > 0) {
      let hx = vx + sx, hy = vy + sy, hz = vz + sz;
      const half = Math.hypot(hx, hy, hz) || 1; hx /= half; hy /= half; hz /= half;
      const nh = Math.max(0, nx * hx + ny * hy + nz * hz), vh = Math.max(0, vx * hx + vy * hy + vz * hz), a = rough * rough, a2 = a * a, d = nh * nh * (a2 - 1) + 1;
      const spread = a2 / (Math.PI * d * d), hidden = 0.5 / Math.max(1e-6, lit * Math.sqrt(a2 + (1 - a2) * facing * facing) + facing * Math.sqrt(a2 + (1 - a2) * lit * lit)), fresnel = 2 ** ((-5.55473 * vh - 6.98316) * vh);
      const glint = (f0) => (f0 * (1 - fresnel) + fresnel) * spread * hidden, light = lit * LAMP.strength;
      lr += light * (dr / Math.PI + glint(f0r)); lg += light * (dg / Math.PI + glint(f0g)); lb += light * (db / Math.PI + glint(f0b));
    }
    if (material.clearcoat > 0) {
      const coat = Math.max(0.0525, material.clearcoatRoughness);
      mirrorShare(coat, facing, shares);
      const over = (0.04 * shares[0] + shares[1]) * room(2 * facing * nx - vx, 2 * facing * ny - vy, 2 * facing * nz - vz, coat) * ROOM_STRENGTH * material.clearcoat;
      const under = 1 - material.clearcoat * (0.04 + 0.96 * 2 ** ((-5.55473 * facing - 6.98316) * facing));
      lr = lr * under + over; lg = lg * under + over; lb = lb * under + over;
    }
    r = lr; g = lg; b = lb;
  }
  r += er; g += eg; b += eb;
  // Khronos PBR neutral tone mapping, as in the live view.
  const low = Math.min(r, g, b), offset = low < 0.08 ? low - 6.25 * low * low : 0.04;
  r -= offset; g -= offset; b -= offset;
  const peak = Math.max(r, g, b), start = 0.8 - 0.04;
  if (peak >= start) {
    const d = 1 - start, next = 1 - (d * d) / (peak + d - start), pull = 1 - 1 / (0.15 * (peak - next) + 1), scale = next / peak;
    r = r * scale * (1 - pull) + next * pull; g = g * scale * (1 - pull) + next * pull; b = b * scale * (1 - pull) + next * pull;
  }
  shaded[0] = toByte(r); shaded[1] = toByte(g); shaded[2] = toByte(b); shaded[3] = alpha;
  return shaded;
}

/**
 * Draws a posed model (`readModelFile(bytes).pose(apart)`) as the camera sees it: `{ width, height, data, seen }`, `data` RGBA on a clear ground.
 * `frame` is the model's box on the slide and `slideHeight` the slide's height, both in the slide's pixels; `scale` picture pixels cover one.
 * `seen(point)` says whether a point of the model is in sight, or hidden behind another part.
 */
export function drawModel(posed, camera, frame, slideHeight, scale = 2) {
  return paint(posed, camera, frame, slideHeight, scale, SAMPLES);
}

/** `drawModel(...).seen` alone, for a view that is drawn elsewhere: quick enough for a model that moves. */
export function modelSight(posed, camera, frame, slideHeight, scale = 0.5) {
  return paint(posed, camera, frame, slideHeight, scale, 0);
}

function paint(posed, camera, frame, slideHeight, scale, quality) {
  const SAMPLES = quality || 1;
  const width = Math.max(1, Math.round(frame.width * scale)), height = Math.max(1, Math.round(frame.height * scale)), W = width * SAMPLES, H = height * SAMPLES;
  const { right, up, back } = modelAxes(camera), { target, distance } = camera, eye = target.map((value, axis) => value + back[axis] * distance);
  const focalX = (slideHeight / 2 / Math.tan((MODEL_FOV * Math.PI) / 360)) * (W / frame.width), focalY = focalX * ((H / frame.height) / (W / frame.width)), near = distance * 0.02;
  // Picture place and depth of every point.
  const placed = posed.meshes.map(({ positions }) => {
    const out = new Float32Array(positions.length);
    for (let at = 0; at < positions.length; at += 3) {
      const x = positions[at] - target[0], y = positions[at + 1] - target[1], z = positions[at + 2] - target[2], depth = distance - (back[0] * x + back[1] * y + back[2] * z);
      out[at] = W / 2 + ((right[0] * x + right[1] * y + right[2] * z) * focalX) / depth; out[at + 1] = H / 2 - ((up[0] * x + up[1] * y + up[2] * z) * focalY) / depth; out[at + 2] = depth;
    }
    return out;
  });
  // Every sample keeps the nearest solid triangle and one over its depth.
  const nearest = new Float32Array(W * H), owner = new Uint32Array(W * H), starts = [];
  let triangles = 1;
  for (const { indices } of posed.meshes) { starts.push(triangles); triangles += indices.length / 3; }
  // Runs over the samples a triangle covers, row by row. With an `id` it keeps the nearest one per sample; without, it calls `visit`.
  const cover = (points, a, b, c, id, visit) => {
    const ax = points[a], ay = points[a + 1], bx = points[b], by = points[b + 1], cx = points[c], cy = points[c + 1], da = points[a + 2], db = points[b + 2], dc = points[c + 2];
    if (da < near || db < near || dc < near) return;
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (!area) return;
    const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5)), x1 = Math.min(W - 1, Math.floor(Math.max(ax, bx, cx) - 0.5)), y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5)), y1 = Math.min(H - 1, Math.floor(Math.max(ay, by, cy) - 0.5));
    if (x0 > x1 || y0 > y1) return;
    const ia = 1 / da, ib = 1 / db - ia, ic = 1 / dc - ia, one = 1 / area, stepB = (cy - ay) * one, stepC = (ay - by) * one, stepA = -stepB - stepC, stepNear = stepB * ib + stepC * ic, edge = -1e-6, left = x0 + 0.5 - ax;
    for (let y = y0; y <= y1; y++) {
      const py = y + 0.5 - ay;
      const wb = (left * (cy - ay) - py * (cx - ax)) * one, wc = ((bx - ax) * py - (by - ay) * left) * one, wa = 1 - wb - wc;
      // The row's first and last sample inside all three sides.
      let from = 0, to = x1 - x0;
      if (stepA > 0) from = Math.max(from, Math.ceil((edge - wa) / stepA)); else if (stepA < 0) to = Math.min(to, Math.floor((edge - wa) / stepA)); else if (wa < edge) continue;
      if (stepB > 0) from = Math.max(from, Math.ceil((edge - wb) / stepB)); else if (stepB < 0) to = Math.min(to, Math.floor((edge - wb) / stepB)); else if (wb < edge) continue;
      if (stepC > 0) from = Math.max(from, Math.ceil((edge - wc) / stepC)); else if (stepC < 0) to = Math.min(to, Math.floor((edge - wc) / stepC)); else if (wc < edge) continue;
      let sample = y * W + x0 + from, closeness = ia + wb * ib + wc * ic + from * stepNear;
      if (id) for (let x = from; x <= to; x++, sample++, closeness += stepNear) { if (closeness > nearest[sample]) { nearest[sample] = closeness; owner[sample] = id; } }
      else for (let x = from; x <= to; x++, sample++, closeness += stepNear) visit(sample, closeness);
    }
  };
  // A side that faces away shows only on a two-sided material.
  const facesAway = (points, a, b, c) => (points[b] - points[a]) * (points[c + 1] - points[a + 1]) - (points[b + 1] - points[a + 1]) * (points[c] - points[a]) > 0;
  const veils = [];
  posed.meshes.forEach(({ indices, material }, mesh) => {
    const points = placed[mesh], first = starts[mesh];
    for (let at = 0; at < indices.length; at += 3) {
      const a = indices[at] * 3, b = indices[at + 1] * 3, c = indices[at + 2] * 3;
      if (!material.doubleSided && facesAway(points, a, b, c)) continue;
      if (material.opacity === "blend") { veils.push({ mesh, at, depth: points[a + 2] + points[b + 2] + points[c + 2] }); continue; }
      cover(points, a, b, c, first + at / 3);
    }
  });
  const slack = 0.02 * Math.hypot(...posed.bounds.max.map((value, axis) => value - posed.bounds.min[axis]));
  const seen = (point) => {
    const from = point.map((value, axis) => value - target[axis]), along = (axis) => axis[0] * from[0] + axis[1] * from[1] + axis[2] * from[2], depth = distance - along(back);
    const x = Math.round(W / 2 + (along(right) * focalX) / depth), y = Math.round(H / 2 - (along(up) * focalY) / depth);
    if (depth < near || x < 0 || y < 0 || x >= W || y >= H) return false;
    // Nothing nearer in the samples around it: a label sits on the edge of its part.
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const sx = x + dx, sy = y + dy; if (sx < 0 || sy < 0 || sx >= W || sy >= H) continue; const closeness = nearest[sy * W + sx]; if (!closeness || 1 / closeness > depth - slack) return true; }
    return false;
  };
  if (!quality) return seen;
  const meshOf = (id) => { let low = 0, high = starts.length - 1; while (low < high) { const middle = (low + high + 1) >> 1; if (starts[middle] <= id) low = middle; else high = middle - 1; } return low; };
  const tint = [1, 1, 1];
  // The color of a triangle under a point of the picture.
  const colorAt = (mesh, at, x, y) => {
    const { indices, positions, normals, uvs, colors, material } = posed.meshes[mesh], points = placed[mesh], ia = indices[at], ib = indices[at + 1], ic = indices[at + 2], a = ia * 3, b = ib * 3, c = ic * 3;
    const ax = points[a], ay = points[a + 1], ux = points[b] - ax, uy = points[b + 1] - ay, wx = points[c] - ax, wy = points[c + 1] - ay, one = 1 / (ux * wy - uy * wx);
    let wb = ((x - ax) * wy - (y - ay) * wx) * one, wc = (ux * (y - ay) - uy * (x - ax)) * one, wa = 1 - wb - wc;
    // A sample at an edge can lie just outside.
    wa = Math.max(0, wa) / points[a + 2]; wb = Math.max(0, wb) / points[b + 2]; wc = Math.max(0, wc) / points[c + 2];
    const sum = wa + wb + wc || 1; wa /= sum; wb /= sum; wc /= sum;
    let nx = normals[a] * wa + normals[b] * wb + normals[c] * wc, ny = normals[a + 1] * wa + normals[b + 1] * wb + normals[c + 1] * wc, nz = normals[a + 2] * wa + normals[b + 2] * wb + normals[c + 2] * wc;
    let size = Math.hypot(nx, ny, nz) || 1; if (facesAway(points, a, b, c)) size = -size; nx /= size; ny /= size; nz /= size;
    let vx = eye[0] - (positions[a] * wa + positions[b] * wb + positions[c] * wc), vy = eye[1] - (positions[a + 1] * wa + positions[b + 1] * wb + positions[c + 1] * wc), vz = eye[2] - (positions[a + 2] * wa + positions[b + 2] * wb + positions[c + 2] * wc);
    const far = Math.hypot(vx, vy, vz) || 1; vx /= far; vy /= far; vz /= far;
    if (colors) for (let part = 0; part < 3; part++) tint[part] = colors[a + part] * wa + colors[b + part] * wb + colors[c + part] * wc;
    const u = uvs ? uvs[ia * 2] * wa + uvs[ib * 2] * wb + uvs[ic * 2] * wc : 0, v = uvs ? uvs[ia * 2 + 1] * wa + uvs[ib * 2 + 1] * wb + uvs[ic * 2 + 1] * wc : 0;
    return shade(material, nx, ny, nz, vx, vy, vz, u, v, colors ? tint : undefined);
  };
  const color = new Float32Array(width * height * 4), ids = new Uint32Array(SAMPLES * SAMPLES), share = 1 / (SAMPLES * SAMPLES);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    let any = 0;
    for (let sample = 0; sample < ids.length; sample++) any |= ids[sample] = owner[(y * SAMPLES + ((sample / SAMPLES) | 0)) * W + x * SAMPLES + (sample % SAMPLES)];
    if (!any) continue;
    const out = (y * width + x) * 4;
    for (let sample = 0; sample < ids.length; sample++) {
      const id = ids[sample];
      if (!id) continue;
      // Samples of one triangle share a color, taken at their middle.
      let count = 0, sx = 0, sy = 0;
      for (let other = sample; other < ids.length; other++) if (ids[other] === id) { count++; sx += other % SAMPLES; sy += (other / SAMPLES) | 0; ids[other] = 0; }
      const mesh = meshOf(id), own = colorAt(mesh, (id - starts[mesh]) * 3, x * SAMPLES + sx / count + 0.5, y * SAMPLES + sy / count + 0.5), weight = count * share * own[3];
      color[out] += own[0] * weight; color[out + 1] += own[1] * weight; color[out + 2] += own[2] * weight; color[out + 3] += weight;
    }
  }
  // Glass and other see-through parts, the farthest first, over what is behind them.
  const touched = new Map();
  for (const { mesh, at } of veils.sort((a, b) => b.depth - a.depth)) {
    const points = placed[mesh], { indices } = posed.meshes[mesh];
    touched.clear();
    cover(points, indices[at] * 3, indices[at + 1] * 3, indices[at + 2] * 3, 0, (sample, closeness) => { if (closeness > nearest[sample]) { const pixel = (((sample / W) | 0) / SAMPLES | 0) * width + (((sample % W) / SAMPLES) | 0); touched.set(pixel, (touched.get(pixel) ?? 0) + share); } });
    for (const [pixel, part] of touched) {
      const own = colorAt(mesh, at, ((pixel % width) + 0.5) * SAMPLES, (((pixel / width) | 0) + 0.5) * SAMPLES), weight = own[3] * part, out = pixel * 4;
      for (let channel = 0; channel < 3; channel++) color[out + channel] = own[channel] * weight + color[out + channel] * (1 - weight);
      color[out + 3] = weight + color[out + 3] * (1 - weight);
    }
  }
  const data = new Uint8Array(width * height * 4);
  for (let at = 0; at < data.length; at += 4) {
    const alpha = color[at + 3];
    if (alpha <= 0) continue;
    data[at] = Math.min(255, Math.round(color[at] / alpha)); data[at + 1] = Math.min(255, Math.round(color[at + 1] / alpha)); data[at + 2] = Math.min(255, Math.round(color[at + 2] / alpha)); data[at + 3] = Math.round(alpha * 255);
  }
  return { width, height, data, seen };
}

const CRC = Uint32Array.from({ length: 256 }, (_, index) => { let value = index; for (let bit = 0; bit < 8; bit++) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1; return value >>> 0; });

/** RGBA pixels as a PNG file. */
export function rgbaPng({ width, height, data }) {
  const lines = new Uint8Array(height * (width * 4 + 1));
  for (let y = 0; y < height; y++) {
    const to = y * (width * 4 + 1), from = y * width * 4;
    lines[to] = 1; // Each byte as the difference from the pixel before it, which packs smooth shading well.
    for (let x = 0; x < width * 4; x++) lines[to + 1 + x] = data[from + x] - (x < 4 ? 0 : data[from + x - 4]);
  }
  const packed = deflate(lines, { level: 4 }), out = new Uint8Array(8 + 25 + 12 + packed.length + 12), view = new DataView(out.buffer);
  out.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  let at = 8;
  const chunk = (type, body) => {
    view.setUint32(at, body.length);
    for (let index = 0; index < 4; index++) out[at + 4 + index] = type.charCodeAt(index);
    out.set(body, at + 8);
    let crc = 0xffffffff;
    for (let index = at + 4; index < at + 8 + body.length; index++) crc = CRC[(crc ^ out[index]) & 255] ^ (crc >>> 8);
    view.setUint32(at + 8 + body.length, (crc ^ 0xffffffff) >>> 0);
    at += 12 + body.length;
  };
  const head = new Uint8Array(13), headView = new DataView(head.buffer);
  headView.setUint32(0, width); headView.setUint32(4, height); head.set([8, 6, 0, 0, 0], 8);
  chunk("IHDR", head); chunk("IDAT", packed); chunk("IEND", new Uint8Array(0));
  return out;
}

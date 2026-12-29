/**
 * Reads a 3D model file (binary glTF 2.0, `.glb`) without a graphics card: its parts, its shape whole or taken apart, and where the camera
 * stands for a view. The still picture, the PowerPoint export and the live view all use this camera, so they show the same thing.
 */
import { MODEL_LABEL, MODEL_LABEL_ROOM, modelValue, placeModelLabels, type ModelValue, type ModelViewValue } from "./model.js";

// What a live view needs from the content kind, so that it loads this entry alone.
export { MODEL_LABEL, modelValue, placeModelLabels };
export type { ModelLabelInput, ModelLabelPlace, ModelValue, ModelViewValue } from "./model.js";

/** The camera's angle of view over the height of the slide, in degrees. */
export const MODEL_FOV = 26;
/** The largest file an engine reads. */
export const MODEL_MAX_BYTES = 128 * 1024 * 1024;

export class ModelFileError extends Error {
  readonly code: "model-unreadable" | "model-unsupported";
  constructor(message: string, code: ModelFileError["code"] = "model-unreadable") { super(message); this.name = "ModelFileError"; this.code = code; }
}

type Obj = Record<string, any>;
type Vec3 = [number, number, number];
export interface ModelBounds { min: Vec3; max: Vec3 }

/** A picture on a surface; the reader of the file gives it its `pixels` (RGBA), and without them the surface has a plain color. */
export interface ModelImage { bytes: Uint8Array; mediaType: string; pixels?: { width: number; height: number; data: Uint8Array | Uint8ClampedArray } }
export interface ModelTexture { image: ModelImage; repeatX: boolean; repeatY: boolean; scale: [number, number]; offset: [number, number] }
export interface ModelMaterial {
  color: [number, number, number, number];
  metallic: number; roughness: number; emissive: Vec3; clearcoat: number; clearcoatRoughness: number;
  opacity: "opaque" | "mask" | "blend"; cutoff: number; doubleSided: boolean; unlit: boolean;
  colorTexture?: ModelTexture; surfaceTexture?: ModelTexture; emissiveTexture?: ModelTexture;
}
/** One mesh of one material in the pose that was asked for: positions and normals in the model's own space. */
export interface ModelMesh { positions: Float32Array; normals: Float32Array; uvs?: Float32Array; colors?: Float32Array; indices: Uint32Array; material: ModelMaterial }

export interface PosedModel {
  meshes: ModelMesh[];
  bounds: ModelBounds;
  /** The box of a named part, or undefined when the file has no part of that name. */
  part(name: string): ModelBounds | undefined;
  /** The outermost points of the model: whatever holds them holds the whole of it. */
  hull: Vec3[];
  /** The points of a part that a label can hold on to, the one nearest the middle of its top or bottom side first; a label takes the first in sight. */
  pins(name: string, above: boolean): Vec3[] | undefined;
}
export interface ModelFile {
  /** The names a document can use for the parts, in file order. */
  parts: string[];
  /** The pictures on its surfaces. */
  images: ModelImage[];
  /** Whether the file has the animation that takes the model apart. */
  comesApart: boolean;
  /** How long that animation runs, in seconds. */
  apartSeconds: number;
  /** Which of the file's animations it is. */
  apartIndex: number;
  /** Whether the parts have bones, which PowerPoint needs to move them. */
  rigged: boolean;
  /** Whether the file has the part. */
  hasPart(name: string): boolean;
  /** The model whole (0), taken apart (1) or in between. */
  pose(apart: number): PosedModel;
}

const SIZES: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };
/** What this reader leaves out when a file only uses it, and what it cannot read a file without. */
const UNREADABLE: Record<string, string> = {
  KHR_draco_mesh_compression: "Draco compression", EXT_meshopt_compression: "Meshopt compression", KHR_meshopt_compression: "Meshopt compression", KHR_texture_basisu: "Basis textures",
};
const identity = () => new Float64Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

function multiply(a: Float64Array, b: Float64Array): Float64Array {
  const out = new Float64Array(16);
  for (let column = 0; column < 4; column++) for (let row = 0; row < 4; row++)
    out[column * 4 + row] = a[row]! * b[column * 4]! + a[4 + row]! * b[column * 4 + 1]! + a[8 + row]! * b[column * 4 + 2]! + a[12 + row]! * b[column * 4 + 3]!;
  return out;
}

function compose([x, y, z, w]: number[], t: number[], s: number[]): Float64Array {
  const [qx, qy, qz, qw] = [x!, y!, z!, w!], [sx, sy, sz] = s as Vec3;
  return new Float64Array([
    (1 - 2 * (qy * qy + qz * qz)) * sx, 2 * (qx * qy + qz * qw) * sx, 2 * (qx * qz - qy * qw) * sx, 0,
    2 * (qx * qy - qz * qw) * sy, (1 - 2 * (qx * qx + qz * qz)) * sy, 2 * (qy * qz + qx * qw) * sy, 0,
    2 * (qx * qz + qy * qw) * sz, 2 * (qy * qz - qx * qw) * sz, (1 - 2 * (qx * qx + qy * qy)) * sz, 0,
    t[0]!, t[1]!, t[2]!, 1,
  ]);
}

/** The inverse transpose of the upper 3 x 3, up to a positive factor: what turns a normal. */
function normalMatrix(m: Float64Array): number[] {
  const [a, b, c, d, e, f, g, h, i] = [m[0]!, m[1]!, m[2]!, m[4]!, m[5]!, m[6]!, m[8]!, m[9]!, m[10]!];
  const out = [e * i - f * h, f * g - d * i, d * h - e * g, c * h - b * i, a * i - c * g, b * g - a * h, b * f - c * e, c * d - a * f, a * e - b * d];
  return a * out[0]! + b * out[1]! + c * out[2]! < 0 ? out.map((value) => -value) : out;
}

const plain = (name: string) => name.trim().toLowerCase().replace(/[\s_]+/g, " ");
const short = (name: string) => name.trim().replace(/[\s_-]*(?:bone|part)$/i, "") || name.trim();

const clamp = (value: unknown, low: number, high: number, absent: number) => (typeof value === "number" && Number.isFinite(value) ? Math.min(high, Math.max(low, value)) : absent);

/** Reads a GLB. Throws a `ModelFileError` that says what is wrong with the file. */
export function readModelFile(bytes: Uint8Array): ModelFile {
  if (bytes.length > MODEL_MAX_BYTES) throw new ModelFileError(`The model is larger than ${MODEL_MAX_BYTES / 1024 / 1024} MB.`);
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 20 || data.getUint32(0, true) !== 0x46546c67) throw new ModelFileError("The file is not a 3D model in the GLB format.");
  if (data.getUint32(4, true) !== 2) throw new ModelFileError("The model is not glTF 2.0.");
  let gltf: Obj | undefined, bin: Uint8Array = new Uint8Array(0);
  for (let at = 12; at + 8 <= bytes.length;) {
    const length = data.getUint32(at, true), type = data.getUint32(at + 4, true);
    if (at + 8 + length > bytes.length) throw new ModelFileError("The model file is cut short.");
    const chunk = bytes.subarray(at + 8, at + 8 + length);
    if (type === 0x4e4f534a && !gltf) { try { gltf = JSON.parse(new TextDecoder().decode(chunk)); } catch { throw new ModelFileError("The model's description is not readable."); } }
    else if (type === 0x004e4942 && !bin.length) bin = chunk;
    at += 8 + length + ((4 - (length % 4)) % 4);
  }
  if (!gltf || typeof gltf !== "object") throw new ModelFileError("The model file has no description.");
  try { return new Reader(gltf, bin).model(); }
  catch (error) {
    if (error instanceof ModelFileError) throw error;
    throw new ModelFileError("The model file is damaged: it names data it does not hold.");
  }
}

interface Source { node: number; skin?: number; positions: Float32Array; normals: Float32Array; uvs?: Float32Array; colors?: Float32Array; joints?: Float32Array; weights?: Float32Array; indices: Uint32Array; material: ModelMaterial }

class Reader {
  private readonly nodes: Obj[];
  private readonly parents: number[];
  private readonly views = new Map<number, Uint8Array>();
  constructor(private readonly gltf: Obj, private readonly bin: Uint8Array) {
    const missing = (Array.isArray(gltf.extensionsRequired) ? gltf.extensionsRequired : []).filter((name: string) => UNREADABLE[name]);
    if (missing.length) throw new ModelFileError(`The model uses ${[...new Set(missing.map((name: string) => UNREADABLE[name]))].join(" and ")}, which is not read here. Export it again without it.`, "model-unsupported");
    this.nodes = Array.isArray(gltf.nodes) ? gltf.nodes : [];
    this.parents = this.nodes.map(() => -1);
    this.nodes.forEach((node, index) => { for (const child of node.children ?? []) if (this.nodes[child]) this.parents[child] = index; });
    // A damaged file may hang a node below itself; every walk up the tree relies on an end.
    const checked = new Uint8Array(this.nodes.length);
    for (let index = 0; index < this.nodes.length; index++) {
      const way: number[] = [];
      for (let at = index; at >= 0 && checked[at] !== 2; at = this.parents[at]!) { if (checked[at] === 1) throw new RangeError("loop"); checked[at] = 1; way.push(at); }
      for (const at of way) checked[at] = 2;
    }
  }

  private view(index: number): Uint8Array {
    const known = this.views.get(index);
    if (known) return known;
    const view = this.gltf.bufferViews[index], buffer = this.gltf.buffers[view.buffer];
    if (buffer.uri !== undefined || view.buffer !== 0) throw new ModelFileError("The model keeps its data in another file. Export it as one .glb file.", "model-unsupported");
    const from = view.byteOffset ?? 0;
    if (from + view.byteLength > this.bin.length) throw new RangeError("view");
    const out = this.bin.subarray(from, from + view.byteLength);
    this.views.set(index, out);
    return out;
  }

  private numbers(index: number): Float32Array {
    const accessor = this.gltf.accessors[index], size = SIZES[accessor.type]!, count = accessor.count as number, out = new Float32Array(count * size);
    const fill = (view: number, offset: number, componentType: number, items: number, put: (item: number, part: number, value: number) => void, width = size) => {
      const bytes = this.view(view), data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), step = componentType === 5126 || componentType === 5125 ? 4 : componentType === 5122 || componentType === 5123 ? 2 : 1;
      const stride = (width === size ? this.gltf.bufferViews[view].byteStride : undefined) ?? step * width;
      const norm = accessor.normalized && width === size ? { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 }[componentType as 5120] ?? 1 : 1;
      const read = componentType === 5126 ? (at: number) => data.getFloat32(at, true) : componentType === 5125 ? (at: number) => data.getUint32(at, true) : componentType === 5123 ? (at: number) => data.getUint16(at, true)
        : componentType === 5122 ? (at: number) => data.getInt16(at, true) : componentType === 5121 ? (at: number) => data.getUint8(at) : (at: number) => data.getInt8(at);
      for (let item = 0; item < items; item++) for (let part = 0; part < width; part++) {
        const value = read(offset + item * stride + part * step) / norm;
        put(item, part, norm === 1 ? value : Math.max(-1, value));
      }
    };
    if (accessor.bufferView !== undefined) fill(accessor.bufferView, accessor.byteOffset ?? 0, accessor.componentType, count, (item, part, value) => { out[item * size + part] = value; });
    const sparse = accessor.sparse;
    if (sparse) {
      const at = new Uint32Array(sparse.count);
      fill(sparse.indices.bufferView, sparse.indices.byteOffset ?? 0, sparse.indices.componentType, sparse.count, (item, _part, value) => { at[item] = value; }, size === 1 ? 1 : 1);
      fill(sparse.values.bufferView, sparse.values.byteOffset ?? 0, accessor.componentType, sparse.count, (item, part, value) => { if (at[item]! < count) out[at[item]! * size + part] = value; });
    }
    return out;
  }

  private indices(primitive: Obj, vertices: number): Uint32Array {
    let list: Uint32Array;
    if (primitive.indices === undefined) { list = new Uint32Array(vertices); for (let index = 0; index < vertices; index++) list[index] = index; }
    else {
      const accessor = this.gltf.accessors[primitive.indices], bytes = this.view(accessor.bufferView), data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), from = accessor.byteOffset ?? 0;
      list = new Uint32Array(accessor.count);
      for (let index = 0; index < list.length; index++) {
        const value = accessor.componentType === 5125 ? data.getUint32(from + index * 4, true) : accessor.componentType === 5123 ? data.getUint16(from + index * 2, true) : data.getUint8(from + index);
        if (value >= vertices) throw new RangeError("index");
        list[index] = value;
      }
    }
    const mode = primitive.mode ?? 4;
    if (mode === 4) return list.subarray(0, list.length - (list.length % 3));
    const out: number[] = [];
    for (let index = 2; index < list.length; index++) {
      if (mode === 5) out.push(list[index - 2 + (index % 2)]!, list[index - 1 - (index % 2)]!, list[index]!);
      else out.push(list[0]!, list[index - 1]!, list[index]!);
    }
    return Uint32Array.from(out);
  }

  private texture(info: Obj | undefined): ModelTexture | undefined {
    const texture = info && this.gltf.textures?.[info.index], image = texture && this.gltf.images?.[texture.source ?? texture.extensions?.EXT_texture_webp?.source];
    // A second set of texture coordinates, or a picture in another file: the part is drawn in its plain color.
    if (!info || !image || image.bufferView === undefined || (info.extensions?.KHR_texture_transform?.texCoord ?? info.texCoord ?? 0) !== 0) return undefined;
    const sampler = this.gltf.samplers?.[texture.sampler] ?? {}, moved = info.extensions?.KHR_texture_transform ?? {};
    return { image: this.image(image), repeatX: sampler.wrapS !== 33071, repeatY: sampler.wrapT !== 33071, scale: moved.scale ?? [1, 1], offset: moved.offset ?? [0, 0] };
  }
  private readonly images = new Map<Obj, ModelImage>();
  private image(image: Obj): ModelImage {
    let own = this.images.get(image);
    if (!own) {
      own = { bytes: this.view(image.bufferView), mediaType: String(image.mimeType ?? "image/png") };
      this.images.set(image, own);
    }
    return own;
  }

  private material(index: number | undefined): ModelMaterial {
    const material: Obj = (index === undefined ? undefined : this.gltf.materials?.[index]) ?? {}, pbr: Obj = material.pbrMetallicRoughness ?? {}, extra: Obj = material.extensions ?? {};
    const color = Array.isArray(pbr.baseColorFactor) ? pbr.baseColorFactor : [1, 1, 1, 1], glow = Array.isArray(material.emissiveFactor) ? material.emissiveFactor : [0, 0, 0], strength = clamp(extra.KHR_materials_emissive_strength?.emissiveStrength, 0, 1000, 1);
    const colorTexture = this.texture(pbr.baseColorTexture), surfaceTexture = this.texture(pbr.metallicRoughnessTexture), emissiveTexture = this.texture(material.emissiveTexture);
    return {
      color: [0, 1, 2, 3].map((part) => clamp(color[part], 0, 1, 1)) as ModelMaterial["color"], emissive: [0, 1, 2].map((part) => clamp(glow[part], 0, 1, 0) * strength) as Vec3,
      metallic: clamp(pbr.metallicFactor, 0, 1, 1), roughness: clamp(pbr.roughnessFactor, 0, 1, 1),
      clearcoat: clamp(extra.KHR_materials_clearcoat?.clearcoatFactor, 0, 1, 0), clearcoatRoughness: clamp(extra.KHR_materials_clearcoat?.clearcoatRoughnessFactor, 0, 1, 0),
      opacity: material.alphaMode === "BLEND" ? "blend" : material.alphaMode === "MASK" ? "mask" : "opaque", cutoff: clamp(material.alphaCutoff, 0, 1, 0.5),
      doubleSided: material.doubleSided === true, unlit: extra.KHR_materials_unlit !== undefined,
      ...(colorTexture ? { colorTexture } : {}), ...(surfaceTexture ? { surfaceTexture } : {}), ...(emissiveTexture ? { emissiveTexture } : {}),
    };
  }

  private sources(shown: ReadonlySet<number>): Source[] {
    const out: Source[] = [], materials = new Map<number | undefined, ModelMaterial>();
    this.nodes.forEach((node, index) => {
      if (node.mesh === undefined || !shown.has(index)) return;
      for (const primitive of this.gltf.meshes[node.mesh].primitives as Obj[]) {
        if (![4, 5, 6].includes(primitive.mode ?? 4) || primitive.attributes?.POSITION === undefined) continue;
        if (primitive.extensions?.KHR_draco_mesh_compression && this.gltf.accessors[primitive.attributes.POSITION].bufferView === undefined) throw new ModelFileError("The model uses Draco compression, which is not read here. Export it again without it.", "model-unsupported");
        const { POSITION, NORMAL, TEXCOORD_0, COLOR_0, JOINTS_0, WEIGHTS_0 } = primitive.attributes, positions = this.numbers(POSITION), vertices = positions.length / 3, indices = this.indices(primitive, vertices);
        if (!materials.has(primitive.material)) materials.set(primitive.material, this.material(primitive.material));
        let colors = COLOR_0 === undefined ? undefined : this.numbers(COLOR_0);
        if (colors && this.gltf.accessors[COLOR_0].type === "VEC4") colors = Float32Array.from({ length: vertices * 3 }, (_, at) => colors![Math.floor(at / 3) * 4 + (at % 3)]!);
        out.push({
          node: index, ...(node.skin !== undefined && JOINTS_0 !== undefined && WEIGHTS_0 !== undefined ? { skin: node.skin, joints: this.numbers(JOINTS_0), weights: this.numbers(WEIGHTS_0) } : {}),
          positions, normals: NORMAL === undefined ? flatNormals(positions, indices) : this.numbers(NORMAL), ...(TEXCOORD_0 === undefined ? {} : { uvs: this.numbers(TEXCOORD_0) }), ...(colors ? { colors } : {}), indices, material: materials.get(primitive.material)!,
        });
      }
    });
    return out;
  }

  /** Every node's place, with the parts moved to `apart` of the way. */
  private worlds(tracks: readonly Track[], seconds: number): Float64Array[] {
    const moved = this.nodes.map((node) => ({ rotation: node.rotation ?? [0, 0, 0, 1], translation: node.translation ?? [0, 0, 0], scale: node.scale ?? [1, 1, 1], matrix: node.matrix as number[] | undefined }));
    for (const track of tracks) { const own = moved[track.node]; if (own) { (own as Obj)[track.path] = sample(track, seconds); own.matrix = undefined; } }
    const out: Float64Array[] = new Array(this.nodes.length);
    const world = (index: number): Float64Array => {
      if (out[index]) return out[index]!;
      const own = moved[index]!, local = own.matrix ? Float64Array.from(own.matrix) : compose(own.rotation, own.translation, own.scale), parent = this.parents[index]!;
      const placed = parent < 0 ? local : multiply(world(parent), local);
      out[index] = placed;
      return placed;
    };
    for (const index of this.nodes.keys()) world(index);
    return out;
  }

  model(): ModelFile {
    const scene = this.gltf.scenes?.[this.gltf.scene ?? 0], shown = new Set<number>();
    const add = (index: number) => { if (!this.nodes[index] || shown.has(index)) return; shown.add(index); for (const child of this.nodes[index]!.children ?? []) add(child); };
    for (const root of scene?.nodes ?? this.nodes.flatMap((_, index) => (this.parents[index]! < 0 ? [index] : []))) add(root);
    const sources = this.sources(shown);
    if (!sources.length) throw new ModelFileError("The model file has no shape to show.");
    const vertices = sources.reduce((sum, source) => sum + source.positions.length / 3, 0);
    if (vertices > 8_000_000) throw new ModelFileError("The model has more than eight million points. Simplify it first.", "model-unsupported");

    const animations: Obj[] = this.gltf.animations ?? [], apartIndex = animations.findIndex((animation) => plain(String(animation.name ?? "")) === "apart"), tracks = apartIndex < 0 ? [] : this.tracks(animations[apartIndex]!);
    const apartSeconds = Math.max(0, ...tracks.map((track) => track.times.at(-1) ?? 0));

    const under = (index: number, root: number) => { for (let at = index; at >= 0; at = this.parents[at]!) if (at === root) return true; return false; };
    // The vertices of each node with a name: those of the meshes below it, and those its bone (or a bone below it) holds most.
    const skins: Obj[] = this.gltf.skins ?? [];
    const holder = sources.map((source) => {
      if (!source.joints || !source.weights) return undefined;
      const joints = skins[source.skin!]!.joints as number[], out = new Int32Array(source.positions.length / 3);
      for (let vertex = 0; vertex < out.length; vertex++) {
        let best = 0;
        for (let part = 1; part < 4; part++) if (source.weights[vertex * 4 + part]! > source.weights[vertex * 4 + best]!) best = part;
        out[vertex] = joints[source.joints[vertex * 4 + best]!] ?? -1;
      }
      return out;
    });
    const named = this.nodes.flatMap((node, index) => (typeof node.name === "string" && node.name.trim() !== "" && (shown.has(index) || skins.some((skin) => skin.joints.includes(index))) ? [{ index, name: node.name }] : []));
    const cache = new Map<string, { source: number; vertices?: Uint32Array }[] | undefined>();
    const members = (name: string) => {
      const key = plain(name);
      if (cache.has(key)) return cache.get(key);
      const exact = named.filter((node) => plain(node.name) === key), roots = exact.length ? exact : named.filter((node) => plain(short(node.name)) === plain(short(name)));
      const found = sources.flatMap((source, at): { source: number; vertices?: Uint32Array }[] => {
        if (roots.some((root) => under(source.node, root.index))) return [{ source: at }];
        const own = holder[at];
        if (!own) return [];
        const bones = new Set([...new Set(own)].filter((bone) => bone >= 0 && roots.some((root) => under(bone, root.index))));
        if (!bones.size) return [];
        return [{ source: at, vertices: Uint32Array.from(own.keys()).filter((vertex) => bones.has(own[vertex]!)) }];
      });
      const out = found.length ? found : undefined;
      cache.set(key, out);
      return out;
    };
    const parts = [...new Set(named.filter((node) => !under(sources[0]!.node, node.index) || !sources.every((source) => under(source.node, node.index))).map((node) => short(node.name)))];

    const pose = (apart: number): PosedModel => {
      const worlds = this.worlds(tracks, Math.min(1, Math.max(0, apart)) * apartSeconds);
      const meshes = sources.map((source): ModelMesh => ({ ...this.placed(source, worlds), ...(source.uvs ? { uvs: source.uvs } : {}), ...(source.colors ? { colors: source.colors } : {}), indices: source.indices, material: source.material }));
      const walk = (name: string | undefined, visit: (x: number, y: number, z: number) => void): boolean => {
        const own = name === undefined ? meshes.map((_, source) => ({ source, vertices: undefined })) : members(name);
        if (!own) return false;
        for (const { source, vertices: list } of own) {
          const { positions } = meshes[source]!, count = list ? list.length : positions.length / 3;
          for (let at = 0; at < count; at++) { const vertex = (list ? list[at]! : at) * 3; visit(positions[vertex]!, positions[vertex + 1]!, positions[vertex + 2]!); }
        }
        return true;
      };
      const boxOf = (name?: string): ModelBounds | undefined => {
        const min: Vec3 = [Infinity, Infinity, Infinity], max: Vec3 = [-Infinity, -Infinity, -Infinity];
        walk(name, (x, y, z) => { if (x < min[0]) min[0] = x; if (y < min[1]) min[1] = y; if (z < min[2]) min[2] = z; if (x > max[0]) max[0] = x; if (y > max[1]) max[1] = y; if (z > max[2]) max[2] = z; });
        return min[0] <= max[0] && min.concat(max).every(Number.isFinite) ? { min, max } : undefined;
      };
      // The farthest point of the model, or of a part, in each direction.
      const outermost = (directions: readonly Vec3[], name: string | undefined): Vec3[] => {
        const found = new Float64Array(directions.length * 4).fill(-Infinity);
        walk(name, (x, y, z) => { for (let at = 0; at < directions.length; at++) { const way = directions[at]!, far = way[0] * x + way[1] * y + way[2] * z; if (far > found[at * 4]!) { found[at * 4] = far; found[at * 4 + 1] = x; found[at * 4 + 2] = y; found[at * 4 + 3] = z; } } });
        return directions.map((_, at) => [found[at * 4 + 1]!, found[at * 4 + 2]!, found[at * 4 + 3]!] as Vec3).filter((point, at, all) => all.findIndex((other) => other.every((value, axis) => value === point[axis])) === at);
      };
      const bounds = boxOf();
      if (!bounds) throw new ModelFileError("The model file has no shape to show.");
      return {
        meshes, bounds, part: boxOf, hull: outermost(AROUND, undefined),
        pins(name, above) {
          const box = boxOf(name);
          if (!box) return undefined;
          const aim = [(box.min[0] + box.max[0]) / 2, above ? box.max[1] : box.min[1], (box.min[2] + box.max[2]) / 2] as const, away = (point: Vec3) => (point[0] - aim[0]) ** 2 + (point[1] - aim[1]) ** 2 + (point[2] - aim[2]) ** 2;
          let best: Vec3 = [aim[0], aim[1], aim[2]], distance = Infinity;
          walk(name, (x, y, z) => { const own = away([x, y, z]); if (own < distance) { distance = own; best = [x, y, z]; } });
          return [best, ...outermost(SIDES, name).sort((one, two) => away(one) - away(two))];
        },
      };
    };
    return { parts, images: [...this.images.values()], comesApart: apartIndex >= 0 && apartSeconds > 0, apartSeconds, apartIndex, rigged: sources.some((source) => source.skin !== undefined), hasPart: (name) => members(name) !== undefined, pose };
  }

  private placed(source: Source, worlds: readonly Float64Array[]): { positions: Float32Array; normals: Float32Array } {
    const { positions, normals } = source, count = positions.length / 3, outPositions = new Float32Array(positions.length), outNormals = new Float32Array(positions.length);
    let bones: Float64Array[] | undefined;
    if (source.skin !== undefined) {
      const skin = this.gltf.skins[source.skin], bind = skin.inverseBindMatrices === undefined ? undefined : this.numbers(skin.inverseBindMatrices);
      bones = (skin.joints as number[]).map((joint, index) => multiply(worlds[joint]!, bind ? Float64Array.from(bind.subarray(index * 16, index * 16 + 16)) : identity()));
    }
    const fixed = worlds[source.node]!, turn = normalMatrix(fixed), turns = bones?.map(normalMatrix);
    for (let vertex = 0; vertex < count; vertex++) {
      const x = positions[vertex * 3]!, y = positions[vertex * 3 + 1]!, z = positions[vertex * 3 + 2]!, u = normals[vertex * 3]!, v = normals[vertex * 3 + 1]!, w = normals[vertex * 3 + 2]!;
      let px = 0, py = 0, pz = 0, nx = 0, ny = 0, nz = 0;
      const put = (m: Float64Array, n: number[], weight: number) => {
        px += weight * (m[0]! * x + m[4]! * y + m[8]! * z + m[12]!); py += weight * (m[1]! * x + m[5]! * y + m[9]! * z + m[13]!); pz += weight * (m[2]! * x + m[6]! * y + m[10]! * z + m[14]!);
        nx += weight * (n[0]! * u + n[3]! * v + n[6]! * w); ny += weight * (n[1]! * u + n[4]! * v + n[7]! * w); nz += weight * (n[2]! * u + n[5]! * v + n[8]! * w);
      };
      if (bones && turns) {
        let total = 0;
        for (let part = 0; part < 4; part++) total += source.weights![vertex * 4 + part]!;
        for (let part = 0; part < 4; part++) { const weight = source.weights![vertex * 4 + part]! / (total || 1), bone = source.joints![vertex * 4 + part]!; if (weight > 0) put(bones[bone]!, turns[bone]!, weight); }
      } else put(fixed, turn, 1);
      const length = Math.hypot(nx, ny, nz) || 1;
      outPositions[vertex * 3] = px; outPositions[vertex * 3 + 1] = py; outPositions[vertex * 3 + 2] = pz;
      outNormals[vertex * 3] = nx / length; outNormals[vertex * 3 + 1] = ny / length; outNormals[vertex * 3 + 2] = nz / length;
    }
    return { positions: outPositions, normals: outNormals };
  }

  private tracks(animation: Obj): Track[] {
    return (animation.channels as Obj[]).flatMap((channel) => {
      const { node, path } = channel.target ?? {}, sampler = animation.samplers[channel.sampler];
      if (node === undefined || !["translation", "rotation", "scale"].includes(path)) return [];
      return [{ node, path, times: this.numbers(sampler.input), values: this.numbers(sampler.output), size: path === "rotation" ? 4 : 3, how: sampler.interpolation ?? "LINEAR" }];
    });
  }
}

interface Track { node: number; path: "translation" | "rotation" | "scale"; times: Float32Array; values: Float32Array; size: number; how: "LINEAR" | "STEP" | "CUBICSPLINE" }

function sample({ times, values, size, how }: Track, seconds: number): number[] {
  const cubic = how === "CUBICSPLINE", at = (key: number, slot = 1) => Array.from(values.subarray((cubic ? key * 3 + slot : key) * size, (cubic ? key * 3 + slot : key) * size + size));
  const last = times.length - 1;
  if (seconds <= times[0]!) return at(0);
  if (seconds >= times[last]!) return at(last);
  let key = 0;
  while (times[key + 1]! <= seconds) key++;
  const step = times[key + 1]! - times[key]!, t = (seconds - times[key]!) / step, a = at(key), b = at(key + 1);
  let out: number[];
  if (how === "STEP") return a;
  if (cubic) {
    const leave = at(key, 2), arrive = at(key + 1, 0), t2 = t * t, t3 = t2 * t;
    out = a.map((value, part) => (2 * t3 - 3 * t2 + 1) * value + (t3 - 2 * t2 + t) * step * leave[part]! + (3 * t2 - 2 * t3) * b[part]! + (t3 - t2) * step * arrive[part]!);
  } else {
    const near = size === 4 && a.reduce((sum, value, part) => sum + value * b[part]!, 0) < 0 ? -1 : 1;
    out = a.map((value, part) => value * (1 - t) + b[part]! * near * t);
  }
  if (size !== 4) return out;
  const length = Math.hypot(...out) || 1;
  return out.map((value) => value / length);
}

function flatNormals(positions: Float32Array, indices: Uint32Array): Float32Array {
  const out = new Float32Array(positions.length);
  for (let at = 0; at < indices.length; at += 3) {
    const [a, b, c] = [indices[at]! * 3, indices[at + 1]! * 3, indices[at + 2]! * 3];
    const ux = positions[b]! - positions[a]!, uy = positions[b + 1]! - positions[a + 1]!, uz = positions[b + 2]! - positions[a + 2]!, vx = positions[c]! - positions[a]!, vy = positions[c + 1]! - positions[a + 1]!, vz = positions[c + 2]! - positions[a + 2]!;
    for (const vertex of [a, b, c]) { out[vertex] = out[vertex]! + uy * vz - uz * vy; out[vertex + 1] = out[vertex + 1]! + uz * vx - ux * vz; out[vertex + 2] = out[vertex + 2]! + ux * vy - uy * vx; }
  }
  return out;
}

/** Directions all around, for the outermost points: an even spiral, and the sides, edges and corners of a cube. */
const AROUND: readonly Vec3[] = Array.from({ length: 128 }, (_, index) => { const y = 1 - (index + 0.5) / 64, ring = Math.sqrt(1 - y * y), turn = index * Math.PI * (3 - Math.sqrt(5)); return [ring * Math.cos(turn), y, ring * Math.sin(turn)]; });
const SIDES: readonly Vec3[] = [-1, 0, 1].flatMap((x) => [-1, 0, 1].flatMap((y) => [-1, 0, 1].flatMap((z): Vec3[] => (x || y || z ? [[x, y, z]] : []))));

/** The camera of a view: where it stands (`turn` and `tilt` in degrees, `distance` from `target`) in the model's own units. */
export interface ModelCamera { turn: number; tilt: number; distance: number; target: Vec3 }
export interface ModelFrame { width: number; height: number }

const RADIANS = Math.PI / 180;
/** The camera's own axes: to its right, up, and from the target to the camera. */
export function modelAxes({ turn, tilt }: { turn: number; tilt: number }): { right: Vec3; up: Vec3; back: Vec3 } {
  const a = turn * RADIANS, b = tilt * RADIANS, right: Vec3 = [Math.cos(a), 0, -Math.sin(a)], back: Vec3 = [Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)];
  return { right, back, up: [back[1] * right[2] - back[2] * right[1], back[2] * right[0] - back[0] * right[2], back[0] * right[1] - back[1] * right[0]] };
}

/**
 * The camera of `view` for a model that is drawn in `frame`, a part of a slide `slideHeight` high: at zoom 1 the whole model fits the frame.
 * `room` is what the labels take above and below it (`modelRoom`).
 */
export function modelCamera(posed: Pick<PosedModel, "bounds" | "part" | "hull">, view: ModelViewValue, frame: ModelFrame, slideHeight: number, room = 0): ModelCamera {
  const middle = ({ min, max }: ModelBounds) => min.map((value, axis) => (value + max[axis]!) / 2) as Vec3, center = middle(posed.bounds), { right, up, back } = modelAxes(view);
  // How far a point may be from the middle of the picture, for every unit it is away from the camera: a little inside the frame.
  const slope = (Math.tan((MODEL_FOV / 2) * RADIANS) / slideHeight) * 0.93, across = slope * frame.width, upward = slope * Math.max(frame.height * 0.4, frame.height - room * 2);
  let distance = 1e-6;
  // The near side of a model is drawn larger, so its picture is not centered where the model is: each round moves the camera to the middle of the picture.
  for (let round = 0; round < 4; round++) {
    let left = Infinity, most = -Infinity, low = Infinity, high = -Infinity;
    const placed = posed.hull.map((point) => {
      const from = point.map((value, axis) => value - center[axis]!), along = (axis: Vec3) => axis[0] * from[0]! + axis[1] * from[1]! + axis[2] * from[2]!;
      return [along(right), along(up), along(back)] as const;
    });
    distance = placed.reduce((far, [x, y, near]) => Math.max(far, near + Math.max(Math.abs(x) / across, Math.abs(y) / upward)), 1e-6);
    if (round === 3) break;
    for (const [x, y, near] of placed) { const depth = Math.max(distance - near, 1e-9); left = Math.min(left, x / depth); most = Math.max(most, x / depth); low = Math.min(low, y / depth); high = Math.max(high, y / depth); }
    for (let axis = 0; axis < 3; axis++) center[axis] = center[axis]! + (right[axis]! * (left + most) / 2 + up[axis]! * (low + high) / 2) * distance;
  }
  const part = view.at === undefined ? undefined : posed.part(view.at);
  return { turn: view.turn, tilt: view.tilt, distance: distance / view.zoom, target: part ? middle(part) : center };
}

/** The room a model's labels take above and below it. */
export const modelRoom = (value: Pick<ModelValue, "labels">, scale = 1): number => (value.labels.length ? MODEL_LABEL_ROOM * scale : 0);

/** Where a point of the model is in the frame, from its top left corner, and how far from the camera. */
export function projectModel(point: Vec3, camera: ModelCamera, frame: ModelFrame, slideHeight: number): { x: number; y: number; depth: number } {
  const { right, up, back } = modelAxes(camera), from = point.map((value, axis) => value - camera.target[axis]!) as Vec3, dot = (axis: Vec3) => axis[0] * from[0] + axis[1] * from[1] + axis[2] * from[2];
  const depth = camera.distance - dot(back), focal = slideHeight / 2 / Math.tan((MODEL_FOV / 2) * RADIANS);
  return { x: frame.width / 2 + (dot(right) * focal) / depth, y: frame.height / 2 - (dot(up) * focal) / depth, depth };
}

/** The points a model's labels hold on to. A part near the top is named above it, one near the bottom below, the others by turns. */
export function modelPins(posed: PosedModel, labels: ModelValue["labels"]): ({ part: string; text: string; above: boolean; points: Vec3[] } | undefined)[] {
  const { min, max } = posed.bounds, middle = (min[1] + max[1]) / 2, half = (max[1] - min[1]) / 2;
  return labels.map(({ part, text }, index) => {
    const box = posed.part(part);
    if (!box) return undefined;
    const center = (box.min[1] + box.max[1]) / 2 - middle, above = center > half * 0.5 ? true : center < -half * 0.5 ? false : index % 2 === 0;
    return { part, text, above, points: posed.pins(part, above)! };
  });
}

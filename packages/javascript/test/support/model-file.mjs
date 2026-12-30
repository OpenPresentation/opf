// A small 3D model for the tests: a box with a lid on it and a battery inside, as a `.glb`. With `apart` an animation of that name lifts the
// lid and moves the battery out; `bones` gives each part a bone of its own, which PowerPoint needs to move it.
const FACES = [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [0, 1, 0], [1, 0, 0]]];
const pad = (length) => (4 - (length % 4)) % 4;

export const MODEL_PARTS = [
  { name: "Case", size: [2, 1, 1], at: [0, 0, 0], move: [0, 0, 0], color: [0.8, 0.1, 0.1, 1] },
  { name: "Lid", size: [2, 0.2, 1], at: [0, 0.6, 0], move: [0, 1, 0], color: [0.9, 0.9, 0.9, 1] },
  { name: "Battery", size: [0.8, 0.4, 0.4], at: [0, 0, 0], move: [0, 0, 2], color: [0.1, 0.3, 0.8, 1] },
];

export function modelFile({ apart = true, bones = true, json: change = () => {} } = {}) {
  const chunks = [], bufferViews = [], accessors = [];
  let length = 0;
  const accessor = (values, componentType, type, bounds) => {
    const bytes = new Uint8Array(values.buffer), width = { SCALAR: 1, VEC3: 3, VEC4: 4, MAT4: 16 }[type];
    bufferViews.push({ buffer: 0, byteOffset: length, byteLength: bytes.length });
    chunks.push(bytes, new Uint8Array(pad(bytes.length)));
    length += bytes.length + pad(bytes.length);
    accessors.push({ bufferView: bufferViews.length - 1, componentType, type, count: values.length / width, ...(bounds ? { min: bounds[0], max: bounds[1] } : {}) });
    return accessors.length - 1;
  };
  const nodes = [{ name: "Device", children: [] }], meshes = [], materials = [], skins = [], channels = [], samplers = [];
  const times = apart ? accessor(new Float32Array([0, 1.5]), 5126, "SCALAR", [[0], [1.5]]) : undefined;
  for (const [index, part] of MODEL_PARTS.entries()) {
    const points = [], normals = [], indices = [], half = part.size.map((side) => side / 2), base = bones ? part.at : [0, 0, 0];
    for (const [normal, u, v] of FACES) {
      const first = points.length / 3;
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { points.push(...normal.map((value, axis) => (value + u[axis] * a + v[axis] * b) * half[axis] + base[axis])); normals.push(...normal); }
      indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
    }
    const position = accessor(new Float32Array(points), 5126, "VEC3", [half.map((side, axis) => base[axis] - side), half.map((side, axis) => base[axis] + side)]);
    const attributes = { POSITION: position, NORMAL: accessor(new Float32Array(normals), 5126, "VEC3") };
    if (bones) {
      attributes.JOINTS_0 = accessor(new Uint8Array(points.length / 3 * 4), 5121, "VEC4");
      attributes.WEIGHTS_0 = accessor(new Float32Array(points.length / 3 * 4).map((_, at) => (at % 4 ? 0 : 1)), 5126, "VEC4");
    }
    materials.push({ pbrMetallicRoughness: { baseColorFactor: part.color, metallicFactor: 0, roughnessFactor: 0.6 } });
    meshes.push({ primitives: [{ attributes, indices: accessor(new Uint16Array(indices), 5123, "SCALAR"), material: index }] });
    const moved = nodes.length;
    nodes.push({ name: part.name, ...(bones ? {} : { mesh: index }), translation: bones ? [0, 0, 0] : part.at });
    nodes[0].children.push(moved);
    if (bones) {
      skins.push({ joints: [moved], inverseBindMatrices: accessor(new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]), 5126, "MAT4") });
      nodes[0].children.push(nodes.length);
      nodes.push({ mesh: index, skin: index });
    }
    if (!apart) continue;
    const start = bones ? [0, 0, 0] : part.at;
    samplers.push({ input: times, output: accessor(new Float32Array([...start, ...start.map((value, axis) => value + part.move[axis])]), 5126, "VEC3"), interpolation: "LINEAR" });
    channels.push({ sampler: index, target: { node: moved, path: "translation" } });
  }
  const gltf = { asset: { version: "2.0" }, scene: 0, scenes: [{ nodes: [0] }], nodes, meshes, materials, ...(skins.length ? { skins } : {}), ...(apart ? { animations: [{ name: "apart", samplers, channels }] } : {}), accessors, bufferViews, buffers: [{ byteLength: length }] };
  change(gltf);
  const text = new TextEncoder().encode(JSON.stringify(gltf)), space = pad(text.length), out = new Uint8Array(12 + 8 + text.length + space + 8 + length), view = new DataView(out.buffer);
  view.setUint32(0, 0x46546c67, true); view.setUint32(4, 2, true); view.setUint32(8, out.length, true);
  view.setUint32(12, text.length + space, true); view.setUint32(16, 0x4e4f534a, true); out.set(text, 20); out.fill(32, 20 + text.length, 20 + text.length + space);
  let at = 20 + text.length + space;
  view.setUint32(at, length, true); view.setUint32(at + 4, 0x004e4942, true); at += 8;
  for (const chunk of chunks) { out.set(chunk, at); at += chunk.length; }
  return out;
}

export const modelUri = (options) => `data:model/gltf-binary;base64,${Buffer.from(modelFile(options)).toString("base64")}`;

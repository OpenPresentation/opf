// Builds the PNG engine for hosts without Node's native modules (edge servers, browsers): wasm/ is a small Rust crate around the
// resvg release resvg-napi carries. The result, its hash and the notices of the crates in it are committed, so building the package
// needs no Rust. Run `node scripts/build-raster-wasm.mjs` after a change in wasm/ (it needs rustup); `--check` only compares hashes,
// and the raster-wasm test does the same.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const crate = fileURLToPath(new URL("../wasm/", import.meta.url));
const TARGET = "wasm32-unknown-unknown";
const SOURCES = ["Cargo.toml", "Cargo.lock", "rust-toolchain.toml", "src/lib.rs"];
const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");
const read = name => readFileSync(path.join(crate, name));

/** The hashes of the sources and of the built module as they are now. */
const hashes = () => ({
  sources: sha256(SOURCES.map(name => `${name}\n${read(name).toString("utf8").replace(/\r\n/g, "\n")}`).join("\n")),
  wasm: sha256(read("raster.wasm")),
});
/** Those, next to the ones the last build wrote. */
export const rasterWasmState = () => ({ now: hashes(), recorded: JSON.parse(read("raster.json")) });

function build() {
  const cargoHome = process.env.CARGO_HOME ?? path.join(homedir(), ".cargo");
  const env = {
    ...process.env,
    // No path of the build machine in the module, so the same sources and compiler give the same bytes anywhere.
    CARGO_ENCODED_RUSTFLAGS: ["-Ctarget-feature=+simd128", "-Clink-arg=-zstack-size=2097152", `--remap-path-prefix=${cargoHome}=cargo`, `--remap-path-prefix=${crate}=opf-raster`].join("\x1f"),
  };
  const cargo = args => execFileSync("cargo", args, { cwd: crate, env, stdio: ["ignore", "pipe", "inherit"], maxBuffer: 1 << 28 }).toString();
  cargo(["build", "--release", "--locked", "--target", TARGET]);
  const metadata = JSON.parse(cargo(["metadata", "--format-version", "1", "--locked", "--filter-platform", TARGET]));
  writeFileSync(path.join(crate, "raster.wasm"), readFileSync(path.join(metadata.target_directory, TARGET, "release", "opf_raster.wasm")));
  writeFileSync(path.join(crate, "THIRD_PARTY_NOTICES.txt"), notices(metadata.packages.filter(item => item.source)));
  const { sources, wasm } = hashes();
  const versionOf = name => metadata.packages.find(item => item.name === name).version;
  writeFileSync(path.join(crate, "raster.json"), `${JSON.stringify({ sources, wasm, bytes: read("raster.wasm").length, resvg: versionOf("resvg"), rustc: execFileSync("rustc", ["--version"], { cwd: crate }).toString().trim() }, null, 2)}\n`);
}

/** Every crate in the module with its license, and each license text once. */
function notices(packages) {
  const texts = new Map();
  const list = packages.sort((a, b) => (a.name < b.name ? -1 : 1)).map(item => {
    const folder = path.dirname(item.manifest_path);
    const files = readdirSync(folder).filter(name => /^(licen[cs]e|copying|notice|unlicense)/i.test(name)).sort();
    for (const file of files) {
      const text = readFileSync(path.join(folder, file), "utf8").replace(/\r\n/g, "\n").trim();
      texts.set(text, [...(texts.get(text) ?? []), item.name]);
    }
    return `${item.name} ${item.version} (${item.license})${item.repository ? ` ${item.repository}` : ""}`;
  });
  return `raster.wasm is built from wasm/src/lib.rs (MIT) and these Rust crates:\n\n${list.join("\n")}\n${[...texts].map(([text, names]) => `\n${"-".repeat(78)}\n${[...new Set(names)].join(", ")}\n\n${text}\n`).join("")}`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (!process.argv.includes("--check")) build();
  const { now, recorded } = rasterWasmState();
  if (now.sources !== recorded.sources || now.wasm !== recorded.wasm) throw new Error("wasm/raster.wasm does not belong to the sources in wasm/: run node scripts/build-raster-wasm.mjs.");
  console.log(`raster.wasm: resvg ${recorded.resvg}, ${recorded.bytes} bytes, ${recorded.wasm}`);
}

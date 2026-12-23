#!/usr/bin/env node
// The `opf` executable. It turns on Node's compile cache and then loads the command (main.ts): each run is a new process, and parsing
// and compiling the engine takes longer than most commands. Node keeps the compiled code in its own cache folder in the system's
// temporary folder, honors NODE_COMPILE_CACHE and NODE_DISABLE_COMPILE_CACHE, and runs without it where the folder cannot be written.
import * as module from "node:module";

module.enableCompileCache?.();
await import("./main.js");

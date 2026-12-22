import assert from "node:assert/strict";
import {readdir,readFile} from "node:fs/promises";
import {test} from "node:test";
import {DECK_APP_HTML} from "../dist/index.js";

// build-app.mjs leaves the renderer's font subsetter out of the view, because it works only with a WASM module that the view
// never loads. If the view's code starts to pass one, the subsetter must go back into the bundle.
test("the view never asks for the font subsetter its build leaves out",async()=>{
  const app=new URL("../app/",import.meta.url);
  const sources=(await readdir(app,{recursive:true})).filter((name)=>/\.(?:ts|js|mjs)$/.test(name));
  assert.ok(sources.includes("main.ts"));
  for(const name of sources)assert.ok(!(await readFile(new URL(name.replaceAll("\\","/"),app),"utf8")).includes("subsetWasm"),`app/${name} passes subsetWasm`);
  assert.ok(DECK_APP_HTML.includes("The deck view has no font subsetter."));
  assert.ok(!DECK_APP_HTML.includes("hb_subset_or_fail"));
});

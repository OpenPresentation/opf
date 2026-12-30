import assert from "node:assert/strict";
import {test} from "node:test";
import {Client} from "@modelcontextprotocol/sdk/client/index.js";
import {StdioClientTransport} from "@modelcontextprotocol/sdk/client/stdio.js";
import {ReadBuffer,STDIO_DEFAULT_MAX_BUFFER_SIZE,serializeMessage} from "@modelcontextprotocol/sdk/shared/stdio.js";
import {appResourceFrame,appResourceMessage,assertAppResourceFrame,deckAppUri} from "../scripts/app-resource-frame.mjs";
import {DECK_APP_HTML,DECK_APP_URI} from "../dist/index.js";
import {BIN} from "./helpers/mcp-client.mjs";

test("the exact escaped viewer frame fits the unchanged default SDK transport",()=>{
  const frame=appResourceFrame(DECK_APP_HTML);
  assert.equal(frame.toString(),serializeMessage(appResourceMessage(DECK_APP_HTML)));
  assert.equal(assertAppResourceFrame(DECK_APP_HTML).limit,STDIO_DEFAULT_MAX_BUFFER_SIZE);
  const reader=new ReadBuffer();reader.append(frame.subarray(0,65536));reader.append(frame.subarray(65536));
  assert.deepEqual(reader.readMessage(),appResourceMessage(DECK_APP_HTML));
});

// RR-111 headroom floor (vetoable). The build fails only at the 10 MiB limit itself, which twice in a week stopped the viewer build
// with no warning. This floor fails earlier: the viewer's frame must leave at least FRAME_HEADROOM_FLOOR bytes under the limit.
// Measured after RR-111 (v0.34): 9,390,901 frame bytes, 1,094,859 bytes of headroom; the floor is that rounded down to 1,000,000,
// about 95 KB of room for normal growth. When a change reaches the floor, make the viewer smaller (the options and what each saves
// are in docs/programs/release-readiness/mcp-viewer-size.md); lower the floor only as a reviewed, recorded decision, never to pass.
// opf#1516, 2026-11-26: build-time changes proven identical (the compact form of core's generated tables and of the gallery data and
// font manifest in the viewer, three more derived validator errors) took main at a0421001c from 9,501,842 frame bytes (983,918 of
// headroom) to 9,216,573 (1,269,187). The floor is 1,000,000 again, after 800,000 while the 0.37.0 format changes landed.
// 0.38.0 format changes, 2026-12-05 (vetoable, recorded in docs/programs/format-requests/decisions.md): main at 1559d1777
// measures 9,426,538 frame bytes (1,059,222 of headroom), and the open format requests FR-12 to FR-21 each add schema,
// validator and composition code (FR-13 alone about 60 KB). As while the 0.37.0 format changes landed, the floor is 800,000
// until they are on main; before the 0.38.0 release the viewer is made smaller (the options above) and the floor goes back to
// 1,000,000 (opf#1633).
// opf#1633, 2026-12-16: the viewer packs its data tables (core's generated tables, the gallery data and the font manifest: JSON
// compressed with raw DEFLATE, unpacked when the module loads; scripts/app-packed.mjs), proven identical. Main at 61666026e goes
// from 9,453,136 frame bytes (1,032,624 of headroom) to 8,805,471 (1,680,289), and the worst case with every open 0.38.0 format
// change is measured in docs/programs/release-readiness/mcp-viewer-size.md. The floor is 1,000,000 again.
// 0.40.0 format changes, 2026-12-29: with text runs in quote credits, metric labels and timelines the frame is 9,486,851 bytes
// (998,909 of headroom), and more 0.40.0 features follow. As for 0.37.0 and 0.38.0 the floor is 800,000 until they are on main;
// before the 0.40.0 release the viewer is made smaller and the floor goes back to 1,000,000.
// 2026-12-29: with every chart, metric, quote and table option of 0.40.0 the frame was 9,774,562 bytes (711,198 of headroom). Keeping one of
// each repeated function of the precompiled validators (packages/javascript/scripts/merge-equal.mjs) takes it to 9,107,735 (1,378,025), so
// the floor is 1,000,000 again.
// 2026-12-29: with reveals, locks and equations it is 9,481,296 (1,004,464): the letters of equations come from the server when a deck has one
// (app/math.ts), and the list of font files with their licenses is packed.
// 2026-12-29: with review comments in the editor, eight list diagrams and overlay shape options it is 9,454,286 (1,031,474): the state tables of
// fontkit's shapers and the outlines of the maps are packed too.
// 2026-12-29: with timeline options, new theme looks and the version a file can name it is 9,450,523 (1,035,237): the names of months and
// days are packed, and so are the texts of the validation rules (packCoreTexts, scripts/app-packed.mjs).
// 2026-12-30: with formulas, the 0.40.1 fixes and the chart import it was 9,486,166 (999,594): the messages of the checks are packed like the
// texts of the rules, 9,466,420 (1,019,340).
// 2026-12-30: with trendlines, axes in powers of ten and the other chart options of 0.41.0 it was 9,496,515 (989,245): the messages of the
// precompiled validators are packed too (packValidatorTexts), 9,449,076 (1,036,684).
// 2026-12-30: with the format's 3D models it is 9,433,714 (1,052,046): the packed tables and the startup font are written with 91 characters instead
// of base64's 64, and the drawer of a model's still picture, which the viewer does not use, is left out.
const FRAME_HEADROOM_FLOOR=1_000_000;
test("the viewer frame keeps its headroom floor under the stdio limit",()=>{
  const {bytes,headroom}=assertAppResourceFrame(DECK_APP_HTML);
  assert.ok(headroom>=FRAME_HEADROOM_FLOOR,`the viewer frame is ${bytes} bytes, ${headroom} bytes under the limit; the floor is ${FRAME_HEADROOM_FLOOR}`);
});

test("exact-limit frames pass and one additional byte fails both build guard and SDK",()=>{
  const overhead=appResourceFrame("").length;
  const html="x".repeat(STDIO_DEFAULT_MAX_BUFFER_SIZE-overhead),frame=appResourceFrame(html);
  assert.equal(frame.length,STDIO_DEFAULT_MAX_BUFFER_SIZE);
  assert.equal(assertAppResourceFrame(html).headroom,0);
  const accepted=new ReadBuffer();accepted.append(frame);assert.equal(accepted.readMessage().result.contents[0].text.length,html.length);
  assert.throws(()=>assertAppResourceFrame(html+"x"),/exceeding the default SDK stdio limit/);
  assert.throws(()=>new ReadBuffer().append(appResourceFrame(html+"x")),/ReadBuffer exceeded maximum size/);
  const escaping="\"".repeat(Math.floor(STDIO_DEFAULT_MAX_BUFFER_SIZE/2));
  assert.ok(Buffer.byteLength(escaping)<STDIO_DEFAULT_MAX_BUFFER_SIZE);
  assert.throws(()=>assertAppResourceFrame(escaping),/exceeding the default SDK stdio limit/,"raw HTML below the cap is insufficient when its JSON escapes cross it");
});

test("a default real stdio client reads the entire viewer then remains connected",async()=>{
  const transport=new StdioClientTransport({command:process.execPath,args:[BIN],stderr:"pipe"});
  let stderr="";transport.stderr.on("data",chunk=>{if(stderr.length<65536)stderr+=chunk.toString().slice(0,65536-stderr.length);});
  const errors=[],client=new Client({name:"frame-contract",version:"1"});client.onerror=error=>errors.push(String(error));
  try{
    await client.connect(transport);
    assert.equal(DECK_APP_URI,deckAppUri(DECK_APP_HTML),"the server's URI is the hash of the HTML it serves");
    const result=await client.readResource({uri:DECK_APP_URI});
    assert.deepEqual(result,appResourceMessage(DECK_APP_HTML).result,"the build budget sizes the real production resource shape and metadata");
    assert.equal(result.contents[0].text,DECK_APP_HTML);
    const schema=await client.callTool({name:"get_schema",arguments:{name:"Chart"}});
    assert.equal(schema.structuredContent.pointer,"/$defs/Chart");
    assert.deepEqual(errors,[],stderr);
  }finally{await client.close();}
});

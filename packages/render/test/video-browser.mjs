// opf#1865: a deck recorded as an MP4: its length, the picture at chosen times, a clip's sound at its place, speed and pitch, and what a
// recording refuses. The clip is made here (one second red, one second blue, a 440 Hz tone); the result is read back by the browser's own player.
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {writeFile} from 'node:fs/promises';
import {build} from 'esbuild';
import {chromium} from 'playwright';
import {loadFonts} from '../dist/fonts-node.js';
import {toVideo} from '../dist/video-node.js';
import {clipTime, ease, readCues} from '../dist/video-recorder.js';
import {changeSpeed, mix} from '../dist/video-sound.js';

// ---- what needs no browser
assert.equal(ease(0) < 1e-6 && ease(1) > 1 - 1e-6 && Math.abs(ease(0.5) - 0.5) < 1e-6, true);
assert.deepEqual(readCues('\uFEFFWEBVTT\r\n\r\n1\r\n00:01.500 --> 01:00:02.000 line:0\r\n<v Ann>Hi &amp; <b>welcome</b>\r\nall\r\n\r\nNOTE no\r\n'), [{from: 1.5, to: 3602, lines: ['Hi & welcome', 'all']}]);
assert.equal(clipTime({trim: {from: 1, to: 3}, speed: 2}, 10, 0.5), 2);
assert.equal(clipTime({trim: {from: 1, to: 3}, speed: 2}, 10, 9), 3, 'a clip stays on its last picture');
assert.equal(clipTime({trim: {from: 1, to: 3}, loop: true}, 10, 2.5), 1.5);
const tone = (hertz, seconds) => Float32Array.from({length: seconds * 48000}, (_, at) => 0.5 * Math.sin((2 * Math.PI * hertz * at) / 48000));
const pitch = (samples, from = 0.2, to = 0.8) => { const part = samples.subarray(from * 48000, to * 48000); let up = 0; for (let at = 1; at < part.length; at++) if (part[at - 1] < 0 && part[at] >= 0) up++; return up / (to - from); };
for (const speed of [0.5, 1.5, 2]) {
  const [changed] = changeSpeed([tone(440, 2)], speed);
  assert.equal(changed.length, 96000 / speed, `speed ${speed}`);
  assert.ok(Math.abs(pitch(changed) - 440) < 12, `speed ${speed} keeps the pitch: ${pitch(changed)}`);
}
const mixed = mix([{channels: [new Float32Array(1000).fill(0.4)], start: 500, end: 9000, loop: false}], 0, 4000);
assert.deepEqual([mixed[499], Math.round(mixed[1000] * 10), mixed[1600], Math.round(mixed[5000] * 10)], [0, 4, 0, 4], 'a mono clip plays on both sides, only while it lasts');

// ---- a recording
const executable = process.env.OPF_TEST_BROWSER ?? chromium.executablePath();
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const bundle = await build({stdin: {contents: "import {writeMp4} from '../dist/mp4-writer.js'; window.writeMp4 = writeMp4;", resolveDir: path.join(root, 'test'), loader: 'js'}, bundle: true, write: false, format: 'iife'});
const served = new Map();
const server = http.createServer((request, response) => { // WebCodecs needs a secure page, which localhost is.
  const body = served.get(request.url) ?? '<!doctype html><title>Video</title>';
  response.writeHead(200, {'content-type': request.url === '/' ? 'text/html' : 'video/mp4', 'content-length': body.length}); response.end(body);
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const browser = await chromium.launch({executablePath: executable});
try {
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.addScriptTag({content: bundle.outputFiles[0].text});
  const clip = Buffer.from(await page.evaluate(async () => {
    const tracks = [{kind: 'video', scale: 90000, samples: [], width: 320, height: 180}, {kind: 'audio', scale: 48000, samples: [], channels: 2, sampleRate: 48000}];
    const output = track => (chunk, extra) => { const data = new Uint8Array(chunk.byteLength); chunk.copyTo(data); if (extra?.decoderConfig?.description) track.description = new Uint8Array(extra.decoderConfig.description); track.samples.push({data, time: Math.round(chunk.timestamp * track.scale / 1e6), duration: Math.round(chunk.duration * track.scale / 1e6), key: chunk.type === 'key'}); };
    const picture = new VideoEncoder({output: output(tracks[0]), error: console.error}), sound = new AudioEncoder({output: output(tracks[1]), error: console.error});
    picture.configure({codec: 'avc1.42e01e', width: 320, height: 180, framerate: 30, avc: {format: 'avc'}});
    let codec = 'mp4a.40.2';
    if (!(await AudioEncoder.isConfigSupported({codec, sampleRate: 48000, numberOfChannels: 2})).supported) tracks[1].codec = codec = 'opus';
    sound.configure({codec, sampleRate: 48000, numberOfChannels: 2});
    const canvas = new OffscreenCanvas(320, 180), context = canvas.getContext('2d');
    for (let frame = 0; frame < 60; frame++) { context.fillStyle = frame < 30 ? '#f00' : '#00f'; context.fillRect(0, 0, 320, 180); const still = new VideoFrame(canvas, {timestamp: Math.round(frame * 1e6 / 30), duration: 33333}); picture.encode(still, {keyFrame: frame % 30 === 0}); still.close(); }
    const samples = new Float32Array(192000); for (let at = 0; at < 96000; at++) samples[at] = samples[at + 96000] = 0.5 * Math.sin(2 * Math.PI * 440 * at / 48000);
    sound.encode(new AudioData({format: 'f32-planar', sampleRate: 48000, numberOfFrames: 96000, numberOfChannels: 2, timestamp: 0, data: samples}));
    await picture.flush(); await sound.flush();
    return [...new Uint8Array(await new Blob(window.writeMp4(tracks)).arrayBuffer())];
  }));
  const fonts = await loadFonts({pack: 'office', substitutionPolicy: 'visual'});
  const still = `data:image/svg+xml;base64,${Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720"><rect width="1280" height="720" fill="#0f0"/></svg>').toString('base64')}`;
  const deck = {
    name: 'Recorded', language: 'en-US', design: {transition: 'none'},
    slides: [
      {title: 'Sound', video: {src: 'clip.mp4', preview: still, trim: {to: 2}}, design: {advance: {on: 'time', after: 'video', hold: 1}}},
      {title: 'Hidden', hidden: true},
      {title: 'Still', image: {src: still, alt: 'Green'}, design: {transition: {type: 'push', duration: 0.5}, advance: {on: 'time', after: 1.5}}},
      {title: 'Fast', video: {src: 'clip.mp4', speed: 2, loop: true, trim: {to: 2}}},
      {title: 'Gone', video: {src: 'none.mp4', preview: still}},
    ],
  };
  const heard = [], progress = [], options = {fonts, browser: executable, height: 360, mediaResolver: source => (source === 'clip.mp4' ? clip : null), onDiagnostic: item => heard.push(item.code), onProgress: done => progress.push(done)};
  const {bytes, ...facts} = await toVideo(deck, {...options, clickSeconds: 2});
  if (process.argv[2]) await writeFile(path.join(process.argv[2], 'video-browser.mp4'), bytes);
  // 2 + 1 (held) | 0.5 push + 1.5 | 2 | 2
  assert.deepEqual(facts, {duration: 9, width: 640, height: 360, frames: 270, sound: true});
  assert.deepEqual(heard, ['clip-not-embedded']);
  assert.ok(progress.at(-1) === 1 && progress.every((done, at) => at === 0 || done >= progress[at - 1]));
  assert.ok(Buffer.from(bytes).indexOf('moov') < Buffer.from(bytes).indexOf('mdat'), 'the index comes first');

  served.set('/recorded.mp4', Buffer.from(bytes));
  const read = await page.evaluate(async times => {
    const video = document.createElement('video'); video.muted = true; video.src = URL.createObjectURL(await (await fetch('/recorded.mp4')).blob());
    await new Promise((resolve, reject) => { video.onloadeddata = resolve; video.onerror = () => reject(video.error); });
    const canvas = new OffscreenCanvas(64, 36), context = canvas.getContext('2d', {willReadFrequently: true}), colors = {};
    for (const time of times) { await new Promise(resolve => { video.onseeked = resolve; video.currentTime = time; }); context.drawImage(video, 0, 0, 64, 36); const [r, g, b] = context.getImageData(32, 20, 1, 1).data; colors[time] = r > 150 && g < 100 ? 'red' : b > 150 && r < 100 && g < 100 ? 'blue' : g > 150 && r < 100 ? 'green' : [r, g, b].join(); }
    const audio = await new OfflineAudioContext(2, 1, 48000).decodeAudioData(await (await fetch('/recorded.mp4')).arrayBuffer()), samples = audio.getChannelData(1);
    const at = (from, to) => { let up = 0, loud = 0; for (let index = Math.round(from * 48000); index < to * 48000; index++) { loud = Math.max(loud, Math.abs(samples[index])); if (samples[index - 1] < 0 && samples[index] >= 0) up++; } return {loud, hertz: up / (to - from)}; };
    return {duration: video.duration, seconds: audio.duration, colors, first: at(0.3, 1.8), held: at(2.3, 2.9), quiet: at(3.7, 4.9), fast: at(5.3, 6.8), gone: at(7.3, 8.7)};
  }, [0.5, 1.5, 2.8, 4, 5.25, 5.75, 6.25, 6.75, 8]);
  assert.ok(Math.abs(read.duration - 9) < 0.06 && Math.abs(read.seconds - 9) < 0.1, `${read.duration} ${read.seconds}`);
  assert.deepEqual(read.colors, {0.5: 'red', 1.5: 'blue', 2.8: 'blue', 4: 'green', 5.25: 'red', 5.75: 'blue', 6.25: 'red', 6.75: 'blue', 8: 'green'});
  for (const part of ['first', 'fast']) assert.ok(read[part].loud > 0.3 && Math.abs(read[part].hertz - 440) < 12, `${part}: ${JSON.stringify(read[part])}`);
  for (const part of ['held', 'quiet', 'gone']) assert.ok(read[part].loud < 0.02, `${part}: ${JSON.stringify(read[part])}`);

  // ---- refusals
  await assert.rejects(toVideo(deck, options), error => error.code === 'slide-length' && /Slide 4 has no length/.test(error.message));
  await assert.rejects(toVideo({name: 'None', slides: [{title: 'A', hidden: true}]}, options), /every slide is hidden/);
  await assert.rejects(toVideo(deck, {...options, browser: '/nowhere/chrome'}), error => error.code === 'video-browser-missing');
  const stop = new AbortController(), begun = toVideo(deck, {...options, clickSeconds: 60, signal: stop.signal, onProgress: () => stop.abort(new Error('stopped'))});
  await assert.rejects(begun, /stopped/);
} finally {
  await browser.close();
  server.close();
}
console.log('video-browser: slides, clips, transitions and sound are recorded at their times.');

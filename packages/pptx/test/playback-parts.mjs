import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {strFromU8, strToU8} from 'fflate';
import {XMLParser, XMLValidator} from 'fast-xml-parser';
import {mp4Seconds, timingXml, transitionXml, writePlayback} from '../src/playback-parts.js';

const bytes = new Uint8Array(readFileSync(new URL('../../../scripts/native-acceptance/qualification/decks/assets/arrival.mp4', import.meta.url)));
assert.ok(Math.abs(mp4Seconds(bytes) - 2) < 0.1, `the clip lasts two seconds: ${mp4Seconds(bytes)}`);
assert.equal(mp4Seconds(new Uint8Array(64)), undefined);
assert.equal(mp4Seconds(bytes.subarray(0, 40)), undefined, 'a cut file has no length');

assert.equal(transitionXml({advance: {on: 'click'}, transition: {type: 'none', duration: 0.5}}), '');
assert.equal(transitionXml({advance: {on: 'time', milliseconds: 4000}}), '<p:transition advClick="0" advTm="4000"/>');
assert.match(transitionXml({advance: {on: 'click-or-time', milliseconds: 1500}, transition: {type: 'push', duration: 0.7}, rtl: true}), /spd="med" p14:dur="700" advTm="1500"><p:push dir="r"\/>/);

const slide = '<?xml version="1.0"?><p:sld xmlns:a="a" xmlns:r="r" xmlns:p="p"><p:cSld><p:spTree><p:pic><p:nvPicPr><p:cNvPr id="7" name="OPF media slides.0.video frame" descr="A &amp; B"><a:hlinkClick r:id="rId4"/></p:cNvPr><p:cNvPicPr/><p:nvPr><p:custDataLst><p:tags r:id="rId9"/></p:custDataLst></p:nvPr></p:nvPicPr></p:pic><p:pic><p:nvPicPr><p:cNvPr id="8" name="Other"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr></p:pic></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>';
const entries = {'[Content_Types].xml': strToU8('<Types><Default Extension="xml" ContentType="application/xml"/></Types>'), 'ppt/slides/slide1.xml': strToU8(slide), 'ppt/slides/_rels/slide1.xml.rels': strToU8('<Relationships></Relationships>')};
assert.equal(writePlayback(entries, {clips: new Map([['OPF media slides.0.video frame', {bytes, seconds: 2, play: 'auto', loop: true, muted: true, trim: {from: 0.5, to: 1.5}}]]), slides: [{advance: {on: 'time', milliseconds: 3000}, transition: {type: 'fade', duration: 0.5}}]}), 1);
const xml = strFromU8(entries['ppt/slides/slide1.xml']);
assert.equal(XMLValidator.validate(xml), true);
const parsed = new XMLParser({ignoreAttributes: false, attributeNamePrefix: ''}).parse(xml)['p:sld'];
assert.deepEqual(Object.keys(parsed).filter(key => key.includes(':') && !key.startsWith('xmlns')), ['p:cSld', 'p:clrMapOvr', 'mc:AlternateContent', 'p:timing'], 'the parts are in schema order');
const [clip, other] = parsed['p:cSld']['p:spTree']['p:pic'];
assert.deepEqual(Object.keys(clip['p:nvPicPr']['p:nvPr']), ['a:videoFile', 'p:custDataLst', 'p:extLst']);
assert.deepEqual(clip['p:nvPicPr']['p:nvPr']['p:extLst']['p:ext']['p14:media']['p14:trim'], {st: '500', end: '500'});
assert.equal(clip['p:nvPicPr']['p:cNvPr']['a:hlinkClick'].action, 'ppaction://media');
assert.equal(other['p:nvPicPr']['p:nvPr'], '', 'another picture is not touched');
assert.match(xml, /spid="7"/); assert.match(xml, /mute="1"/); assert.match(xml, /repeatCount="indefinite"/); assert.match(xml, /dur="1000" fill="hold"/);
const ids = [...xml.matchAll(/<p:cTn id="(\d+)"/g)].map(match => match[1]);
assert.equal(new Set(ids).size, ids.length, 'every time node has its own id');
assert.match(strFromU8(entries['[Content_Types].xml']), /mp4/); assert.equal(entries['ppt/media/opfClip1.mp4'], bytes);
assert.doesNotMatch(timingXml([{shape: '3', seconds: 1, play: 'click'}]), /mainSeq/, 'a clip that waits for a click is not started');
const plain = {'ppt/slides/slide1.xml': strToU8(slide)}, before = plain['ppt/slides/slide1.xml'];
writePlayback(plain, {slides: [{advance: {on: 'click'}, transition: {type: 'none', duration: 0.5}}]});
assert.equal(plain['ppt/slides/slide1.xml'], before, 'a slide without playback stays byte for byte');
console.log('playback-parts: clips, timers and transitions are written.');

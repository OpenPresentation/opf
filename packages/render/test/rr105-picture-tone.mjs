// RR-105 (coverage findings 17 and 18): a picture background that names no tone takes the one its recolor and overlay imply, so the
// preview draws light text over a darkened picture, as the PPTX export does (its color map is dk1 on bg1); an explicit tone wins.
import assert from 'node:assert/strict';
import { toSvg } from '../dist/index.js';
import { ENGINE_DEFAULT_COLOR_SCHEME } from '@openpresentation/opf/composition';

const PIXEL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const deck = ({ appearance, ...picture }) => ({ $schema: 'https://openpresentation.org/schema/opf/v1', language: 'en-US', design: { background: 'light1' }, slides: [{ title: 'Harbor title', design: { background: { image: { src: PIXEL, alt: 'Harbor', ...picture }, ...(appearance ? { appearance } : {}) } } }] });
// The deck names no color scheme: light text is the engine default light1, dark text its dark1 (DD-07b: studio's).
const { light1: LIGHT, dark1: DARK } = ENGINE_DEFAULT_COLOR_SCHEME;
const titleFill = (document) => toSvg(document, 1).match(/<text fill="([^"]+)"[^>]*>Harbor/)?.[1];

const duotone = { recolor: { dark: 'dark2', light: 'accent1' }, overlay: { color: 'dark1', opacity: 0.6, edge: 'bottom', size: 0.5 } };
assert.equal(titleFill(deck(duotone)), LIGHT, 'a dark duotone draws light text');
assert.equal(titleFill(deck({ ...duotone, appearance: 'light' })), DARK, 'an explicit tone wins');
assert.equal(titleFill(deck({ overlay: { color: 'dark1', opacity: 0.4 } })), LIGHT, 'a dark full-frame overlay draws light text');
assert.equal(titleFill(deck({ overlay: 'none' })), DARK, 'a photograph with nothing over it keeps dark text');
console.log('rr105-picture-tone: ok');

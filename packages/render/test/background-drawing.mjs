// A background drawing (an asset's `drawing`) is drawn in the colors of its slide, over the slide's own background.
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { toPng, toSvg } from '../dist/index.js';

const svg = inside => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900">${inside}</svg>`;
const deck = {
  design: { colorScheme: { dark1: '#101820', light1: '#F4F1EA', dark2: '#2B3A4A', light2: '#E4DED2', accent1: '#1F5AA6', accent2: '#C2410C', accent3: '#15803D', accent4: '#7C3AED', accent5: '#C0C8D0', accent6: '#A16207' }, background: 'asset:corner' },
  slides: [{ title: 'Light' }, { title: 'Dark', design: { variant: 'dark2' } }, { title: 'Refused', design: { background: 'asset:refused' } }],
  assets: {
    corner: { src: 'https://cdn.example/corner.svg', drawing: { light: svg('<rect x="1200" y="600" width="400" height="300" fill="var(--accent1)"/>'), dark: svg('<rect x="1200" y="600" width="400" height="300" fill="var(--accent2)"/>') } },
    refused: { src: `data:image/svg+xml,${encodeURIComponent(svg('<rect width="1600" height="900" fill="#336699"/>'))}`, drawing: { light: svg('<rect width="1600" height="900" fill="#336699"/>') } }
  }
};
const pixel = async (number, x, y) => {
  const { data, info } = await sharp(await toPng(deck, number, { scale: 0.25 })).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const at = (Math.floor(y * info.height) * info.width + Math.floor(x * info.width)) * 3;
  return `#${[...data.subarray(at, at + 3)].map(value => value.toString(16).padStart(2, '0')).join('')}`.toUpperCase();
};
assert.deepEqual([await pixel(1, 0.95, 0.95), await pixel(1, 0.6, 0.95)], ['#1F5AA6', '#F4F1EA']);
assert.deepEqual([await pixel(2, 0.95, 0.95), await pixel(2, 0.6, 0.95)], ['#C2410C', '#2B3A4A']);
assert.equal(await pixel(3, 0.95, 0.95), '#336699', 'a drawing that is refused leaves the picture');
// An image block draws it too, whatever its file is, with the asset's alt text.
deck.slides.push({ blocks: [{ image: { src: 'asset:corner', alt: 'A corner', fit: 'contain' } }], design: { background: 'light1' } });
const block = toSvg(deck, 4, { strictAssets: true });
assert.match(block, /aria-label="A corner"|<title>A corner</);
assert.doesNotMatch(block, /cdn\.example/);
assert.equal(await pixel(4, 0.85, 0.85), '#1F5AA6');
assert.doesNotMatch(toSvg(deck, 1), /cdn\.example/, 'the picture the drawing replaces is not asked for');
console.log('background drawing: slide colors, light and dark, and the picture when it is refused');

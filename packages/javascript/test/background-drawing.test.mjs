// A background drawing: an asset's `drawing`, SVG whose colors are names of the color scheme, in the version and the colors of each slide.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expandPictures, resolveSlideContext, validate } from '../dist/index.js';
import { composeSlide, drawingLuminance, drawingProblem, drawingSvg, parseDrawing } from '../dist/composition.js';

const svg = (inside, attributes = 'viewBox="0 0 1600 900"') => `<svg xmlns="http://www.w3.org/2000/svg" ${attributes}>${inside}</svg>`;
const light = svg('<path d="M800 900C1100 800 1400 500 1600 0V900Z" fill="var(--accent1)" fill-opacity="0.4"/>');
const dark = svg('<g fill="none" stroke="var(--text)" stroke-linecap="round"><path d="M800 890h.1M820 880h.1" stroke-width="4" opacity="0.5"/></g>');
const src = 'https://cdn.example/hills.svg';
const colorScheme = { dark1: '#101820', light1: '#F4F1EA', dark2: '#2B3A4A', light2: '#E4DED2', accent1: '#1F5AA6', accent2: '#C2410C', accent3: '#15803D', accent4: '#7C3AED', accent5: '#C0C8D0', accent6: '#A16207' };
const deckWith = (design = {}, asset = { src, drawing: { light, dark } }) => ({ design: { colorScheme }, slides: [{ title: 'Where we stand', bullets: ['One', 'Two'], design: { background: 'asset:hills', ...design } }], assets: { hills: asset } });
const imageOf = (deck) => composeSlide(deck.slides[0], resolveSlideContext(deck, 0, {}).options).backgroundImage;

test('each slide gets the version and the colors of its own background', () => {
	const versions = Object.fromEntries(['light1', 'light2', 'dark2', 'dark1'].map((variant) => [variant, imageOf(deckWith({ variant })).drawing]));
	assert.deepEqual(Object.values(versions).map(({ version }) => version), ['light', 'light', 'dark', 'dark']);
	assert.deepEqual(versions.light1.colors, { accent1: '#1F5AA6' });
	assert.deepEqual(versions.dark1.colors, { text: '#F4F1EA' });
	assert.match(drawingSvg(versions.light1), /<path d="[^"]+" fill="#1F5AA6" fill-opacity="0.4"\/>/);
	const only = imageOf(deckWith({ variant: 'dark1' }, { src, drawing: { light } })).drawing;
	assert.equal(only.version, 'light', 'without a dark version the light one is drawn');
	const scheme = imageOf(deckWith({ colorScheme: { ...colorScheme, accent1: '#AA0044' } })).drawing;
	assert.equal(scheme.colors.accent1, '#AA0044');
});

test('a drawing that cannot follow the colors is refused with its reason, and the picture is drawn', () => {
	const refused = {
		'#0B7285': svg('<path d="M0 0H9V9Z" fill="#0B7285"/>'), 'red': svg('<path d="M0 0H9V9Z" fill="red"/>'), 'accent7': svg('<path d="M0 0H9V9Z" fill="var(--accent7)"/>'),
		script: svg('<script>1</script>'), text: svg('<text>Hi</text>'), image: svg('<image href="https://cdn.example/a.png"/>'), onload: svg('<path onload="x()" d="M0 0H9V9Z" fill="var(--text)"/>'),
		transform: svg('<g transform="scale(2)"><path d="M0 0H9V9Z" fill="var(--text)"/></g>'), style: svg('<path style="fill:red" d="M0 0H9V9Z"/>'), viewBox: svg('<path d="M0 0H9V9Z" fill="var(--text)"/>', 'viewBox="10 0 9 9"'),
		closed: '<svg viewBox="0 0 9 9"><path d="M0 0H9V9Z" fill="var(--text)"/>', nothing: svg(''), missing: svg('<path d="M0 0H9V9Z" fill="url(#none)"/>'), entity: `<!DOCTYPE svg [<!ENTITY a "b">]>${light}`,
	};
	for (const [name, text] of Object.entries(refused)) {
		assert.equal(parseDrawing(text), undefined, name);
		assert.equal(typeof drawingProblem(text), 'string', name);
	}
	assert.equal(drawingProblem(light), undefined);
	assert.deepEqual(parseDrawing(light.replace('</svg>', '<path d="" fill="var(--accent1)"/><path d="M0 0H9"></path></svg>')), parseDrawing(light), 'a path with nothing to draw is left out');
	const deck = deckWith({}, { src, drawing: { light: refused['#0B7285'] } });
	assert.deepEqual([imageOf(deck).drawing, imageOf(deck).src], [undefined, 'asset:hills']);
	const found = validate(deck).findings.filter(({ ruleId }) => ruleId === 'opf/asset-drawing');
	assert.deepEqual(found.map(({ path, severity }) => [path, severity]), [['/assets/hills/drawing/light', 'warning']]);
	assert.match(found[0].message, /#0B7285/);
	assert.deepEqual(validate(deckWith()).findings.filter(({ ruleId, severity }) => severity === 'error' || ruleId === 'opf/asset-drawing'), []);
});

test('a drawing is measured from its own marks', () => {
	const drawing = imageOf(deckWith()).drawing, grid = drawingLuminance(drawing, '#F4F1EA');
	const at = (x, y) => grid.values[Math.floor(y * grid.rows) * grid.columns + Math.floor(x * grid.columns)];
	assert.ok(at(0.1, 0.1) > 0.85, 'the ground where nothing is drawn');
	assert.ok(at(0.97, 0.9) < 0.6, 'the accent over the ground');
	const gradient = svg('<defs><linearGradient id="a" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="var(--dark1)"/><stop offset="1" stop-color="var(--dark1)" stop-opacity="0"/></linearGradient></defs><rect width="1600" height="900" fill="url(#a)"/>');
	const across = drawingLuminance(imageOf(deckWith({}, { src, drawing: { light: gradient } })).drawing, '#F4F1EA'), row = [...across.values].slice(0, across.columns);
	assert.ok(row[0] < 0.05 && row.at(-1) > 0.7 && row.every((value, index) => index === 0 || value >= row[index - 1]), 'a gradient runs from its first stop to its last');
	// Clear of the text there is no scrim and nothing to report; under it there is one.
	const clear = deckWith(), corner = svg('<rect x="1500" y="800" width="100" height="100" fill="var(--dark1)"/>'), under = svg('<rect width="1600" height="900" fill="var(--dark1)" fill-opacity="0.7"/>');
	clear.assets.hills = { src, drawing: { light: corner } };
	assert.equal(imageOf(clear).scrims, undefined);
	assert.deepEqual(validate(clear).findings.filter(({ ruleId }) => /contrast|text-on-image/.test(ruleId)), []);
	assert.ok(imageOf(deckWith({}, { src, drawing: { light: under } })).scrims?.length);
});

test("a library's drawing follows the deck, whatever tone its picture has", async () => {
	const catalogs = [{ pictureLibraries: { hills: { name: 'Hills', license: 'CC0-1.0', pictures: {
		soft: { src, appearance: 'light', drawing: { light, dark } }, broken: { src, appearance: 'dark', drawing: { light: '<svg/>' } }, half: { src, drawing: { light, dark: '<svg/>' } },
	} } } }];
	const deck = { design: { colorScheme }, slides: ['soft', 'broken', 'half'].map((name) => ({ title: name, design: { variant: 'dark1', background: `hills:${name}` } })) };
	const { document } = await expandPictures(deck, { catalogs });
	assert.deepEqual(document.assets['hills.soft'], { src, drawing: { light, dark } });
	assert.deepEqual(document.assets['hills.broken'], { src });
	assert.deepEqual(document.assets['hills.half'].drawing, { light });
	assert.equal(document.slides[0].design.background.appearance ?? document.slides[0].design.background.image?.appearance, undefined);
	assert.equal(document.slides[1].design.background.appearance, 'dark');
	assert.equal(composeSlide(document.slides[0], resolveSlideContext(document, 0, {}).options).backgroundImage.drawing.version, 'dark');
	await expandPictures(deck, { catalogs, remember: true });
	assert.equal(composeSlide(deck.slides[0], resolveSlideContext(deck, 0, {}).options).backgroundImage.drawing.version, 'dark', 'a deck drawn as written has it too');
});

test('an image block has the drawing of its asset, whole or cropped, in the colors of its slide', () => {
	const compose = (image, design = {}) => {
		const deck = { ...deckWith(), slides: [{ blocks: [{ image: { src: 'asset:hills', ...image } }], design }] };
		return composeSlide(deck.slides[0], resolveSlideContext(deck, 0, {}).options).items.find((item) => item.image).image;
	};
	const whole = compose({ fit: 'contain' }), night = compose({ fit: 'contain' }, { variant: 'dark1' });
	assert.deepEqual([whole.drawing.version, whole.drawing.colors, night.drawing.version, night.drawing.colors], ['light', { accent1: '#1F5AA6' }, 'dark', { text: '#F4F1EA' }]);
	assert.ok(Math.abs(whole.picture.image.width / whole.picture.image.height - 16 / 9) < 0.001, 'the drawing gives the proportions of a file nobody read');
	assert.equal(compose({ src }).drawing, undefined, 'the address alone has no drawing');
});

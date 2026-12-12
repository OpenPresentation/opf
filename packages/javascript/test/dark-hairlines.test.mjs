// DD-28: on a dark ground the default hairlines (rules, ruled list rows, table lines, chart gridlines and axis lines) are a tint of the
// text laid over the ground, an opaque mix, not tx1 at a lightness share (which keeps a warm off-white's hue and turns a brown line).
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { DARK_HAIRLINE_SHARES, NEUTRAL_SHARES, colorContrast, hairlineColor, isDarkColor, resolveColorRoles } from '../dist/composition.js';

// A warm off-white text on a navy and a charcoal ground (invented values).
const SCHEME = {
	light1: '#F8F5EF', light2: '#ECE6DA', dark1: '#29343C', dark2: '#011842',
	accent1: '#046B56', accent2: '#579970', accent3: '#2D535A', accent4: '#9B8970', accent5: '#5E6D76', accent6: '#7193A1',
	hyperlink: '#046B56', followedHyperlink: '#2D535A',
};
const channels = (hex) => [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16));
const over = (ground, text, share) => `#${channels(ground).map((g, i) => Math.round(g + (channels(text)[i] - g) * share).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
// HSL saturation of a color: a tint of a near-white over navy stays a cool, low-saturation blue-gray, never a saturated brown.
const hue = (hex) => {
	const [r, g, b] = channels(hex).map((c) => c / 255), max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
	if (d === 0) return 0;
	const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
	return (h * 60 + 360) % 360;
};

describe('dark slide neutrals', () => {
	test('a dark slide\'s border, gridline and axis line are tx1 laid over the background at the dark shares, written literal', () => {
		const roles = resolveColorRoles(SCHEME, { variant: { background: 'dark2' } });
		assert.equal(roles.dark, true);
		for (const kind of ['border', 'gridline', 'axisLine']) {
			assert.deepEqual(roles.neutrals[kind], { slot: 'tx1', hex: over('#011842', '#F8F5EF', DARK_HAIRLINE_SHARES[kind]) }, kind);
		}
		assert.equal(roles.border, roles.neutrals.border.hex);
		// The navy tint: a cool hue near the ground's, not the warm hue of the text at a lightness share (about 40 degrees).
		assert.ok(hue(roles.neutrals.border.hex) > 180 && hue(roles.neutrals.border.hex) < 260, `border hue ${hue(roles.neutrals.border.hex)}`);
		assert.ok(colorContrast(roles.neutrals.border.hex, '#011842') >= 2, 'the rule reads on navy');
	});

	test('the lines keep their order: gridline quieter than the rule, the axis line stronger', () => {
		for (const background of ['dark1', 'dark2', 'accent1']) {
			const roles = resolveColorRoles(SCHEME, { variant: { background } });
			const against = (neutral) => colorContrast(neutral.hex, roles.background);
			assert.ok(against(roles.neutrals.gridline) > 1.1, `${background} gridline visible`);
			assert.ok(against(roles.neutrals.gridline) < against(roles.neutrals.border), `${background} gridline`);
			assert.ok(against(roles.neutrals.axisLine) > against(roles.neutrals.border), `${background} axis`);
		}
	});

	test('a light slide keeps tx1 at the light shares, with its luminance transform', () => {
		const roles = resolveColorRoles({ ...SCHEME, dark1: '#000000', light1: '#FFFFFF' }, { variant: { background: 'light1' } });
		assert.equal(roles.dark, false);
		assert.deepEqual(roles.neutrals.gridline, { slot: 'tx1', hex: '#D9D9D9', lumMod: 15000, lumOff: 85000 });
		assert.deepEqual(roles.neutrals.axisLine, { slot: 'tx1', hex: '#BFBFBF', lumMod: 25000, lumOff: 75000 });
		assert.equal(NEUTRAL_SHARES.border, .2);
	});
});

describe('hairlineColor', () => {
	const dark = resolveColorRoles(SCHEME, { variant: { background: 'dark1' } });
	const light = resolveColorRoles(SCHEME, { variant: { background: 'light1' } });

	test('on the roles\' own background it is the neutral', () => {
		for (const roles of [dark, light]) for (const kind of ['border', 'gridline', 'axisLine']) {
			assert.equal(hairlineColor(kind, roles.background, roles), roles.neutrals[kind].hex);
			assert.equal(hairlineColor(kind, roles.background.toLowerCase(), roles), roles.neutrals[kind].hex, 'any spelling of the background');
			assert.equal(hairlineColor(kind, undefined, roles), roles.neutrals[kind].hex, 'no ground');
		}
	});

	test('on another dark ground it is the readable text laid over that ground', () => {
		const card = '#384551';
		assert.ok(isDarkColor(card));
		assert.equal(hairlineColor('axisLine', card, dark), over(card, '#F8F5EF', DARK_HAIRLINE_SHARES.axisLine));
		assert.equal(hairlineColor('gridline', card, dark), over(card, '#F8F5EF', DARK_HAIRLINE_SHARES.gridline));
		assert.ok(colorContrast(hairlineColor('axisLine', card, dark), card) > 2, 'the axis line reads on the card');
		// A dark card on a light slide: the light end of the roles (bg1) reads there, not the dark text.
		assert.equal(hairlineColor('border', '#1B3948', light), over('#1B3948', light.background, DARK_HAIRLINE_SHARES.border));
	});

	test('on another light ground it stays the neutral', () => {
		assert.equal(hairlineColor('border', '#ECE6DA', light), light.neutrals.border.hex);
		assert.equal(hairlineColor('gridline', '#FFFFFF', dark), dark.neutrals.gridline.hex);
	});
});

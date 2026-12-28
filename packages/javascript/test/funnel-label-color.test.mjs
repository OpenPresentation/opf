// DD-31 (opf#1628): a funnel's value label on each bar is the one PowerPoint draws there whatever color the file writes (white on a bar of
// relative luminance under 0.45, else #111111), which the preview draws too; the file writes the one color that makes PowerPoint draw it.
// PowerPoint keeps a written white or near-black label and recolors any other (the deck's text #29343C drew yellow and red), so the deck's
// text color is never a funnel label.
import assert from 'node:assert/strict';
import { gallery } from '@openpresentation/gallery';
import { describe, test } from 'node:test';

import { chartPaletteForFill, chartSchemeSeries, chartSeriesPalette, colorContrast, FUNNEL_DARK_LABEL_MIN, FUNNEL_LABEL_LIGHT_BELOW, FUNNEL_LABEL_MIN_CONTRAST, FUNNEL_WHITE_LABEL_MAX, funnelLabelColor, funnelLabelContrastDiagnostic, funnelStepColors, funnelWrittenLabelColor } from '../dist/composition.js';

const BACKGROUND = '#F8F5EF';
const luminance = (color) => colorContrast(color, '#000000') * 0.05 - 0.05;
const gray = (n) => `#${n.toString(16).padStart(2, '0').toUpperCase().repeat(3)}`;

describe('funnelLabelColor', () => {
	test('PowerPoint round 6: white below 0.45 relative luminance, #111111 from it, whatever the hue', () => {
		assert.equal(FUNNEL_LABEL_LIGHT_BELOW, 0.45);
		assert.equal(funnelLabelColor('#B1B1B1', BACKGROUND).color, '#FFFFFF', 'B1B1B1 (0.440) drew white');
		assert.equal(funnelLabelColor('#40C0C0', BACKGROUND).color, '#FFFFFF', '40C0C0 (0.426) drew white');
		for (const fill of ['#B5B5B5', '#B8B8B8', '#BCBCBC', '#BFBFBF', '#C2C2C2', '#C5C5C5', '#40D740', '#20D0D0', '#C2C230']) {
			assert.equal(funnelLabelColor(fill, BACKGROUND).color, '#111111', `${fill} drew dark`);
		}
		for (let shade = 0; shade < 256; shade += 1) {
			const fill = gray(shade);
			assert.equal(funnelLabelColor(fill, BACKGROUND).color, luminance(fill) < FUNNEL_LABEL_LIGHT_BELOW ? '#FFFFFF' : '#111111', fill);
		}
	});

	test('the dark label is #111111 on any ground but one too close to it, where it is #000000', () => {
		for (const ground of [BACKGROUND, '#FFFFFF', '#1B3948', '#1D1B18', '#011842', undefined]) assert.equal(funnelLabelColor('#E9C46A', ground).color, '#111111', ground);
		assert.equal(funnelLabelColor('#E9C46A', '#111111').color, '#000000', 'a #111111 ground');
	});

	test('contrast is the label on its bar; a fill that is no opaque color takes the dark label without a claim', () => {
		const { color, contrast } = funnelLabelColor('#0B3C5D', BACKGROUND);
		assert.equal(color, '#FFFFFF');
		assert.equal(contrast, colorContrast('#FFFFFF', '#0B3C5D'));
		assert.deepEqual(funnelLabelColor('transparent', BACKGROUND), { color: '#111111', contrast: Infinity });
	});
});

describe('funnelWrittenLabelColor', () => {
	test('white when every bar takes white and white is not close to the ground, else #111111', () => {
		assert.equal(funnelWrittenLabelColor(['#0B3C5D', '#1B3948'], BACKGROUND), '#FFFFFF', 'F8F5EF: 1.09:1, kept by PowerPoint');
		assert.equal(funnelWrittenLabelColor(['#0B3C5D', '#1B3948'], '#FFFFFF'), '#111111');
		assert.equal(funnelWrittenLabelColor(['#0B3C5D', '#E9C46A'], BACKGROUND), '#111111');
		assert.equal(funnelWrittenLabelColor(['#F2E8CF', '#E9C46A'], '#1D1B18'), '#111111');
		assert.equal(funnelWrittenLabelColor(['#F2E8CF'], '#111111'), '#000000');
		assert.equal(funnelWrittenLabelColor([], BACKGROUND), '#111111');
	});
});

describe('funnelLabelContrastDiagnostic', () => {
	test('an info note under 4.5:1 that names the stage and the way to change its color', () => {
		assert.equal(FUNNEL_LABEL_MIN_CONTRAST, 4.5);
		const mid = '#40C0C0', label = funnelLabelColor(mid, BACKGROUND);
		assert.ok(label.contrast < 3);
		const note = funnelLabelContrastDiagnostic('Qualified', mid, label, '/slides/0/content/0/data/rows/2');
		assert.equal(note.code, 'funnel-label-contrast');
		assert.equal(note.path, '/slides/0/content/0/data/rows/2');
		assert.match(note.message, /"Qualified".*#40C0C0.*choose a darker color/s);
		assert.equal(funnelLabelContrastDiagnostic('Won', '#0B3C5D', funnelLabelColor('#0B3C5D', BACKGROUND), ''), undefined);
		// DD-41: a color the deck writes in the band (white at 4.07:1) is reported now, not only one under 3:1.
		const authored = funnelLabelColor('#3A8C6E', BACKGROUND);
		assert.ok(authored.contrast > 3 && authored.contrast < 4.5);
		assert.equal(funnelLabelContrastDiagnostic('Paid', '#3A8C6E', authored, '')?.code, 'funnel-label-contrast');
	});
});

// DD-41: PowerPoint draws white on a step under 0.45 relative luminance, which reads at 4.5:1 only under about 0.183. A step the scheme colors
// in between (or between 0.45 and 0.462, where PowerPoint's side is unmeasured) leaves that band towards the ground's far side: lighter, to
// 0.462, on a dark ground (the dark label at about 9:1), darker, to 0.183, on a light one. The steps come from the real gallery records
// through the engines' pipeline: the twelve-color series palette, placed and softened for the ground (chartPaletteForFill), then funnelStepColors.
describe('funnelStepColors', () => {
	const schemes = Object.entries(gallery.colorSchemes).map(([id, record]) => ({ id, ...record }));
	const scheme = (id) => schemes.find((record) => record.id === id);
	const steps = (record, ground) => {
		const legible = chartSchemeSeries(undefined, record);
		const placed = chartPaletteForFill(ground, chartSeriesPalette(record), { legible, soften: true });
		return { legible, placed, drawn: funnelStepColors(ground, placed, legible) };
	};
	const lab = (color) => {
		const [r, g, b] = [1, 3, 5].map((i) => { const n = Number.parseInt(color.slice(i, i + 2), 16) / 255; return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4; });
		const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
		const fx = f((0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047), fy = f(0.2126729 * r + 0.7151522 * g + 0.072175 * b), fz = f((0.0193339 * r + 0.119192 * g + 0.9503041 * b) / 1.08883);
		return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
	};
	const hueDifference = (a, b) => { const [, a1, b1] = lab(a), [, a2, b2] = lab(b); const d = Math.abs(Math.atan2(b1, a1) - Math.atan2(b2, a2)) * 180 / Math.PI; return d > 180 ? 360 - d : d; };

	test('all 25 gallery color schemes on dark1, dark2, light1 and light2: every default funnel label reads at 4.5:1, every step at 3:1 on its ground, and no note', () => {
		assert.equal(schemes.length, 25);
		let moved = 0;
		for (const record of schemes) for (const slot of ['dark1', 'dark2', 'light1', 'light2']) {
			const ground = record[slot], { legible, placed, drawn } = steps(record, ground);
			assert.equal(drawn.length, 12, `${record.id} ${slot}: the twelve-color palette`);
			if (drawn[0] !== placed[0]) moved += 1;
			drawn.forEach((color, index) => {
				if (!legible[index]) return;
				const label = funnelLabelColor(color, ground);
				// Step 1 is the default funnel's color on every bar; steps 2 to 12 are a multi-color funnel colored from the scheme.
				assert.ok(label.contrast >= 4.5, `${record.id} ${slot} step ${index + 1} ${color}: label ${label.contrast.toFixed(2)}:1`);
				assert.ok(colorContrast(color, ground) >= 3, `${record.id} ${slot} step ${index + 1} ${color}: ${colorContrast(color, ground).toFixed(2)}:1 on its ground`);
				assert.equal(funnelLabelContrastDiagnostic('Stage', color, label, ''), undefined, `${record.id} ${slot} step ${index + 1}: no note on a color the deck does not write`);
				if (color !== placed[index]) assert.ok(colorContrast(color, ground) > colorContrast(placed[index], ground), `${record.id} ${slot} step ${index + 1}: a moved step stands further from its ground`);
			});
		}
		// 24 schemes on dark1 and dark2, night on dark2, and the six light grounds in the band (night and midnight light1; cobalt, golden-yellow, ink-vermilion and pastel-red light2).
		assert.equal(moved, 55);
	});

	test('the six flagged default steps move out of the band on the side that raises their ground contrast', () => {
		for (const [id, slot, side] of [['studio', 'dark1', 'lighter'], ['gazette', 'dark1', 'lighter'], ['night', 'light1', 'darker'], ['golden-yellow', 'light2', 'darker'], ['pastel-red', 'light2', 'darker'], ['corporate-blue', 'dark1', 'lighter']]) {
			const record = scheme(id), ground = record[slot], { placed, drawn } = steps(record, ground);
			const L = luminance(drawn[0]);
			assert.ok(luminance(placed[0]) > FUNNEL_WHITE_LABEL_MAX && luminance(placed[0]) < FUNNEL_DARK_LABEL_MIN, `${id} ${slot}: ${placed[0]} was in the band`);
			if (side === 'lighter') assert.ok(L >= FUNNEL_DARK_LABEL_MIN && L < FUNNEL_DARK_LABEL_MIN + 0.01, `${id} ${slot}: ${drawn[0]} at ${L}`);
			else assert.ok(L <= FUNNEL_WHITE_LABEL_MAX && L > FUNNEL_WHITE_LABEL_MAX - 0.01, `${id} ${slot}: ${drawn[0]} at ${L}`);
			assert.equal(funnelLabelColor(drawn[0], ground).color, side === 'lighter' ? '#111111' : '#FFFFFF');
			assert.ok(hueDifference(drawn[0], placed[0]) < 1.5, `${id} ${slot}: hue kept`);
		}
	});

	test('a saturated step keeps its hue and as much chroma as sRGB holds: boost #FF632A on its dark1 ground becomes #FF9C76', () => {
		const record = scheme('boost'), { placed, drawn } = steps(record, record.dark1);
		assert.equal(placed[0], '#FF632A');
		assert.equal(drawn[0], '#FF9C76');
		assert.ok(hueDifference(drawn[0], placed[0]) < 3.5, 'hue kept (CIELAB)');
		// The chroma is clamped to the gamut, not scaled: the red channel stays at its limit, and a step of more chroma at that lightness and hue is out of sRGB.
		assert.equal(drawn[0].slice(1, 3), 'FF');
		const [, a, b] = lab(drawn[0]), [, a0, b0] = lab(placed[0]);
		assert.ok(Math.hypot(a, b) < Math.hypot(a0, b0), 'some chroma is lost');
		assert.ok(Math.hypot(a, b) / Math.hypot(a0, b0) > 0.55, 'most chroma is kept');
	});

	test('the band ends at 0.462, where PowerPoint is measured dark: a scheme step at 0.451 to 0.461 is lifted, one at 0.462 is kept', () => {
		for (const color of ['#B4B3B1', '#B2B4B6', '#B6B4B2', '#B4B5B5', '#FF9879', '#FF9B7A', '#90B6E6', '#92B8E6']) {
			assert.ok(luminance(color) > FUNNEL_LABEL_LIGHT_BELOW && luminance(color) < FUNNEL_DARK_LABEL_MIN, color);
			const [lifted] = funnelStepColors('#29343C', [color], [true]);
			assert.ok(luminance(lifted) >= FUNNEL_DARK_LABEL_MIN && Math.abs(lab(lifted)[0] - lab(color)[0]) < 1, `${color} -> ${lifted}`);
		}
		assert.deepEqual(funnelStepColors('#29343C', ['#B5B5B5', '#B1B1B1', '#097D65'], [true, false, true]), ['#B5B5B5', '#B1B1B1', '#097D65']);
	});

	test('near-black grounds: the label reads and the step stands at 3:1 on either side of the band edge', () => {
		for (const id of ['studio', 'boost', 'vibes']) for (const ground of ['#000000', '#040404', '#0B0B0B', '#141414']) {
			const { legible, drawn } = steps(scheme(id), ground);
			drawn.forEach((color, index) => {
				if (!legible[index]) return;
				assert.ok(funnelLabelColor(color, ground).contrast >= 4.5, `${id} on ${ground} step ${index + 1} ${color}`);
				assert.ok(colorContrast(color, ground) >= 3, `${id} on ${ground} step ${index + 1} ${color} on its ground`);
			});
		}
	});

	test('a translucent ground moves the step too, by its own color: no note on a color the deck does not write', () => {
		for (const record of schemes) for (const ground of ['#29343C80', '#F8F5EF80', '#1D1B1899']) {
			const { legible, drawn } = steps(record, ground);
			drawn.forEach((color, index) => {
				if (!legible[index]) return;
				const label = funnelLabelColor(color, ground.slice(0, 7));
				assert.equal(funnelLabelContrastDiagnostic('Stage', color, label, ''), undefined, `${record.id} on ${ground} step ${index + 1} ${color}: ${label.contrast.toFixed(2)}:1`);
			});
		}
		// The side follows the ground's color: bold-red's series 4 (#D87234) lighter on a translucent dark ground, darker on a translucent light one.
		assert.ok(luminance(funnelStepColors('#29343C80', ['#D87234'], [true])[0]) >= FUNNEL_DARK_LABEL_MIN);
		assert.ok(luminance(funnelStepColors('#F8F5EF80', ['#D87234'], [true])[0]) <= FUNNEL_WHITE_LABEL_MAX);
	});

	test('a color the deck writes is drawn as written, and a translucent step is kept', () => {
		assert.deepEqual(funnelStepColors('#29343C', ['#08AE8C', '#3A8C6E'], [false, false]), ['#08AE8C', '#3A8C6E']);
		assert.deepEqual(funnelStepColors('#29343C', ['#08AE8C80'], [true]), ['#08AE8C80']);
	});
});

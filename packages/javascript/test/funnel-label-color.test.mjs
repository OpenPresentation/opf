// DD-31 (opf#1628): a funnel's value label on each bar is the one PowerPoint draws there whatever color the file writes (white on a bar of
// relative luminance under 0.45, else #111111), which the preview draws too; the file writes the one color that makes PowerPoint draw it.
// PowerPoint keeps a written white or near-black label and recolors any other (the deck's text #29343C drew yellow and red), so the deck's
// text color is never a funnel label.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { colorContrast, FUNNEL_LABEL_LIGHT_BELOW, FUNNEL_LABEL_MIN_CONTRAST, funnelLabelColor, funnelLabelContrastDiagnostic, funnelWrittenLabelColor } from '../dist/composition.js';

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
	test('an info note under 3:1 that names the stage and the way to change its color', () => {
		assert.equal(FUNNEL_LABEL_MIN_CONTRAST, 3);
		const mid = '#40C0C0', label = funnelLabelColor(mid, BACKGROUND);
		assert.ok(label.contrast < 3);
		const note = funnelLabelContrastDiagnostic('Qualified', mid, label, '/slides/0/content/0/data/rows/2');
		assert.equal(note.code, 'funnel-label-contrast');
		assert.equal(note.path, '/slides/0/content/0/data/rows/2');
		assert.match(note.message, /"Qualified".*#40C0C0.*choose a darker color/s);
		assert.equal(funnelLabelContrastDiagnostic('Won', '#0B3C5D', funnelLabelColor('#0B3C5D', BACKGROUND), ''), undefined);
	});
});

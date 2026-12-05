// DD-31 (opf#1628): one value-label color per funnel, the color the preview and the PPTX export both draw.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { colorContrast, FUNNEL_LABEL_MIN_CONTRAST, funnelLabelColor, markLabelColor } from '../dist/composition.js';

const TEXT = '#29343C', BACKGROUND = '#F8F5EF';

describe('funnelLabelColor', () => {
	test('one fill: the color markLabelColor gives that bar', () => {
		for (let shade = 0; shade < 256; shade += 5) {
			for (const fill of [`#${shade.toString(16).padStart(2, '0').repeat(3)}`, `#${shade.toString(16).padStart(2, '0')}7D65`, `#E9${shade.toString(16).padStart(2, '0')}6A`]) {
				assert.equal(funnelLabelColor([fill, fill], TEXT, BACKGROUND).color, markLabelColor(fill, TEXT, BACKGROUND), fill);
				assert.equal(funnelLabelColor([fill], '#1D1B18', '#1D1B18').color, markLabelColor(fill, '#1D1B18', '#1D1B18'), `night ${fill}`);
			}
		}
	});

	test('the text color when it reads on every bar, else the background when that does', () => {
		assert.deepEqual(funnelLabelColor(['#F2E8CF', '#E9C46A'], TEXT, BACKGROUND).color, TEXT);
		assert.equal(funnelLabelColor(['#1B3948', '#097D65'], TEXT, '#FFFFFF').color, '#FFFFFF');
	});

	test('mixed light and dark bars: the color with the best worst bar, and its contrast', () => {
		const fills = ['#0B3C5D', '#2A9D8F', '#E9C46A'];
		const { color, contrast } = funnelLabelColor(fills, TEXT, BACKGROUND);
		const worst = (candidate) => Math.min(...fills.map((fill) => colorContrast(candidate, fill)));
		for (const candidate of ['#000000', '#FFFFFF', TEXT, BACKGROUND]) assert.ok(worst(color) >= worst(candidate), `${color} beats ${candidate}`);
		assert.equal(contrast, worst(color));
		assert.ok(contrast < FUNNEL_LABEL_MIN_CONTRAST, 'no color reads on a navy and a sand bar at once');
	});

	test('no fills: the text color', () => {
		assert.deepEqual(funnelLabelColor([], TEXT, BACKGROUND), { color: TEXT, contrast: Infinity });
	});
});

import { describe, expect, it } from 'vitest';
import { drawRing, drawSunrise, drawWeekStrip } from '../../../../server/lib/widget/draw';
import type { Raster } from '../../../../server/lib/widget/raster';
import { IMAGE_SIZES } from '../../../../server/shared/widget';

const drawings: [string, 'art' | 'strip', (maxLevel?: number) => Raster][] = [
	['ring', 'art', (maxLevel) => drawRing({ progress: 0.7, value: 142, maxLevel })],
	['sunrise', 'art', (maxLevel) => drawSunrise({ maxLevel })],
	['week strip', 'strip', (maxLevel) => drawWeekStrip([true, false, true, true, false, false, true], maxLevel)],
];

describe.each(drawings)('%s', (_name, slot, draw) => {
	it('has the slot size, lights something and is deterministic', () => {
		const raster = draw();
		expect({ width: raster.width, height: raster.height }).toEqual(IMAGE_SIZES[slot]);
		expect(Math.max(...raster.pixels())).toBeGreaterThan(0);
		expect(draw().pixels()).toEqual(raster.pixels());
	});

	it('is dimmer at night', () => {
		expect(Math.max(...draw(9).pixels())).toBeLessThanOrEqual(9);
	});
});

describe('edge cases', () => {
	it('draws any ring value and progress', () => {
		for (const value of [0, 7, 2500, 123456]) expect(() => drawRing({ progress: value, value })).not.toThrow();
		expect(drawRing({ progress: 0, value: 0 }).pixels()).not.toEqual(drawRing({ progress: 1, value: 0 }).pixels());
	});

	it('draws a moon for the polar night', () => {
		expect(drawSunrise({ moon: true }).pixels()).not.toEqual(drawSunrise().pixels());
	});
});

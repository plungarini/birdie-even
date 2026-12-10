import { describe, expect, it } from 'vitest';
import { birdingVerdict } from '../../server/shared/birding';

const calm = { weatherCode: 0, precipitationMm: 0, windKmh: 5, tempC: 15 };

describe('birdingVerdict', () => {
	it.each([
		[{}, 'good', 'calm'],
		[{ weatherCode: 95, precipitationMm: 5 }, 'poor', 'storm'],
		[{ precipitationMm: 0.3, windKmh: 40 }, 'poor', 'rain'],
		[{ precipitationMm: 0.2 }, 'good', 'calm'],
		[{ windKmh: 30 }, 'poor', 'wind'],
		[{ windKmh: 15 }, 'fair', 'breezy'],
		[{ tempC: 3 }, 'fair', 'cold'],
		[{ tempC: 29 }, 'fair', 'hot'],
	])('judges %o as %s (%s)', (change, level, reason) => {
		expect(birdingVerdict({ ...calm, ...change })).toEqual({ level, reason });
	});
});

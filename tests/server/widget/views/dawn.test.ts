import { beforeEach, describe, expect, it } from 'vitest';
import { composeWidget } from '../../../../server/lib/widget';
import type { Env } from '../../../../server/types';
import { brightest, expectValid, routes, stubUpstreams } from '../../../support/widget';

const env = {} as Env;
const base = { view: 'dawn', cell: '45.5,9', tz: 'Europe/Rome' };
const compose = (at: string, query: Record<string, string> = {}) =>
	composeWidget(env, { ...base, ...query }, Date.parse(at));

beforeEach(() => {
	stubUpstreams();
});

describe('dawn view', () => {
	it('shows this morning before its window closes', async () => {
		const response = await compose('2026-12-10T05:00:00Z');
		expectValid(response);
		expect(response).toMatchObject({
			info: '\nDry and calm\nNow 11°C',
			bodyC: expect.stringMatching(/^\n +Wind 6 km\/h \| Rain 20%$/),
			bodyE: expect.stringMatching(/^\n +Wind 6 km\/h \| Rain 20% in the next 6 hours$/),
			sideDim: ' ',
		});
		expect(response.name).toMatch(/^07:\d\d - 09:\d\d\nGood to listen$/);
		expect(response.side).toMatch(/^Sunrise 07:\d\d$/);
		expect(response.footC).toContain('This morning');
		// Before sunrise, so the art is dimmed.
		expect(brightest(response.art)).toBe(15);
	});

	it('turns to the dusk chorus, then to tomorrow', async () => {
		const dusk = await compose('2026-12-10T11:00:00Z');
		expect(dusk.footC).toContain('Tonight at dusk');
		expect(dusk.side).toMatch(/^Sunset 1[67]:\d\d$/);
		expect((await compose('2026-12-10T20:00:00Z')).footC).toContain('Tomorrow at dawn');
	});

	it.each([
		[{ windKmh: 40 }, 'Poor', 'Strong wind'],
		[{ rainMm: 2 }, 'Poor', 'Rain muffles song'],
		[{ windKmh: 20 }, 'Fair', 'A bit breezy'],
	])('judges %o', async (weather, chip, reason) => {
		stubUpstreams({ weather });
		const response = await compose('2026-12-10T05:00:00Z');
		expect(response.name).toContain(`${chip} to listen`);
		expect(response.info).toContain(reason);
	});

	it('speaks imperial', async () => {
		const response = await compose('2026-12-10T05:00:00Z', { p: 'dawn.units:imperial' });
		expect(response).toMatchObject({ info: '\nDry and calm\nNow 52°F' });
		expect(response.bodyC).toContain('Wind 4 mph');
	});

	it('keeps the whole window around sunrise when asked', async () => {
		const response = await compose('2026-12-10T05:00:00Z', { p: 'dawn.window:sunrise' });
		const [from, to] = response.name.split('\n')[0]!.split(' - ').map((t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3)));
		expect(to - from).toBe(120);
	});

	it.each([
		['2026-12-10T05:00:00Z', '78,15', 'Polar night'],
		['2026-06-21T02:00:00Z', '78,15', 'Midnight sun'],
	])('has words for %s at %s', async (at, cell, headline) => {
		const response = await compose(at, { cell, tz: 'Arctic/Longyearbyen' });
		expectValid(response);
		expect(response.name.split('\n')[0]).toBe(headline);
		expect(response.side).toContain('The sun does');
	});

	it('shows clock time on the day the clocks change', async () => {
		const response = await compose('2026-03-29T01:30:00Z');
		// Sunrise in Milan that day is about 07:08 summer time.
		expect(response.name).toMatch(/^06:[12]\d - 08:[12]\d\n/);
	});

	it('leaves out an unknown chance of rain', async () => {
		stubUpstreams({ weather: { rainChance: null } });
		const response = await compose('2026-12-10T05:00:00Z');
		expect(response.bodyC).toMatch(/^\n +Wind 6 km\/h$/);
	});

	it('keeps the last forecast when upstream fails', async () => {
		await compose('2026-12-10T05:00:00Z');
		routes({ down: ['open-meteo'] });
		const response = await compose('2026-12-11T05:00:00Z');
		expect(response.name).toContain('Good to listen');
		expect(response.meta!.stale).toBe(true);
	});
});

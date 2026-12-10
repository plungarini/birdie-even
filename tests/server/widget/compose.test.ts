import { beforeEach, describe, expect, it } from 'vitest';
import { composeWidget } from '../../../server/lib/widget';
import type { WidgetView } from '../../../server/lib/widget/views/types';
import type { Env } from '../../../server/types';
import { LOGOMARKS } from '../../../server/shared/widget';
import { brightest, expectValid, life, routes, stubUpstreams } from '../../support/widget';

const env = {} as Env;
const NOON = Date.parse('2026-12-10T11:00:00Z');
const base = { cell: '45.5,9', tz: 'Europe/Rome', lang: 'en' };
const stub = (compose: WidgetView['compose']) => ({ today: { id: 'today' as const, compose } });
const dayAt = async (now: string, query: Record<string, string> = {}) =>
	(await composeWidget(env, query, Date.parse(now), stub(async () => ({ text: {}, images: {} })))).meta!.daypart;

beforeEach(() => {
	stubUpstreams();
});

describe('composeWidget', () => {
	it('adds the header and footer to whatever a view returns, and blanks the rest', async () => {
		const response = await composeWidget(env, {}, NOON, stub(async () => ({ text: {}, images: {} })));
		expectValid(response);
		expect(response).toMatchObject({ name: ' ', bodyC: ' ', blank: ' ' });
		expect(response.dateC.trim()).toBe('Thu 10 Dec');
		expect(response.footC).toBe(`${'─'.repeat(16)}\n `);
		expect(brightest(response.logoL)).toBe(15);
		expect([response.art, response.strip, response.park].map(brightest)).toEqual([0, 0, 0]);
	});

	it('answers the no-data screen when a view throws', async () => {
		const response = await composeWidget(env, {}, NOON, stub(async () => Promise.reject(new Error('boom'))));
		expectValid(response);
		expect(response.midC).toContain('No data right now');
		// A status screen carries the app's own header, not the view's.
		expect(response.logoL).toBe(LOGOMARKS.app.left);
	});

	it('falls back to the Today board on unknown or garbled values', async () => {
		const query = { view: 'nope', cell: 'x,y', tz: 'Mars/Base', lang: '../', life: 'junk', dp: 'dusk', p: '::|' };
		const response = await composeWidget(env, query, NOON);
		expectValid(response);
		expect(response.meta!.view).toBe('today');
		expect(response.midC).toContain('No location yet');
	});

	it('uses fixed hours without a cell, in the zone of the phone', async () => {
		const rome = { tz: 'Europe/Rome' };
		expect(await dayAt('2026-12-10T04:59:00Z', rome)).toBe('night');
		expect(await dayAt('2026-12-10T05:00:00Z', rome)).toBe('day');
		expect(await dayAt('2026-12-10T19:00:00Z', rome)).toBe('night');
	});

	it('follows the sun of the cell, the polar cases and a forced choice', async () => {
		// Sunrise at 45.5,9 on this date is about 06:51 UTC.
		expect(await dayAt('2026-12-10T06:30:00Z', base)).toBe('night');
		expect(await dayAt('2026-12-10T07:15:00Z', base)).toBe('day');
		expect(await dayAt('2026-12-10T11:00:00Z', { cell: '78,15', tz: 'UTC' })).toBe('night');
		expect(await dayAt('2026-12-10T11:00:00Z', { ...base, dp: 'night' })).toBe('night');
	});

	it('takes the preview time only when it is close to now', async () => {
		expect(await dayAt('2026-12-10T11:00:00Z', { ...base, at: '2026-12-10T22:00:00Z' })).toBe('night');
		expect(await dayAt('2026-12-10T11:00:00Z', { ...base, at: '2027-03-01T23:00:00Z' })).toBe('day');
	});

	it('asks for the bird of the local date', async () => {
		const fetch = stubUpstreams();
		await composeWidget(env, base, Date.parse('2026-12-10T23:30:00Z'));
		const rarity = fetch.mock.calls.map(([url]) => String(url)).find((url) => url.includes('/observations?'));
		expect(rarity).toContain('d1=2026-09-12');
	});

	it('serves the last good bird when upstream fails, with the figures of this request only', async () => {
		await composeWidget(env, { ...base, life: life({ count: 999 }) }, NOON);
		routes({ down: ['inaturalist'] });
		const nextDay = NOON + 4 * 24 * 3_600_000;
		// The Cache API stub keeps no TTLs, so the day's pick is asked for on a date it has not seen.
		const response = await composeWidget(env, { ...base, life: life({ count: 3 }) }, nextDay);
		expect(response).toMatchObject({ name: 'European Robin', info: 'Very common\nEarlier bird', side: '7 to go\nuntil 10' });
		expect(response.meta!.stale).toBe(true);
	});

	it('answers no data when upstream fails with nothing kept', async () => {
		stubUpstreams({ down: ['inaturalist', 'open-meteo'] });
		for (const view of ['today', 'dawn']) {
			const response = await composeWidget(env, { ...base, view }, NOON);
			expectValid(response);
			expect(response.midC, view).toContain('No data right now');
		}
	});
});

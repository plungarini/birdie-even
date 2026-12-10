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
		const query = { view: 'nope', cell: 'x,y', tz: 'Mars/Base', lang: '../', life: 'junk', p: '::|' };
		const response = await composeWidget(env, query, NOON);
		expectValid(response);
		expect(response.meta!.view).toBe('today');
		expect(response.midC).toContain('No location yet');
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

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadToday } from '../../../../server/lib/widget/data';
import { env, routes, stubUpstreams } from '../../../support/widget';

const cell = { lat: 45.5, lng: 9 };

beforeEach(() => {
	stubUpstreams();
});

describe('loadToday', () => {
	it('returns the pick with square photo, fact and rarity', async () => {
		const fetch = routes();
		const today = await loadToday(env, cell, '2026-12-10', 'en');
		expect(today).toMatchObject({
			scientificName: 'Erithacus rubecula',
			fact: 'A small bird.',
			photoUrl: 'https://p.test/erithacus-rubecula/square.jpg',
			rarity: { tier: 'very_common' },
		});
		const calls = fetch.mock.calls.length;
		await loadToday(env, cell, '2026-12-10', 'en');
		expect(fetch).toHaveBeenCalledTimes(calls);
	});

	it.each(['inaturalist', 'species'] as const)('answers null when %s is down', async (host) => {
		routes({ down: [host] });
		expect(await loadToday(env, cell, '2026-12-10', 'en')).toBeNull();
	});
});

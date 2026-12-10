import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadToday } from '../../../../server/lib/widget/data';
import type { Env } from '../../../../server/types';
import { stubCaches } from '../../../support/cache';
import { stubFetch } from '../../../support/fetch';

const env = {} as Env;
const cell = { lat: 45.5, lng: 9 };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const photo = { medium_url: 'https://p.test/1/medium.jpg', license_code: 'cc0', attribution: null };
const robin = {
	count: 40,
	taxon: { id: 7, name: 'Erithacus rubecula', rank: 'species', ancestor_ids: [7251], default_photo: photo },
};

beforeEach(() => {
	vi.unstubAllGlobals();
	stubCaches();
});

describe('loadToday', () => {
	it('returns the pick with square photo, fact and rarity', async () => {
		const fetch = stubFetch([
			{ match: 'introduced=true', reply: () => json({ results: [] }) },
			{ match: 'species_counts', reply: () => json({ results: [robin] }) },
			{ match: 'wikipedia', reply: () => json({ type: 'standard', extract: 'A small bird.' }) },
			{ match: '/observations?taxon_id=7', reply: () => json({ total_results: 200 }) },
		]);
		const today = await loadToday(env, cell, '2026-12-10', 'en');
		expect(today).toMatchObject({
			scientificName: 'Erithacus rubecula',
			fact: 'A small bird.',
			photoUrl: 'https://p.test/1/square.jpg',
			rarity: { tier: 'very_common', localCount90d: 200 },
		});
		const calls = fetch.mock.calls.length;
		await loadToday(env, cell, '2026-12-10', 'en');
		expect(fetch).toHaveBeenCalledTimes(calls);
	});

	it('answers null when iNaturalist is down', async () => {
		stubFetch([{ match: 'inaturalist', reply: () => json({}, 500) }]);
		expect(await loadToday(env, cell, '2026-12-10', 'en')).toBeNull();
	});
});

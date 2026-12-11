import { beforeEach, describe, expect, it, vi } from 'vitest';
import { botdRun, pickBirdOfTheDay } from '../../server/lib/bird-of-the-day';
import type { Env } from '../../server/types';
import { stubCaches } from '../support/cache';
import { stubFetch } from '../support/fetch';

const env = { BIRDNET_SERVER_URL: 'https://vps.test', BIRDNET_API_KEY: 'test-key' } as Env;
const cell = { lat: 45.5, lng: 9 };
const DATE = '2026-12-10';
const json = (body: unknown) => new Response(JSON.stringify(body));
const species = [
	['Erithacus rubecula', 'European Robin', 0.9],
	['Turdus merula', 'Eurasian Blackbird', 0.8],
	['Parus major', 'Great Tit', 0.7],
];

/** iNaturalist knows every species; only those in `free` have a reusable photo. */
function upstreams(free: string[], inatStatus = 200) {
	return stubFetch([
		{ match: '/species?', reply: () => json(species) },
		{ match: 'wikipedia', reply: () => json({ type: 'standard', extract: 'A bird.' }) },
		{ match: 'wikidata', reply: () => json({}) },
		{
			match: '/inat/taxa',
			reply: (url) => {
				if (inatStatus !== 200) return new Response('', { status: inatStatus });
				const asked = url.searchParams.get('q');
				if (asked === null) return json({ results: [] });
				const name = species.map(([n]) => String(n)).find((n) => n.toLowerCase() === asked)!;
				const license_code = free.includes(name) ? 'cc0' : null;
				const default_photo = { medium_url: 'https://p.test/medium.jpg', license_code };
				return json({ results: [{ id: 1, name, default_photo }] });
			},
		},
	]);
}

const pick = () => {
	const stats = { fetches: 0, cacheOps: 0, degraded: false, cached: false };
	return pickBirdOfTheDay(cell, DATE, 'en', botdRun(env), stats);
};

beforeEach(() => {
	vi.unstubAllGlobals();
	stubCaches();
});

describe('pickBirdOfTheDay', () => {
	it('takes the first candidate of the day with a free photo, in the shape released apps read', async () => {
		upstreams(['Parus major']);
		expect(await pick()).toMatchObject({
			day: DATE,
			scientificName: 'Parus major',
			commonName: 'Great Tit',
			photoUrl: 'https://p.test/medium.jpg',
			observationCount: 0,
			fact: { text: 'A bird.' },
		});
	});

	it('answers null when no candidate has a free photo', async () => {
		upstreams([]);
		expect(await pick()).toBeNull();
	});

	it('throws, then backs off, when iNaturalist fails', async () => {
		const fetch = upstreams(['Parus major'], 500);
		await expect(pick()).rejects.toThrow('500');
		const asked = () => fetch.mock.calls.filter(([url]) => String(url).includes('/inat/')).length;
		await expect(pick()).rejects.toThrow('backing off');
		expect(asked()).toBe(1);
	});

	it('throws without the species list', async () => {
		stubFetch([]);
		await expect(pick()).rejects.toThrow('species list unavailable');
	});
});

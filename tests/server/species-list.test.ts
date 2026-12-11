import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadRarity } from '../../server/lib/rarity';
import { loadSpeciesList } from '../../server/lib/species-list';
import { stubCaches } from '../support/cache';
import { stubFetch } from '../support/fetch';

const env = { BIRDNET_SERVER_URL: 'https://vps.test/', BIRDNET_API_KEY: 'test-key' };
const place = { lat: 45.46, lng: 9.19 };
const list = [['Erithacus rubecula', 'European Robin', 0.9]];

beforeEach(() => {
	vi.unstubAllGlobals();
	stubCaches();
});

describe('loadSpeciesList', () => {
	it('asks for the cell with the key, once per cell and week', async () => {
		const fetch = stubFetch([{ match: '/species', reply: () => new Response(JSON.stringify(list)) }]);
		expect(await loadSpeciesList(env, place, 46)).toEqual(list);
		await loadSpeciesList(env, { lat: 45.4, lng: 9.1 }, 46);
		expect(fetch).toHaveBeenCalledTimes(1);
		const [url, init] = fetch.mock.calls[0];
		expect(String(url)).toBe('https://vps.test/species?lat=45.5&lon=9&week=46');
		expect(new Headers(init?.headers).get('X-API-Key')).toBe('test-key');
	});

	it.each([
		['an error status', new Response('', { status: 502 })],
		['something else than a list', new Response('{}')],
	])('answers null for %s and leaves the server alone for a while', async (_, answer) => {
		const fetch = stubFetch([{ match: '/species', reply: () => answer }]);
		expect(await loadSpeciesList(env, place, 46)).toBeNull();
		expect(await loadSpeciesList(env, place, 46)).toBeNull();
		expect(fetch).toHaveBeenCalledTimes(1);
	});

	it('answers null without a configured server', async () => {
		expect(await loadSpeciesList({}, place, 46)).toBeNull();
	});
});

describe('loadRarity', () => {
	it('tiers by the week of the date; an unlisted species is legendary', async () => {
		const fetch = stubFetch([{ match: '/species', reply: () => new Response(JSON.stringify(list)) }]);
		const rarityOf = (await loadRarity(env, place, '2026-12-31'))!;
		expect(String(fetch.mock.calls[0][0])).toContain('week=48');
		expect(rarityOf('Erithacus rubecula')).toEqual({ tier: 'very_common' });
		expect(rarityOf('Pica pica')).toEqual({ tier: 'legendary' });
	});

	it('answers null without a list', async () => {
		stubFetch([]);
		expect(await loadRarity(env, place, '2026-12-10')).toBeNull();
	});
});

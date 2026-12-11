import { Hono } from 'hono';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { registerBirdDetailRoute } from '../../server/routes/bird-detail';
import type { BirdDetailResponse, Env } from '../../server/types';
import { stubCaches } from '../support/cache';
import { stubFetch } from '../support/fetch';

const env = { BIRDNET_SERVER_URL: 'https://vps.test', BIRDNET_API_KEY: 'test-key' } as Env;
const species = [['Erithacus rubecula', 'European Robin', 0.9]];

beforeEach(() => {
	vi.unstubAllGlobals();
	stubCaches();
	// iNaturalist (and every other upstream) is down; only the species list answers.
	stubFetch([
		{ match: '/species?', reply: () => new Response(JSON.stringify(species)) },
		{ match: '', reply: () => new Response('', { status: 429 }) },
	]);
});

async function detail(extra: object): Promise<BirdDetailResponse> {
	const app = new Hono<{ Bindings: Env }>();
	registerBirdDetailRoute(app);
	const body = JSON.stringify({ scientificName: 'Erithacus rubecula', lat: 44.1, lng: 12.2, ...extra });
	const res = await app.request('/bird-detail', { method: 'POST', body }, env);
	return res.json();
}

describe('bird detail rarity without nearby observations', () => {
	it('gives the tier to an app that can do without the count', async () => {
		const { rarity } = await detail({ countOptional: true });
		expect(rarity).toEqual({ tier: 'very_common', lastSeenNearby: null });
	});

	it('gives nothing to a released app, which would print a missing count', async () => {
		expect((await detail({})).rarity).toBeNull();
	});
});

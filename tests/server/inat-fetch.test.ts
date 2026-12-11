import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchViaRelay, inatRelay } from '../../server/lib/inat-fetch';
import type { Env } from '../../server/types';
import { stubFetch } from '../support/fetch';

const INAT_URL = 'https://api.inaturalist.org/v1/taxa/3017?locale=it';
const relay = { url: 'https://vps.test/inat', apiKey: 'test-key' };

afterEach(() => vi.unstubAllGlobals());

describe('inatRelay', () => {
	it('needs the VPS address and its key', () => {
		expect(inatRelay({ BIRDNET_SERVER_URL: 'https://vps.test/', BIRDNET_API_KEY: 'test-key' } as Env)).toEqual(relay);
		expect(inatRelay({ BIRDNET_SERVER_URL: 'https://vps.test' } as Env)).toBeUndefined();
		expect(inatRelay({} as Env)).toBeUndefined();
	});
});

describe('fetchViaRelay', () => {
	it('requests only through the relay, with the key', async () => {
		const mock = stubFetch([
			{
				match: 'https://vps.test/inat/taxa/3017?locale=it',
				reply: (_, init) => new Response(new Headers(init?.headers).get('X-API-Key')),
			},
		]);
		expect(await (await fetchViaRelay(INAT_URL, {}, relay)).text()).toBe('test-key');
		expect(mock).toHaveBeenCalledTimes(1);
	});

	it('relays the detail page requests too', async () => {
		const mock = stubFetch([{ match: 'https://vps.test/inat/', reply: (url) => new Response(String(url)) }]);
		for (const path of ['observations?taxon_id=1', 'places/nearby?nelat=1']) {
			const res = await fetchViaRelay(`https://api.inaturalist.org/v1/${path}`, {}, relay);
			expect(await res.text()).toBe(`https://vps.test/inat/${path}`);
		}
		expect(mock).toHaveBeenCalledTimes(2);
	});

	it('does not fall back to a direct request when the relay fails', async () => {
		const mock = stubFetch([{ match: /./, reply: () => new Response('', { status: 502 }) }]);
		expect((await fetchViaRelay(INAT_URL, {}, relay)).status).toBe(502);
		expect(mock).toHaveBeenCalledTimes(1);
	});

	it('fetches directly without a relay or for other sites', async () => {
		const mock = stubFetch([
			{ match: 'api.inaturalist.org', reply: () => new Response('inat') },
			{ match: 'en.wikipedia.org', reply: () => new Response('wiki') },
		]);
		expect(await (await fetchViaRelay(INAT_URL, {})).text()).toBe('inat');
		expect(await (await fetchViaRelay('https://en.wikipedia.org/x', {}, relay)).text()).toBe('wiki');
		expect(mock).toHaveBeenCalledTimes(2);
	});
});

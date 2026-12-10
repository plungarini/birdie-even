import { afterEach, describe, expect, it, vi } from 'vitest';
import { cacheGet, cacheKey, cacheSet } from '../server/lib/cache';
import { stubCaches } from './support/cache';
import { stubFetch } from './support/fetch';

afterEach(() => vi.unstubAllGlobals());

describe('worker test stubs', () => {
	it('round-trips a value through the cache', async () => {
		stubCaches();
		const key = cacheKey('smoke', 'a');
		expect(await cacheGet(key)).toBeNull();
		await cacheSet(key, { ok: true }, 60);
		expect(await cacheGet(key)).toEqual({ ok: true });
	});

	it('answers stubbed requests and rejects the rest', async () => {
		stubFetch([{ match: 'example.test/ok', reply: () => new Response('yes') }]);
		expect(await (await fetch('https://example.test/ok')).text()).toBe('yes');
		await expect(fetch('https://example.test/no')).rejects.toThrow('unstubbed');
	});
});

import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { blankBmp, decodeBudget, heroSpec, photoBmp, silhouetteBmp } from '../../../../server/lib/widget/image';
import { decodeGrey } from '../../../../server/lib/widget/raster';
import { stubCaches } from '../../../support/cache';
import { stubFetch } from '../../../support/fetch';

const robin = readFileSync(new URL('../../../fixtures/robin-75.jpg', import.meta.url));
const URL_A = 'https://photos.test/a/square.jpg';
const URL_B = 'https://photos.test/b/square.jpg';

describe('photoBmp', () => {
	beforeEach(() => void stubCaches());
	afterEach(() => void vi.unstubAllGlobals());

	it('decodes once, then answers from the cache without spending budget', async () => {
		const fetched = stubFetch([{ match: 'photos.test', reply: () => new Response(robin) }]);
		const first = await photoBmp(URL_A, heroSpec(), decodeBudget());
		const budget = decodeBudget();
		expect(await photoBmp(URL_A, heroSpec(), budget)).toBe(first);
		expect(decodeGrey(first!)).toMatchObject({ width: 100, height: 100 });
		expect(budget.left).toBe(1);
		expect(fetched).toHaveBeenCalledTimes(1);
	});

	it('gives up on a second uncached photo in one request', async () => {
		stubFetch([{ match: 'photos.test', reply: () => new Response(robin) }]);
		const budget = decodeBudget();
		expect(await photoBmp(URL_A, heroSpec(), budget)).not.toBeNull();
		expect(await photoBmp(URL_B, heroSpec(), budget)).toBeNull();
	});

	it('remembers a broken file but retries after an upstream error', async () => {
		const fetched = stubFetch([
			{ match: '/a/', reply: () => new Response('not a jpeg') },
			{ match: '/b/', reply: () => new Response('', { status: 503 }) },
		]);
		for (const url of [URL_A, URL_A, URL_B, URL_B]) expect(await photoBmp(url, heroSpec(), decodeBudget())).toBeNull();
		expect(fetched).toHaveBeenCalledTimes(3);
	});
});

describe('stand-ins', () => {
	it('blank is all black at the asked size', () => {
		const image = decodeGrey(blankBmp({ width: 20, height: 20 }));
		expect(image).toMatchObject({ width: 20, height: 20 });
		expect(Math.max(...image.pixels)).toBe(0);
	});

	it('the silhouette is visible and respects the night cap', () => {
		expect(Math.max(...decodeGrey(silhouetteBmp(100)).pixels)).toBe(7);
		expect(Math.max(...decodeGrey(silhouetteBmp(100, 9)).pixels)).toBeLessThan(7);
	});
});

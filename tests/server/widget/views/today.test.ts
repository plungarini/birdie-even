import { beforeEach, describe, expect, it, vi } from 'vitest';
import { composeWidget } from '../../../../server/lib/widget';
import type { Env } from '../../../../server/types';
import { brightest, life, stubUpstreams } from '../../../support/widget';

const env = {} as Env;
const NOON = Date.parse('2026-12-10T11:00:00Z');
const base = { view: 'today', cell: '45.5,9', tz: 'Europe/Rome', life: life() };
const compose = (query: Record<string, string> = {}, now = NOON) => composeWidget(env, { ...base, ...query }, now);

beforeEach(() => {
	stubUpstreams();
});

describe('today view', () => {
	it('shows the bird, its rarity, the next milestone and the next dawn', async () => {
		const response = await compose();
		expect(response).toMatchObject({
			name: 'European Robin',
			info: 'Very common\nErithacus rubecula',
			bodyC: expect.stringMatching(/^\n +A small bird\.$/),
			side: '3 to go\nuntil 50',
			sideDim: ' ',
		});
		expect(response.footC).toContain('Dawn tomorrow: good');
		expect(response.footC).toContain('47 species');
		expect([response.art, response.strip].every((bmp) => brightest(bmp) > 9)).toBe(true);
		expect(response.meta).toMatchObject({ attribution: '(c) A. Birder', stale: false });
	});

	it.each([[0, 'Legendary'], [5, 'Rare'], [30, 'Uncommon'], [150, 'Common']])('badges %i records %s', async (n, chip) => {
		stubUpstreams({ nearby: n });
		expect((await compose()).info.split('\n')[0]).toBe(chip);
	});

	it('dims the pictures at night, not the logomark', async () => {
		const response = await compose({ dp: 'night' });
		expect(Math.max(...[response.art, response.strip].map(brightest))).toBeLessThanOrEqual(9);
		expect(brightest(response.logoL)).toBe(15);
	});

	it('does not repeat the scientific name when the fact is off, and drops the dawn verdict', async () => {
		const response = await compose({ p: 'today.fact:0|today.dawn:0' });
		expect(response).toMatchObject({ info: 'Very common', bodyC: expect.stringMatching(/^\n +Erithacus rubecula$/) });
		expect(response.footC).not.toContain('Dawn');
	});

	it('leaves the life list out until the phone has mirrored it', async () => {
		const response = await compose({ life: '' });
		expect(response).toMatchObject({ side: ' ', sideDim: ' ' });
		expect(response.footC).not.toContain('species');
		expect(brightest(response.strip)).toBe(0);
	});

	it('shows the silhouette and no credit when the photo fails', async () => {
		stubUpstreams({ down: ['photo'] });
		const response = await compose();
		expect(brightest(response.art)).toBeGreaterThan(0);
		expect(response.meta!.attribution).toBeNull();
	});

	it('stays within the Free plan subrequests on a cold cell', async () => {
		const fetch = stubUpstreams();
		const cache = (caches as unknown as { default: Cache }).default;
		const ops = [vi.spyOn(cache, 'match'), vi.spyOn(cache, 'put')];
		await compose({ lang: 'it' });
		const total = fetch.mock.calls.length + ops.reduce((sum, op) => sum + op.mock.calls.length, 0);
		// The worst case adds two radius retries and five more photo candidates (and their cache calls: none).
		expect(total).toBeLessThanOrEqual(50 - 7);
	});
});

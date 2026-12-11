import { beforeEach, describe, expect, it, vi } from 'vitest';
import { composeWidget } from '../../../../server/lib/widget';
import { brightest, env, life, stubUpstreams } from '../../../support/widget';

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

	it.each([[0.05, 'Rare'], [0.15, 'Uncommon'], [0.3, 'Common']])('badges %d as %s', async (p, chip) => {
		stubUpstreams({ probability: p });
		expect((await compose()).info.split('\n')[0]).toBe(chip);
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
		// The worst case adds five more photo candidates, two requests each (and their cache calls: none).
		expect(total).toBeLessThanOrEqual(50 - 10);
	});
});

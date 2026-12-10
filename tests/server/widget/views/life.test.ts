import { beforeEach, describe, expect, it, vi } from 'vitest';
import { composeWidget } from '../../../../server/lib/widget';
import type { Env } from '../../../../server/types';
import { brightest, expectValid, life, stubUpstreams } from '../../../support/widget';

const env = {} as Env;
const NOON = Date.parse('2026-12-10T11:00:00Z');
const compose = (blob = life(), query: Record<string, string> = {}, now = NOON) =>
	composeWidget(env, { view: 'life', cell: '45.5,9', tz: 'Europe/Rome', life: blob, ...query }, now);

beforeEach(() => {
	stubUpstreams();
});

describe('life view', () => {
	it('shows the milestone, the week, the latest species and the figures', async () => {
		const response = await compose();
		expectValid(response);
		expect(response).toMatchObject({
			name: '3 to go\nuntil 50 species',
			info: '\n+2 this week',
			bodyC: expect.stringMatching(/^\n +Latest: Erithacus rubecula$/),
			bodyE: expect.stringMatching(/^\n *Latest: Erithacus rubecula, Parus major, Turdus merula$/),
			side: '3 week streak\nkeep it going',
			sideDim: ' ',
		});
		expect(response.footC).toContain('640 points');
		expect(response.footC).toContain('47 species');
		expect([response.art, response.strip].every((bmp) => brightest(bmp) > 9)).toBe(true);
	});

	it('names the latest species in the language asked for, else by their scientific name', async () => {
		stubUpstreams({ names: { 'Erithacus rubecula': 'pettirosso', 'Turdus merula': 'Merlo' } });
		const response = await compose(life(), { lang: 'it' });
		expectValid(response);
		expect(response.bodyC.trim()).toBe('Latest: Pettirosso');
		expect(response.bodyE.trim()).toBe('Latest: Pettirosso, Parus major, Merlo');
	});

	it('finds another free photo, within the Free plan subrequests, when the defaults are reserved', async () => {
		const fetch = stubUpstreams({ unfreeDefaults: true });
		const cache = (caches as unknown as { default: Cache }).default;
		const ops = [vi.spyOn(cache, 'match'), vi.spyOn(cache, 'put')];
		await compose();
		const total = fetch.mock.calls.length + ops.reduce((sum, op) => sum + op.mock.calls.length, 0);
		expect(total).toBeLessThanOrEqual(50);
	});

	it.each([
		[0, 'Your first bird'],
		[1, '9 to go\nuntil 10 species'],
		[99, '1 to go\nuntil 100 species'],
		[100, '50 to go\nuntil 150 species'],
	])(
		'names the goal after %i species',
		async (count, headline) => {
			expect((await compose(life({ count }))).name).toBe(headline);
		},
	);

	it('counts past the last fixed milestone', async () => {
		expect((await compose(life({ count: 2345 }))).name).toBe('655 to go\nuntil 3000 species');
	});

	it('invites a new user', async () => {
		const response = await compose(life({ count: 0, species: [], streak: 0 }));
		expect(response.bodyC).toContain('Open Birdie and listen');
		expect(response.side).toBe(' ');
	});

	it('asks to open the app before anything was mirrored', async () => {
		expect((await compose('')).midC).toContain('No life list yet');
	});

	it('keeps the streak for one week only, and the new species for their own week', async () => {
		const nextWeek = await compose(life(), {}, Date.parse('2026-12-15T11:00:00Z'));
		expect(nextWeek).toMatchObject({ side: '3 week streak\nkeep it going', info: '\nWeek 51' });
		const later = await compose(life(), {}, Date.parse('2026-12-22T11:00:00Z'));
		expect(later).toMatchObject({ side: ' ', info: '\nWeek 52' });
	});

	it('can ring the week instead', async () => {
		expect((await compose(life(), { p: 'life.goal:week' })).name).toBe('2 of 7 days\nout this week');
	});

	it('dims at night', async () => {
		const response = await compose(life(), { dp: 'night' });
		expect(Math.max(...[response.art, response.strip].map(brightest))).toBeLessThanOrEqual(9);
	});
});

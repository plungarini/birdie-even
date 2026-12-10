import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadDawn, loadRarity, loadSpeciesPhoto } from '../../../../server/lib/widget/data';
import { stubCaches } from '../../../support/cache';
import { stubFetch } from '../../../support/fetch';

const env = { BIRDIE_CONTACT: 'ops@example.test' };
const cell = { lat: 45.5, lng: 9 };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

beforeEach(() => {
	vi.unstubAllGlobals();
	stubCaches();
});

describe('loadRarity', () => {
	it('tiers the 90 day count, sends the contact and asks once', async () => {
		const fetch = stubFetch([{ match: '/observations', reply: () => json({ total_results: 4 }) }]);
		expect(await loadRarity(env, 12, cell, '2026-12-10')).toEqual({ tier: 'rare', localCount90d: 4 });
		await loadRarity(env, 12, cell, '2026-12-10');
		expect(fetch).toHaveBeenCalledTimes(1);
		const [url, init] = fetch.mock.calls[0];
		expect(String(url)).toContain('d1=2026-09-11&per_page=0');
		expect(JSON.stringify(init?.headers)).toContain('mailto:ops@example.test');
	});

	it('answers null on failure and does not retry at once', async () => {
		const fetch = stubFetch([{ match: '/observations', reply: () => json({}, 429) }]);
		expect(await loadRarity(env, 12, cell, '2026-12-10')).toBeNull();
		expect(await loadRarity(env, 12, cell, '2026-12-10')).toBeNull();
		expect(fetch).toHaveBeenCalledTimes(1);
	});
});

describe('loadSpeciesPhoto', () => {
	const taxon = (license: string | null) => ({
		results: [
			{
				id: 7,
				name: 'Erithacus rubecula',
				default_photo: { medium_url: 'https://p.test/1/medium.jpg', license_code: license, attribution: 'me' },
			},
		],
	});

	it('returns the square photo when it is freely licensed', async () => {
		stubFetch([{ match: '/taxa', reply: () => json(taxon('cc-by')) }]);
		expect(await loadSpeciesPhoto(env, 'Erithacus rubecula')).toEqual({
			scientificName: 'Erithacus rubecula',
			taxonId: 7,
			commonName: null,
			photoUrl: 'https://p.test/1/square.jpg',
			attribution: 'me',
		});
	});

	const detail = (licenses: (string | null)[]) => ({
		results: [
			{
				taxon_photos: licenses.map((license_code, i) => ({
					photo: { medium_url: `https://p.test/other${i}/medium.jpg`, license_code, attribution: `p${i}` },
				})),
			},
		],
	});

	it('falls back to another freely licensed photo of the taxon', async () => {
		const fetch = stubFetch([
			{ match: '/taxa/7', reply: () => json(detail([null, 'cc-by-nc', 'cc0'])) },
			{ match: '/taxa?', reply: () => json(taxon(null)) },
		]);
		expect(await loadSpeciesPhoto(env, 'Erithacus rubecula', 'it')).toMatchObject({
			photoUrl: 'https://p.test/other1/square.jpg',
			attribution: 'p1',
		});
		await loadSpeciesPhoto(env, 'Erithacus rubecula', 'it');
		expect(fetch).toHaveBeenCalledTimes(2);
		expect(String(fetch.mock.calls[0][0])).toContain('locale=it');
	});

	it('keeps the id but no photo when none is freely licensed', async () => {
		stubFetch([
			{ match: '/taxa/7', reply: () => json(detail([null])) },
			{ match: '/taxa?', reply: () => json(taxon(null)) },
		]);
		expect(await loadSpeciesPhoto(env, 'Erithacus rubecula')).toMatchObject({ taxonId: 7, photoUrl: null });
	});

	it('answers null for an unknown name or a dead upstream', async () => {
		stubFetch([{ match: '/taxa', reply: () => json({ results: [] }) }]);
		expect(await loadSpeciesPhoto(env, 'Nobody atall')).toBeNull();
		stubFetch([]);
		expect(await loadSpeciesPhoto(env, 'Turdus merula')).toBeNull();
	});
});

describe('loadDawn', () => {
	const time = [1_777_600_800, 1_777_604_400];
	const hourly = {
		time,
		temperature_2m: [10, 11],
		weather_code: [1, 1],
		wind_speed_10m: [4, 5],
		precipitation: [0, 2],
		precipitation_probability: [null, 30],
	};

	it('shifts precipitation to its hour and adds sun times', async () => {
		const fetch = stubFetch([{ match: 'open-meteo', reply: () => json({ hourly }) }]);
		const dawn = (await loadDawn(env, cell, '2026-05-01', 'Europe/Rome'))!;
		expect(dawn.hours[0]).toMatchObject({ at: time[0] * 1000, precipitationMm: 2, rainChance: null });
		expect(dawn.sun!.sunrise).toBeLessThan(dawn.nextSun!.sunrise);
		await loadDawn(env, cell, '2026-05-01', 'Europe/Rome');
		expect(fetch).toHaveBeenCalledTimes(1);
		expect(String(fetch.mock.calls[0][0])).toContain('start_date=2026-05-01&end_date=2026-05-02');
	});

	it('answers null when the forecast fails', async () => {
		stubFetch([{ match: 'open-meteo', reply: () => json({}, 500) }]);
		expect(await loadDawn(env, cell, '2026-05-01', 'Europe/Rome')).toBeNull();
	});
});

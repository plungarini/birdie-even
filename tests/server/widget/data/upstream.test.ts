import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadDawn, loadSpeciesPhoto } from '../../../../server/lib/widget/data';
import { stubCaches } from '../../../support/cache';
import { stubFetch } from '../../../support/fetch';

const env = { BIRDIE_CONTACT: 'ops@example.test' };
const cell = { lat: 45.5, lng: 9 };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

beforeEach(() => {
	vi.unstubAllGlobals();
	stubCaches();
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
		const fetch = stubFetch([{ match: '/taxa', reply: () => json(taxon('cc-by')) }]);
		expect(await loadSpeciesPhoto(env, 'Erithacus rubecula')).toEqual({
			scientificName: 'Erithacus rubecula',
			taxonId: 7,
			commonName: null,
			photoUrl: 'https://p.test/1/square.jpg',
			attribution: 'me',
		});
		expect(JSON.stringify(fetch.mock.calls[0][1]?.headers)).toContain('mailto:ops@example.test');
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

	it('finds a renamed species by its older name', async () => {
		const [found] = taxon('cc0').results;
		const renamed = { ...found, name: 'Astur gentilis', matched_term: 'Accipiter gentilis' };
		stubFetch([{ match: '/taxa?', reply: () => json({ results: [renamed] }) }]);
		expect(await loadSpeciesPhoto(env, 'Accipiter gentilis')).toMatchObject({
			scientificName: 'Accipiter gentilis',
			taxonId: 7,
		});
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

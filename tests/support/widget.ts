// Fake upstreams for the widget: iNaturalist, Wikipedia, Open-Meteo and the photo, plus response checks.
import { readFileSync } from 'node:fs';
import { measureTextWrap } from '@evenrealities/pretext';
import { expect, vi } from 'vitest';
import { decodeGrey } from '../../server/lib/widget/raster';
import {
	encodeLifeBlob,
	IMAGE_SIZES,
	MAX_TEXT_BYTES,
	PARK_IMAGE_SIZE,
	TEXT_SLOTS,
	type LifeBlob,
	type TextField,
	type WidgetResponse,
} from '../../server/shared/widget';
import type { Env } from '../../server/types';
import { stubCaches } from './cache';
import { stubFetch, type FetchRoute } from './fetch';

export interface Weather {
	tempC: number;
	windKmh: number;
	code: number;
	rainMm: number;
	rainChance: number | null;
}

export interface Upstream {
	weather?: Partial<Weather>;
	commonName?: string;
	extract?: string;
	/** The area model's probability of the robin. */
	probability?: number;
	/** Common names the species search knows, by scientific name. */
	names?: Record<string, string>;
	/** The species search's default photos are all rights reserved. */
	unfreeDefaults?: boolean;
	/** Hosts that answer 500. */
	down?: ('inaturalist' | 'open-meteo' | 'photo' | 'species')[];
}

const json = (body: unknown) => new Response(JSON.stringify(body));
const robin = new Uint8Array(readFileSync(new URL('../fixtures/robin-75.jpg', import.meta.url)));
const photo = { medium_url: 'https://p.test/1/medium.jpg', license_code: 'cc-by', attribution: '(c) A. Birder' };
const slug = (name: string) => name.toLowerCase().replace(/\W+/g, '-');

function forecast(url: URL, weather: Weather) {
	const from = Date.parse(`${url.searchParams.get('start_date')}T00:00:00Z`) - 24 * 3_600_000;
	const time = Array.from({ length: 96 }, (_, i) => from / 1000 + i * 3600);
	const column = (value: number | null) => time.map(() => value);
	return {
		hourly: {
			time,
			temperature_2m: column(weather.tempC),
			weather_code: column(weather.code),
			wind_speed_10m: column(weather.windKmh),
			precipitation: column(weather.rainMm),
			precipitation_probability: column(weather.rainChance),
		},
	};
}

/** Fresh caches and upstreams; returns the fetch mock. */
export function stubUpstreams(options: Upstream = {}) {
	vi.unstubAllGlobals();
	stubCaches();
	return routes(options);
}

/** New upstreams over the caches as they are. */
export function routes(options: Upstream = {}) {
	const { weather, commonName = 'European Robin', extract, probability = 0.8, down = [] } = options;
	const sky: Weather = { tempC: 11, windKmh: 6, code: 1, rainMm: 0, rainChance: 20, ...weather };
	const failed = () => new Response('', { status: 500 });
	const taxon = { id: 7, name: 'Erithacus rubecula', default_photo: photo };
	const likely = [[taxon.name, commonName, probability]];
	const list: FetchRoute[] = [
		{ match: 'vps.test/species', reply: () => (down.includes('species') ? failed() : json(likely)) },
		{ match: 'p.test', reply: () => (down.includes('photo') ? failed() : new Response(robin)) },
		{ match: 'open-meteo', reply: (url) => (down.includes('open-meteo') ? failed() : json(forecast(url, sky))) },
		{ match: 'wikipedia', reply: () => json({ type: 'standard', extract: extract ?? 'A small bird.' }) },
		{ match: 'wikidata', reply: () => json({}) },
		{ match: /inaturalist|vps\.test\/inat\//, reply: (url) => (down.includes('inaturalist') ? failed() : inat(url)) },
	];
	function inat(url: URL): Response {
		const name = url.searchParams.get('q');
		if (name === null) {
			return json({ results: [{ ...taxon, preferred_common_name: commonName, taxon_photos: [{ photo }] }] });
		}
		const scientific = name.charAt(0).toUpperCase() + name.slice(1);
		const license = options.unfreeDefaults ? null : photo.license_code;
		const own = { ...photo, license_code: license, medium_url: `https://p.test/${slug(name)}/medium.jpg` };
		const preferred_common_name = options.names?.[scientific];
		return json({ results: [{ id: 9, name: scientific, preferred_common_name, default_photo: own }] });
	}
	return stubFetch(list);
}

/** A Worker with a BirdNET server, which the upstreams above stand in for. */
export const env = { BIRDNET_SERVER_URL: 'https://vps.test', BIRDNET_API_KEY: 'test-key' } as Env;

export const life = (patch: Partial<LifeBlob> = {}): string =>
	encodeLifeBlob({
		count: 47,
		streak: 3,
		lastWeek: '2026-W50',
		newThisWeek: 2,
		activeDays: ['2026-12-10', '2026-12-08'],
		species: ['Erithacus rubecula', 'Parus major', 'Turdus merula'],
		points: 640,
		bestStreak: 5,
		...patch,
	});

/** Every text fits its container line by line, every image has its container's size. */
export function expectValid(response: WidgetResponse): void {
	for (const [field, spec] of Object.entries(TEXT_SLOTS) as [TextField, (typeof TEXT_SLOTS)['name']][]) {
		const value = response[field];
		expect(value.length, field).toBeGreaterThan(0);
		expect(new TextEncoder().encode(value).length, field).toBeLessThanOrEqual(MAX_TEXT_BYTES);
		expect(measureTextWrap(value, spec.width).lineCount, `${field}: ${value}`).toBeLessThanOrEqual(spec.lines);
	}
	for (const [field, size] of Object.entries({ ...IMAGE_SIZES, park: PARK_IMAGE_SIZE })) {
		const { width, height, pixels } = decodeGrey(response[field as 'art']);
		expect([width, height], field).toEqual([size.width, size.height]);
		expect(Math.max(...pixels), field).toBeLessThanOrEqual(15);
	}
}

export const brightest = (bmp: string): number => Math.max(...decodeGrey(bmp).pixels);

import { cacheGet, cacheKey, cacheSet, CACHE_TTL, coordinatesQuantized, dateBucket } from './cache';
import { fetchViaRelay, type InatRelay } from './inat-fetch';
import { upstreamSignal } from './upstream';

import type {
	InatConservationStatus,
	InatEstablishmentMeans,
	InatObservation,
	InatObservations,
	InatTaxon,
} from '../shared/inat-types';

const INAT_BASE = 'https://api.inaturalist.org/v1';

function localeForInat(raw: string | null | undefined): string {
	if (!raw) return 'en';
	return raw.replace(/_/g, '-').split('-')[0] || 'en';
}

export type { InatConservationStatus, InatEstablishmentMeans, InatObservation };
export type InatTaxonResult = InatTaxon;
export type InatObservationsResult = InatObservations;

async function fetchJson<T>(url: string, relay?: InatRelay, abortSignal?: AbortSignal): Promise<T> {
	const res = await fetchViaRelay(url, { signal: upstreamSignal(abortSignal) }, relay);
	if (!res.ok) {
		throw new Error(`iNat ${res.status}: ${res.statusText}`);
	}
	return (await res.json()) as T;
}

export async function searchInatTaxonId(
	scientificName: string,
	relay?: InatRelay,
	abortSignal?: AbortSignal,
): Promise<number | null> {
	const key = cacheKey('inaturalist', 'taxon-search', scientificName);
	const cached = await cacheGet<{ id: number }>(key);
	if (cached) return cached.id;

	const url = `${INAT_BASE}/taxa?q=${encodeURIComponent(scientificName)}&rank=species&per_page=1`;
	try {
		const data = await fetchJson<{ results: Array<{ id: number; name: string }> }>(url, relay, abortSignal);
		const match = data.results.find(
			(r) => r.name.toLowerCase() === scientificName.toLowerCase(),
		);
		if (!match) {
			await cacheSet(key, null, CACHE_TTL.negative);
			return null;
		}
		await cacheSet(key, { id: match.id }, CACHE_TTL.inatTaxa);
		return match.id;
	} catch {
		return null;
	}
}

export async function fetchInatPlaceId(
	lat: number,
	lng: number,
	relay?: InatRelay,
	abortSignal?: AbortSignal,
): Promise<number | null> {
	const { latQ, lngQ } = coordinatesQuantized(lat, lng, 1.0);
	const key = cacheKey('inaturalist', 'place', String(latQ), String(lngQ));
	const cached = await cacheGet<{ id: number }>(key);
	if (cached) return cached.id;

	const buf = 0.5;
	const url =
		`${INAT_BASE}/places/nearby` +
		`?nelat=${lat + buf}&nelng=${lng + buf}&swlat=${lat - buf}&swlng=${lng - buf}`;
	try {
		const data = await fetchJson<{ results: { standard: Array<{ id: number; bbox_area: number }> } }>(
			url,
			relay,
			abortSignal,
		);
		const standard = data.results?.standard ?? [];
		if (!standard.length) return null;
		// Pick the smallest standard place that contains the point (most specific)
		const place = standard.slice().sort((a, b) => a.bbox_area - b.bbox_area)[0];
		await cacheSet(key, { id: place.id }, CACHE_TTL.inatTaxa);
		return place.id;
	} catch {
		return null;
	}
}

export async function fetchInatTaxon(
	inatTaxonId: number,
	locale: string | null | undefined,
	placeId: number | null,
	relay?: InatRelay,
	abortSignal?: AbortSignal,
): Promise<InatTaxonResult | null> {
	const resolvedLocale = localeForInat(locale);
	const key = cacheKey('inaturalist', 'taxa', String(inatTaxonId), resolvedLocale, String(placeId ?? 'global'));
	const cached = await cacheGet<InatTaxonResult>(key);
	if (cached) return cached;

	let url =
		`${INAT_BASE}/taxa/${inatTaxonId}` +
		`?locale=${encodeURIComponent(resolvedLocale)}`;
	if (placeId !== null) url += `&place_id=${placeId}`;

	try {
		const data = await fetchJson<{ results: InatTaxonResult[] }>(url, relay, abortSignal);
		const result = data.results[0] ?? null;
		await cacheSet(key, result, CACHE_TTL.inatTaxa);
		return result;
	} catch {
		return null;
	}
}

export async function fetchInatObservations(
	inatTaxonId: number,
	lat: number,
	lng: number,
	relay?: InatRelay,
	abortSignal?: AbortSignal,
): Promise<InatObservationsResult | null> {
	const { latQ, lngQ } = coordinatesQuantized(lat, lng);
	const bucket = dateBucket(CACHE_TTL.inatObservations);
	const key = cacheKey('inaturalist', 'observations', String(inatTaxonId), String(latQ), String(lngQ), bucket);

	const cached = await cacheGet<InatObservationsResult>(key);
	if (cached) return cached;

	const d90 = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
	const url =
		`${INAT_BASE}/observations?taxon_id=${inatTaxonId}` +
		`&lat=${lat}&lng=${lng}&radius=50` +
		`&d1=${d90}&per_page=50&order=desc&order_by=observed_on`;

	try {
		const data = await fetchJson<InatObservationsResult>(url, relay, abortSignal);
		await cacheSet(key, data, CACHE_TTL.inatObservations);
		return data;
	} catch {
		return null;
	}
}

export function computeDistanceKm(
	lat1: number,
	lng1: number,
	lat2: number,
	lng2: number,
): number {
	const R = 6371;
	const dLat = ((lat2 - lat1) * Math.PI) / 180;
	const dLng = ((lng2 - lng1) * Math.PI) / 180;
	const a =
		Math.sin(dLat / 2) ** 2 +
		Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
	const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
	return Math.round(R * c * 10) / 10;
}

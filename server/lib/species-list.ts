// The BirdNET area model's species for a place and week (GET /species on the BirdNET server).
import { snapToCell } from '../shared/botd';
import { DEFAULT_BOTD_CONFIG } from '../shared/botd-config';
import type { AreaSpecies } from '../shared/botd-mix';
import type { Env } from '../types';
import { cacheGet, cacheKey, cacheSet } from './cache';

export type SpeciesEnv = Partial<Pick<Env, 'BIRDNET_SERVER_URL' | 'BIRDNET_API_KEY'>>;

const TIMEOUT_MS = 6_000;
const LIST_TTL_S = 90 * 24 * 60 * 60; // the model is static
const FAILED_TTL_S = 5 * 60; // leave a struggling server alone
const MODEL = 'birdnet-2.4'; // in the key: change it with the model

const isRow = (row: unknown): row is AreaSpecies =>
	Array.isArray(row) && typeof row[0] === 'string' && typeof row[1] === 'string' && typeof row[2] === 'number';

// A broken cache only costs work.
async function readList(key: Request) {
	try {
		return await cacheGet<{ species: AreaSpecies[] | null }>(key);
	} catch {
		return null;
	}
}

async function writeList(key: Request, species: AreaSpecies[] | null, ttl: number): Promise<void> {
	try {
		await cacheSet(key, { species }, ttl);
	} catch (err) {
		console.warn('[birdie-proxy] species cache write failed', err instanceof Error ? err.message : err);
	}
}

/** `week` is BirdNET's 1..48. Cached per cell of about 55 km. Null when the list cannot be had. */
export async function loadSpeciesList(
	env: SpeciesEnv,
	place: { lat: number; lng: number },
	week: number,
): Promise<AreaSpecies[] | null> {
	const base = env.BIRDNET_SERVER_URL?.trim().replace(/\/+$/, '');
	if (!base || !env.BIRDNET_API_KEY) return null;
	const { lat, lng } = snapToCell(place.lat, place.lng, DEFAULT_BOTD_CONFIG);
	const key = cacheKey('species-list', MODEL, `${lat},${lng}`, String(week));
	const cached = await readList(key);
	if (cached) return cached.species;
	try {
		const res = await fetch(`${base}/species?lat=${lat}&lon=${lng}&week=${week}`, {
			headers: { 'X-API-Key': env.BIRDNET_API_KEY },
			signal: AbortSignal.timeout(TIMEOUT_MS),
		});
		if (!res.ok) throw new Error(`species ${res.status}`);
		const body: unknown = await res.json();
		if (!Array.isArray(body) || !body.every(isRow)) throw new Error('species answer is not a list');
		await writeList(key, body, LIST_TTL_S);
		return body;
	} catch (err) {
		console.warn('[birdie-proxy] species list failed', err instanceof Error ? err.message : err);
		await writeList(key, null, FAILED_TTL_S);
		return null;
	}
}

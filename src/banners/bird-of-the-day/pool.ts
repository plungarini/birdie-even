// The bird pool of an area and cycle, from iNaturalist species_counts, cached for the cycle.
import {
	buildPool,
	countsUrl,
	cycleOf,
	snapToCell,
	soundsUrl,
	wideEnough,
	type Cycle,
	type Pool,
	type SpeciesCounts,
} from '../../../server/shared/botd';
import { botdFingerprint, type BotdConfig } from '../../../server/shared/botd-config';
import { createSwrCache } from '../../net/swr-cache';
import type { Place } from '../../place';
import { fetchInat } from './inat';

const POOL_STORAGE_KEY = 'birdie.banners.pools.v4';
const POOL_TTL_MS = 35 * 24 * 60 * 60 * 1000;
const MAX_PERSISTED_POOLS = 1;

// Compact persisted form of a pool bird.
type PoolTuple = [number, string, string, number, number, number, string | null, string | null, string | null];

function isPool(value: unknown): value is Pool {
	const v = value as Pool | null;
	return !!v && Number.isFinite(v.radius) && Array.isArray(v.birds);
}

export const pools = createSwrCache<Pool>({
	storageKey: POOL_STORAGE_KEY,
	freshMs: POOL_TTL_MS,
	maxAgeMs: POOL_TTL_MS,
	maxEntries: 6,
	maxPersisted: MAX_PERSISTED_POOLS,
	isValid: isPool,
	encode: (pool) => ({
		radius: pool.radius,
		birds: pool.birds.map(
			(b): PoolTuple => [
				b.id,
				b.name,
				b.common,
				b.count,
				b.sounds,
				b.vocal,
				b.photo?.url ?? null,
				b.photo?.attribution ?? null,
				b.photo?.license ?? null,
			],
		),
	}),
	decode: (raw) => {
		const saved = raw as { radius: number; birds: PoolTuple[] };
		return {
			radius: saved.radius,
			birds: saved.birds.map(([id, name, common, count, sounds, vocal, url, attribution, license]) => ({
				id,
				name,
				common,
				count,
				sounds,
				vocal,
				photo: url && license ? { url, attribution, license } : null,
			})),
		};
	},
});

type PickPlace = Pick<Place, 'lat' | 'lng'>;

// All requests are required: a partial pool would be kept for the whole cycle.
async function fetchPool(place: PickPlace, cycle: Cycle, cfg: BotdConfig, signal: AbortSignal): Promise<Pool | null> {
	const cell = snapToCell(place.lat, place.lng, cfg);
	let radius = cfg.radiiKm[0];
	let all: SpeciesCounts | null = null;
	for (const km of cfg.radiiKm) {
		radius = km;
		all = await fetchInat<SpeciesCounts>(countsUrl(cell, cycle, km, cfg), signal);
		if (!all?.results || wideEnough(all, cfg)) break;
	}
	if (!all?.results) return null;
	const introduced = await fetchInat<SpeciesCounts>(countsUrl(cell, cycle, radius, cfg, true), signal);
	if (!introduced?.results) return null;
	const sounds = await fetchInat<SpeciesCounts>(soundsUrl(cell, cycle, cfg), signal);
	return sounds?.results ? buildPool(radius, all, introduced, sounds, cfg) : null;
}

// The key carries the config's fingerprint: a changed config never reuses a pool built by other rules.
export async function loadPool(place: Place, day: string, cfg: BotdConfig, signal: AbortSignal): Promise<Pool | null> {
	const cycle = cycleOf(day, cfg);
	const cell = snapToCell(place.lat, place.lng, cfg);
	const key = `${cell.lat},${cell.lng}|c${cycle.index}|${botdFingerprint(cfg)}`;
	const cached = pools.peek(key);
	if (cached) return cached;
	const pool = await fetchPool(place, cycle, cfg, signal);
	if (!pool || pool.birds.length === 0 || signal.aborted) return null;
	pools.set(key, pool);
	return pool;
}

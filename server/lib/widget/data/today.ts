// The Bird of the day as the widget shows it: the same pick as /bird-of-the-day, plus its rarity.
import { resolveBotdConfig } from '../../../shared/botd-config';
import { parseBotdEnv } from '../../../shared/botd-env';
import type { Env } from '../../../types';
import { DEFAULT_BOTD_VERSION, pickBirdOfTheDay, snapToCell, type Cell } from '../../bird-of-the-day';
import { userAgent } from '../../user-agent';
import { loadRarity, type Rarity } from './rarity';
import { loadSpeciesPhoto, squarePhotoUrl } from './species-photo';

export interface TodayData {
	scientificName: string;
	commonName: string;
	/** Already trimmed to a short fun fact. */
	fact: string | null;
	/** 75 px square. */
	photoUrl: string;
	attribution: string | null;
	rarity: Rarity | null;
}

async function pick(env: Env, place: Cell, date: string, lang: string) {
	const cfg = resolveBotdConfig(parseBotdEnv(env));
	const run = {
		cfg,
		version: env.BOTD_VERSION?.trim() || DEFAULT_BOTD_VERSION,
		userAgent: userAgent(env.BIRDIE_CONTACT),
	};
	const cell = snapToCell(place.lat, place.lng, cfg);
	const stats = { fetches: 0, cacheOps: 0, degraded: false, cached: false };
	try {
		const bird = await pickBirdOfTheDay(cell, date, /^[a-z]{2,3}$/.test(lang) ? lang : 'en', run, stats);
		return bird ? { bird, cell } : null;
	} catch (err) {
		console.warn('[birdie-proxy] widget botd failed', err instanceof Error ? err.message : err);
		return null;
	}
}

/** `date` is the user's local date. Null when there is no bird to show (upstream down or empty area). */
export async function loadToday(env: Env, place: Cell, date: string, lang: string): Promise<TodayData | null> {
	const found = await pick(env, place, date, lang);
	if (!found) return null;
	const { bird, cell } = found;
	const taxonId = bird.taxonId ?? (await loadSpeciesPhoto(env, bird.scientificName))?.taxonId;
	return {
		scientificName: bird.scientificName,
		commonName: bird.commonName,
		fact: bird.fact?.text ?? null,
		photoUrl: squarePhotoUrl(bird.photoUrl),
		attribution: bird.photoAttribution,
		rarity: taxonId === undefined ? null : await loadRarity(env, taxonId, cell, date),
	};
}

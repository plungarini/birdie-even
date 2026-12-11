// The Bird of the day as the widget shows it: the same pick as /bird-of-the-day, plus its rarity.
import type { Env } from '../../../types';
import { botdRun, pickBirdOfTheDay, snapToCell, type Cell } from '../../bird-of-the-day';
import { loadRarity, type Rarity } from '../../rarity';
import { squarePhotoUrl } from './species-photo';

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
	const run = botdRun(env);
	const cell = snapToCell(place.lat, place.lng, run.cfg);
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
	const rarityOf = await loadRarity(env, cell, date);
	return {
		scientificName: bird.scientificName,
		commonName: bird.commonName,
		fact: bird.fact?.text ?? null,
		photoUrl: squarePhotoUrl(bird.photoUrl),
		attribution: bird.photoAttribution,
		rarity: rarityOf?.(bird.scientificName) ?? null,
	};
}

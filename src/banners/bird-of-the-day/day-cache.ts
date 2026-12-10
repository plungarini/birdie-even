// Today's answers, kept 3 days, and the synchronous reads of them.
import { createSwrCache } from '../../net/swr-cache';
import { currentPlace, localDayKey, placeKey, type Place } from '../../place';
import type { BirdOfTheDay } from './types';

const DAY_STORAGE_KEY = 'birdie.banners.botd.v4';
const KEEP_DAYS = 3;

export function isBird(value: unknown): value is BirdOfTheDay {
	const v = value as BirdOfTheDay | null;
	return (
		!!v &&
		typeof v.day === 'string' &&
		typeof v.scientificName === 'string' &&
		typeof v.commonName === 'string' &&
		typeof v.photoUrl === 'string' &&
		typeof v.observationCount === 'number'
	);
}

// Keyed by day + place, so an answer never changes during its day.
export const days = createSwrCache<BirdOfTheDay>({
	storageKey: DAY_STORAGE_KEY,
	freshMs: KEEP_DAYS * 24 * 60 * 60 * 1000,
	maxAgeMs: KEEP_DAYS * 24 * 60 * 60 * 1000,
	maxEntries: KEEP_DAYS,
	maxPersisted: KEEP_DAYS,
	isValid: isBird,
});

export const subscribeBirdOfTheDay = days.subscribe;

export function dayCacheKey(day: string, place: Place): string {
	return `${day}|${placeKey(place)}`;
}

export function getCachedBirdOfTheDay(): BirdOfTheDay | null {
	const place = currentPlace();
	if (!place) return null;
	return days.peek(dayCacheKey(localDayKey(), place));
}

// For the banner: today's answer, else the latest older one for this place while today's loads.
export function peekBirdOfTheDay(): BirdOfTheDay | null {
	const place = currentPlace();
	if (!place) return null;
	return days.peek(dayCacheKey(localDayKey(), place)) ?? latestFor(place);
}

// Latest answer for this place and language, whatever its day.
export function latestFor(place: Place): BirdOfTheDay | null {
	const suffix = `|${placeKey(place)}`;
	let best: BirdOfTheDay | null = null;
	for (const [key, { value: bird }] of days.entries()) {
		if (key.endsWith(suffix) && (!best || bird.day > best.day)) best = bird;
	}
	return best;
}

// For the points module's `setBotdProvider`.
export function birdOfTheDayProvider(): { day: string; scientificName: string } | null {
	const bird = getCachedBirdOfTheDay();
	return bird ? { day: bird.day, scientificName: bird.scientificName } : null;
}

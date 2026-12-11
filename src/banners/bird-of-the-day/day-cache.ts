// Today's answers, kept 3 days, and the synchronous reads of them.
import { createSwrCache } from '../../net/swr-cache';
import { currentPlace, localDayKey, msUntilNextLocalMidnight, placeKey, type Place } from '../../place';
import type { BirdOfTheDay } from './types';

const DAY_STORAGE_KEY = 'birdie.banners.botd.v5';
const KEEP_DAYS = 3;

export function isBird(value: unknown): value is BirdOfTheDay {
	const v = value as BirdOfTheDay | null;
	return (
		!!v &&
		typeof v.day === 'string' &&
		typeof v.scientificName === 'string' &&
		typeof v.commonName === 'string' &&
		typeof v.photoUrl === 'string'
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

export function dayCacheKey(day: string, place: Place): string {
	return `${day}|${placeKey(place)}`;
}

export function getCachedBirdOfTheDay(): BirdOfTheDay | null {
	const place = currentPlace();
	if (!place) return null;
	return days.peek(dayCacheKey(localDayKey(), place));
}

// For the points module's `setBotdProvider`.
export function birdOfTheDayProvider(): { day: string; scientificName: string } | null {
	const bird = getCachedBirdOfTheDay();
	return bird ? { day: bird.day, scientificName: bird.scientificName } : null;
}

// Also fires at local midnight: yesterday's bird must leave the screen even if no new one arrives.
export function subscribeBirdOfTheDay(listener: () => void): () => void {
	const unsubscribe = days.subscribe(listener);
	let timer: ReturnType<typeof setTimeout>;
	const arm = () => {
		timer = setTimeout(
			() => {
				listener();
				arm();
			},
			Math.max(1_000, msUntilNextLocalMidnight() + 1_000),
		);
	};
	arm();
	return () => {
		clearTimeout(timer);
		unsubscribe();
	};
}

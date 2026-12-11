// Keeps today's bird current from app boot on: location, language, day change, foreground.
import { currentPlace, localDayKey, msUntilNextLocalMidnight, placeKey } from '../../place';
import { subscribePreferences } from '../../preferences';
import { getCachedBirdOfTheDay } from './day-cache';
import { ensureBirdOfTheDay } from './ensure';
import { hydrateBannerCache } from './hydrate';
import { cancelWorkerRetry } from './retries';

let stopUpdates: (() => void) | null = null;

// Call once at app boot. Hydrates the cache, ensures today's bird, and ensures again when the
// location or language changes or the local day rolls over. Returns a stop function.
export function startBirdOfTheDayUpdates(): () => void {
	if (stopUpdates) return stopUpdates;

	let lastKey = '';
	let lastDay = localDayKey();
	let midnightTimer: ReturnType<typeof setTimeout> | null = null;

	const refresh = () => {
		cancelWorkerRetry(); // a new day or place: start the back-off over
		lastDay = localDayKey();
		const place = currentPlace();
		lastKey = place ? placeKey(place) : '';
		void hydrateBannerCache().then(() => ensureBirdOfTheDay());
	};

	const scheduleMidnight = () => {
		midnightTimer = setTimeout(
			() => {
				refresh();
				scheduleMidnight();
			},
			Math.max(1_000, msUntilNextLocalMidnight() + 1_000),
		);
	};

	const unsubscribePrefs = subscribePreferences(() => {
		void hydrateBannerCache(); // the bridge may have become ready
		const place = currentPlace();
		const key = place ? placeKey(place) : '';
		if (key !== lastKey) refresh();
	});

	const onVisible = () => {
		if (document.visibilityState !== 'visible') return;
		if (localDayKey() !== lastDay) refresh();
		else if (!getCachedBirdOfTheDay()) void ensureBirdOfTheDay();
	};
	if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisible);

	refresh();
	scheduleMidnight();

	stopUpdates = () => {
		unsubscribePrefs();
		if (midnightTimer) clearTimeout(midnightTimer);
		cancelWorkerRetry();
		if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisible);
		stopUpdates = null;
	};
	return stopUpdates;
}

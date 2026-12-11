// Bird of the day for the Home banner. Nothing blocks Home, all lazy. The pick comes from the worker
// only (one bird per area and date, the same for everyone): there is no pick of the app's own and no
// earlier day's one, so until today's answer is here the banner is not shown. A failed request is
// tried again later (retries.ts). Answers go through the SWR cache (memory + bridge storage).
import { joinShared, type Shared } from '../../net/http';
import { currentPlace, localDayKey } from '../../place';
import { dayCacheKey, days, getCachedBirdOfTheDay } from './day-cache';
import { hydrateBannerCache } from './hydrate';
import { preloadPhoto } from './preload-photo';
import { previewPhotoUrl } from './preview-url';
import { cancelWorkerRetry, scheduleWorkerRetry } from './retries';
import type { BirdOfTheDay } from './types';
import { fetchWorkerPick } from './worker-pick';

const inflight = new Map<string, Shared<BirdOfTheDay | null>>();

// Never throws; null when there is no location or no pick for today yet. Concurrent calls share one
// request, which is cancelled when every caller has aborted.
export async function ensureBirdOfTheDay(signal?: AbortSignal): Promise<BirdOfTheDay | null> {
	const place = currentPlace();
	if (!place) return null;
	await hydrateBannerCache();
	if (signal?.aborted) return getCachedBirdOfTheDay();

	const day = localDayKey();
	const key = dayCacheKey(day, place);
	const hit = days.peek(key);
	if (hit) return hit;

	return joinShared<BirdOfTheDay | null>(
		inflight,
		key,
		async (sig) => {
			try {
				const picked = await fetchWorkerPick(place, day, sig);
				if (sig.aborted) return null;
				if (picked) {
					// The banner appears only once the first photo is ready too.
					await preloadPhoto(previewPhotoUrl(picked.photoUrl) ?? picked.photoUrl, sig);
					if (sig.aborted) return null;
					cancelWorkerRetry();
					days.set(key, picked);
					return picked;
				}
			} catch (err) {
				console.warn('[birdie] bird of the day failed', err);
			}
			scheduleWorkerRetry(ensureBirdOfTheDay);
			return null;
		},
		signal,
		() => null,
	);
}

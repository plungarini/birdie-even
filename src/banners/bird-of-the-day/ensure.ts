// Bird of the day for the Home banner. Nothing blocks Home, all lazy. The worker's pick comes
// first: one bird per area and date, the same for everyone. When it is unavailable, the app picks
// with the same rules (server/shared/botd) and asks the worker again later:
//   1. bird pool from iNaturalist species_counts, cached for the cycle (BotdConfig.cycleDays)
//   2. deterministic daily pick among vocal birds our classifier knows, no repeats in a cycle
//   3. photo with a free licence, fun fact from the Wikipedia summary
// Pools and answers go through the shared SWR cache (memory + bridge storage); answers keep 3 days.
import { joinShared, type Shared } from '../../net/http';
import { currentPlace, localDayKey } from '../../place';
import { dayCacheKey, days, getCachedBirdOfTheDay, latestFor } from './day-cache';
import { hydrateBannerCache } from './hydrate';
import { computeBirdOfTheDay } from './local-pick';
import {
	FACT_RETRY_MS,
	factRetries,
	retryFact,
	retryWorker,
	scheduleWorkerRetry,
	WORKER_RETRY_MS,
	workerTries,
} from './retries';
import type { BirdOfTheDay } from './types';
import { fetchWorkerPick } from './worker-pick';

const inflight = new Map<string, Shared<BirdOfTheDay | null>>();
const factInflight = new Map<string, Shared<BirdOfTheDay>>();
const workerInflight = new Map<string, Shared<BirdOfTheDay>>();

// Never throws; null when there is no location and nothing cached. Concurrent calls share one
// pipeline, which is cancelled when every caller has aborted. A failed refresh returns the
// latest older answer for this place instead.
export async function ensureBirdOfTheDay(signal?: AbortSignal): Promise<BirdOfTheDay | null> {
	const place = currentPlace();
	if (!place) return null;
	await hydrateBannerCache();
	if (signal?.aborted) return getCachedBirdOfTheDay() ?? latestFor(place);

	const now = new Date();
	const key = dayCacheKey(localDayKey(now), place);
	const hit = days.peek(key);
	if (hit?.source === 'local' && Date.now() - (workerTries.get(key) ?? 0) >= WORKER_RETRY_MS) {
		return joinShared<BirdOfTheDay>(
			workerInflight,
			key,
			(sig) => retryWorker(key, hit, place, sig, ensureBirdOfTheDay).catch(() => hit),
			signal,
			() => hit,
		);
	}
	if (hit) {
		const last = factRetries.get(key);
		if (last === undefined || Date.now() - last < FACT_RETRY_MS) return hit;
		// The fact failed earlier for a passing reason: try it again, quietly.
		return joinShared<BirdOfTheDay>(
			factInflight,
			key,
			(sig) => retryFact(key, hit, place.lang, sig).catch(() => hit),
			signal,
			() => hit,
		);
	}

	const stale = () => latestFor(place);
	return joinShared<BirdOfTheDay | null>(
		inflight,
		key,
		async (sig) => {
			try {
				const meta = { factIncomplete: false };
				workerTries.set(key, Date.now());
				const result =
					(await fetchWorkerPick(place, localDayKey(now), sig)) ??
					(await computeBirdOfTheDay(place, now, sig, meta));
				if (!result || sig.aborted) return stale();
				if (meta.factIncomplete) factRetries.set(key, Date.now());
				days.set(key, result);
				if (result.source === 'local') scheduleWorkerRetry(ensureBirdOfTheDay);
				return result;
			} catch (err) {
				console.warn('[birdie] bird of the day failed', err);
				return stale();
			}
		},
		signal,
		stale,
	);
}

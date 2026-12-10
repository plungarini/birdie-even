// Later second tries: a local pick asks the worker again, a missing fact is fetched again.
import type { Place } from '../../place';
import { days } from './day-cache';
import { fetchFact } from './fact';
import type { BirdOfTheDay } from './types';
import { fetchWorkerPick } from './worker-pick';

export const WORKER_RETRY_MS = 15 * 60 * 1000;
const WORKER_RETRY_TIMERS = 6; // then only when the app asks again

// A local pick is replaced as soon as the worker answers, so that everyone sees the same bird.
export const workerTries = new Map<string, number>();
let workerTimer: ReturnType<typeof setTimeout> | null = null;
let workerTimerRuns = 0;

// Days whose fact failed to load for a passing reason (rate limit, offline): key -> last attempt.
export const factRetries = new Map<string, number>();
export const FACT_RETRY_MS = 10 * 60 * 1000;

export function scheduleWorkerRetry(again: () => Promise<unknown>): void {
	if (workerTimer || workerTimerRuns >= WORKER_RETRY_TIMERS) return;
	workerTimer = setTimeout(() => {
		workerTimer = null;
		workerTimerRuns += 1;
		void again();
	}, WORKER_RETRY_MS + 1_000);
}

export function cancelWorkerRetry(): void {
	if (workerTimer) clearTimeout(workerTimer);
	workerTimer = null;
}

export async function retryWorker(
	key: string,
	local: BirdOfTheDay,
	place: Place,
	signal: AbortSignal,
	again: () => Promise<unknown>,
): Promise<BirdOfTheDay> {
	workerTries.set(key, Date.now());
	const picked = await fetchWorkerPick(place, local.day, signal);
	if (!picked || signal.aborted) {
		scheduleWorkerRetry(again);
		return local;
	}
	workerTimerRuns = 0;
	factRetries.delete(key);
	days.set(key, picked);
	return picked;
}

export async function retryFact(key: string, bird: BirdOfTheDay, lang: string, signal: AbortSignal): Promise<BirdOfTheDay> {
	factRetries.set(key, Date.now());
	const failures = { transient: false };
	const fact = await fetchFact(bird.scientificName, lang, signal, failures);
	if (signal.aborted) return bird;
	if (fact || !failures.transient) factRetries.delete(key);
	if (!fact) return bird;
	const updated = { ...bird, fact };
	days.set(key, updated);
	return updated;
}

// Small network helpers shared by the Home banners: a JSON GET with a 7 s timeout that
// never throws, and a de-duplicated in-flight request that can be cancelled once nobody waits for it.

const TIMEOUT_MS = 7_000;

// Counters for diagnostics (request count and decoded payload size).
export const netStats = { requests: 0, bytes: 0 };

// `failures.transient` is set when the request failed for a reason that may pass (not a 404),
// `failures.rateLimited` on HTTP 429.
export async function fetchJson<T>(
	url: string,
	signal?: AbortSignal,
	failures?: { transient: boolean; rateLimited?: boolean },
): Promise<T | null> {
	if (signal?.aborted) return null;
	const controller = new AbortController();
	const abort = () => controller.abort();
	const timer = setTimeout(abort, TIMEOUT_MS);
	signal?.addEventListener('abort', abort, { once: true });
	try {
		netStats.requests += 1;
		const res = await fetch(url, { signal: controller.signal });
		if (!res.ok) {
			// A missing wiki page is an expected answer, not worth a warning.
			if (res.status !== 404) {
				console.warn('[birdie] banner http', res.status, url);
				if (failures) failures.transient = true;
				if (failures && res.status === 429) failures.rateLimited = true;
			}
			return null;
		}
		const text = await res.text();
		netStats.bytes += text.length;
		return JSON.parse(text) as T;
	} catch (err) {
		if (!signal?.aborted) {
			console.warn('[birdie] banner fetch failed', url, err instanceof Error ? err.message : err);
			if (failures) failures.transient = true;
		}
		return null;
	} finally {
		clearTimeout(timer);
		signal?.removeEventListener('abort', abort);
	}
}

export interface Shared<T> {
	promise: Promise<T>;
	controller: AbortController;
	waiters: number;
}

// One request per key. Every caller counts as a waiter; a caller that aborts stops waiting
// (and gets `whenAborted()`), and the request itself is cancelled once nobody is left.
// `start` must never reject.
export function joinShared<T>(
	map: Map<string, Shared<T>>,
	key: string,
	start: (signal: AbortSignal) => Promise<T>,
	signal: AbortSignal | undefined,
	whenAborted: () => T,
): Promise<T> {
	let shared = map.get(key);
	if (!shared) {
		const controller = new AbortController();
		const created: Shared<T> = {
			controller,
			waiters: 0,
			promise: Promise.resolve(undefined as unknown as T),
		};
		created.promise = start(controller.signal).finally(() => {
			if (map.get(key) === created) map.delete(key);
		});
		map.set(key, created);
		shared = created;
	}
	const entry = shared;
	if (signal?.aborted) {
		if (entry.waiters === 0) {
			entry.controller.abort();
			if (map.get(key) === entry) map.delete(key);
		}
		return Promise.resolve(whenAborted());
	}
	entry.waiters += 1;
	if (!signal) return entry.promise;

	return new Promise<T>((resolve) => {
		let settled = false;
		const onAbort = () => {
			if (settled) return;
			settled = true;
			entry.waiters -= 1;
			if (entry.waiters <= 0) {
				entry.controller.abort();
				if (map.get(key) === entry) map.delete(key);
			}
			resolve(whenAborted());
		};
		signal.addEventListener('abort', onAbort, { once: true });
		void entry.promise.then((value) => {
			if (settled) return;
			settled = true;
			signal.removeEventListener('abort', onAbort);
			resolve(value);
		});
	});
}

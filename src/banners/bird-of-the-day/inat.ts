// iNaturalist requests of the local path, with a back-off on rate limits.
import { fetchJson } from '../../net/http';

const BACKOFF_BASE_MS = 15 * 60 * 1000;
const BACKOFF_MAX_MS = 6 * 60 * 60 * 1000;
let inatBlockedUntil = 0;
let inatRejections = 0;

// After HTTP 429 the local path stays quiet for a while, longer each time.
export async function fetchInat<T>(url: string, signal: AbortSignal): Promise<T | null> {
	if (Date.now() < inatBlockedUntil) return null;
	const failures = { transient: false, rateLimited: false };
	const data = await fetchJson<T>(url, signal, failures);
	if (data) inatRejections = 0;
	// Requests already in flight when the first 429 landed do not count again.
	else if (failures.rateLimited && Date.now() >= inatBlockedUntil) {
		inatRejections += 1;
		inatBlockedUntil = Date.now() + Math.min(BACKOFF_MAX_MS, BACKOFF_BASE_MS * 2 ** (inatRejections - 1));
	}
	return data;
}

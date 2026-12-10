// Bird detail cache: memory first, then the bridge storage so a cold start is fast too.
// - peekBirdDetail(): synchronous read, lets the popup open with content and no skeleton.
// - loadBirdDetail(): de-duplicates in-flight requests and revalidates stale entries.
// - prefetchBirdDetail(): warms the cache (data + hero image + first recording) off the hot path.
import { getJournalBridge, readJSON, writeJSON } from '../journal/storage';
import { fetchBirdDetail } from './bird-detail';
import type { BirdDetail, BirdDetailRequest } from './detail-types';

const STORAGE_KEY = 'birdie.detailCache.v1';
const FRESH_MS = 6 * 60 * 60 * 1000; // serve without revalidating
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // serve stale, but refresh in background
const MAX_ENTRIES = 30;
const MAX_PERSISTED = 15; // bridge storage is small; keep the newest only
const PERSIST_DEBOUNCE_MS = 1500;
const PARTIAL_FRESH_MS = 10 * 60 * 1000; // an upstream was missing: ask again soon

interface Entry {
	at: number;
	detail: BirdDetail;
}

const memory = new Map<string, Entry>();
const inflight = new Map<string, Promise<BirdDetail>>();
const warmedImages = new Set<string>();
let hydrated: Promise<void> | null = null;
let persistTimer: ReturnType<typeof setTimeout> | null = null;

// Position only changes what the worker adds (map, local rarity), so key coarsely.
function keyOf(req: BirdDetailRequest): string {
	const where =
		req.lat !== undefined && req.lng !== undefined ?
			`${req.lat.toFixed(1)},${req.lng.toFixed(1)}`
		:	'-';
	return `${req.scientificName.toLowerCase()}|${req.locale ?? 'en'}|${where}`;
}

// The worker answers 200 even when an upstream (iNaturalist, xeno-canto) failed or was rate
// limited; the matching stat is then null.
function isPartial(detail: BirdDetail): boolean {
	return detail.stats?.recordingsAvailable === null || detail.stats?.globalObservationsCount === null;
}

// Returns the detail kept: a partial answer never replaces a complete one.
function remember(key: string, detail: BirdDetail): BirdDetail {
	const previous = memory.get(key)?.detail;
	const partial = isPartial(detail);
	const kept = partial && previous && !isPartial(previous) ? previous : detail;
	memory.delete(key);
	memory.set(key, { at: partial ? Date.now() - FRESH_MS + PARTIAL_FRESH_MS : Date.now(), detail: kept });
	while (memory.size > MAX_ENTRIES) memory.delete(memory.keys().next().value as string);
	schedulePersist();
	return kept;
}

function schedulePersist(): void {
	if (persistTimer) clearTimeout(persistTimer);
	persistTimer = setTimeout(() => {
		persistTimer = null;
		if (!getJournalBridge()) return;
		// Read the saved entries back first, or this write would erase them.
		void hydrateBirdDetailCache().then(() =>
			writeJSON(STORAGE_KEY, Array.from(memory.entries()).slice(-MAX_PERSISTED)),
		);
	}, PERSIST_DEBOUNCE_MS);
}

// Call once the bridge is ready (safe to call repeatedly).
export function hydrateBirdDetailCache(): Promise<void> {
	if (hydrated) return hydrated;
	if (!getJournalBridge()) return Promise.resolve(); // retry once the bridge exists
	hydrated = (async () => {
		const saved = await readJSON<Array<[string, Entry]>>(STORAGE_KEY);
		if (!Array.isArray(saved)) return;
		const now = Date.now();
		for (const [key, entry] of saved) {
			if (!memory.has(key) && now - entry.at < MAX_AGE_MS) memory.set(key, entry);
		}
	})().catch((err) => {
		console.warn('[birdie] detail cache hydrate failed', err);
	});
	return hydrated;
}

export function peekBirdDetail(req: BirdDetailRequest): BirdDetail | null {
	const hit = memory.get(keyOf(req));
	return hit && Date.now() - hit.at < MAX_AGE_MS ? hit.detail : null;
}

function warmMedia(detail: BirdDetail): void {
	const urls = [detail.media.heroPhoto?.url, ...detail.media.gallery.slice(0, 3).map((p) => p.url)];
	for (const url of urls) {
		if (!url || warmedImages.has(url)) continue;
		warmedImages.add(url);
		const img = new Image();
		img.decoding = 'async';
		img.src = url;
	}
}

function request(req: BirdDetailRequest, signal?: AbortSignal): Promise<BirdDetail> {
	const key = keyOf(req);
	const existing = inflight.get(key);
	if (existing) return existing;
	// Not tied to one caller's signal: a closed popup should still fill the cache.
	const promise = fetchBirdDetail(req)
		.then((detail) => {
			const kept = remember(key, detail);
			warmMedia(kept);
			return kept;
		})
		.finally(() => inflight.delete(key));
	inflight.set(key, promise);
	void signal;
	return promise;
}

export interface LoadedDetail {
	detail: BirdDetail;
	fromCache: boolean;
}

// Cached entry (if any) is returned right away; stale entries refresh quietly via onRefresh.
export async function loadBirdDetail(
	req: BirdDetailRequest,
	signal: AbortSignal,
	onRefresh?: (detail: BirdDetail) => void,
): Promise<LoadedDetail> {
	await hydrateBirdDetailCache();
	const hit = memory.get(keyOf(req));
	if (hit && Date.now() - hit.at < MAX_AGE_MS) {
		warmMedia(hit.detail);
		if (Date.now() - hit.at >= FRESH_MS) {
			void request(req)
				.then((fresh) => {
					if (!signal.aborted) onRefresh?.(fresh);
				})
				.catch(() => {});
		}
		return { detail: hit.detail, fromCache: true };
	}
	const detail = await abortable(request(req), signal);
	return { detail, fromCache: false };
}

export function prefetchBirdDetail(req: BirdDetailRequest): void {
	void hydrateBirdDetailCache().then(() => {
		const hit = memory.get(keyOf(req));
		if (hit && Date.now() - hit.at < FRESH_MS) return;
		void request(req).catch(() => {});
	});
}

function abortable<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
	if (signal.aborted) return Promise.reject(new DOMException('Aborted', 'AbortError'));
	return new Promise<T>((resolve, reject) => {
		signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
		promise.then(resolve, reject);
	});
}

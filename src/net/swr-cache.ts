// Small TTL cache with stale-while-revalidate and in-flight de-duplication. Values live in memory
// (so a revisit renders synchronously) and the newest few are mirrored to the Even bridge storage,
// the only storage that survives a restart.
//   peek(key)  synchronous: the value if younger than `maxAgeMs`, fresh or not
//   load(key)  the cached value while younger than `freshMs`, else fetches; stale on failure
import { joinShared, type Shared } from './http';
import { readJSON, whenJournalBridge, writeJSON } from '../journal/storage';

const BRIDGE_WAIT_MS = 2_500;

export interface CacheEntry<T> {
	at: number;
	value: T;
}

export interface SwrCacheOptions<T> {
	storageKey: string;
	freshMs: number;
	maxAgeMs: number;
	maxEntries: number;
	maxPersisted: number;
	isValid: (value: unknown) => value is T;
	/** Optional compact persisted form. `isValid` checks the decoded value. */
	encode?: (value: T) => unknown;
	decode?: (raw: unknown) => unknown;
}

export interface SwrCache<T> {
	hydrate(): Promise<void>;
	subscribe(listener: () => void): () => void;
	peek(key: string): T | null;
	entry(key: string): CacheEntry<T> | null;
	entries(): Array<[string, CacheEntry<T>]>;
	set(key: string, value: T): void;
	load(
		key: string,
		fetcher: (signal: AbortSignal) => Promise<T | null>,
		signal?: AbortSignal,
	): Promise<T | null>;
}

export function createSwrCache<T>(options: SwrCacheOptions<T>): SwrCache<T> {
	const { storageKey, freshMs, maxAgeMs, maxEntries, maxPersisted, isValid, encode, decode } = options;
	let memory = new Map<string, CacheEntry<T>>();
	const inflight = new Map<string, Shared<T | null>>();
	const listeners = new Set<() => void>();
	let hydrating: Promise<void> | null = null;
	let hydrated = false;
	let dirty = false;

	const notify = () => {
		for (const listener of listeners) listener();
	};

	const alive = (entry: CacheEntry<T>) => Date.now() - entry.at < maxAgeMs;

	const trim = () => {
		while (memory.size > maxEntries) memory.delete(memory.keys().next().value as string);
	};

	// Never writes before the saved entries were read back: that would erase them.
	const persist = () => {
		if (!hydrated) {
			dirty = true;
			void hydrate();
			return;
		}
		dirty = false;
		const newest = Array.from(memory.entries())
			.slice(-maxPersisted)
			.map(([key, e]) => [key, { at: e.at, value: encode ? encode(e.value) : e.value }]);
		void writeJSON(storageKey, newest);
	};

	function hydrate(): Promise<void> {
		if (hydrating) return hydrating;
		hydrating = (async () => {
			if (!(await whenJournalBridge(BRIDGE_WAIT_MS))) {
				hydrating = null; // retry on the next call
				return;
			}
			const saved = await readJSON<Array<[string, CacheEntry<unknown>]>>(storageKey);
			const merged = new Map<string, CacheEntry<T>>();
			if (Array.isArray(saved)) {
				for (const item of saved) {
					const [key, e] = Array.isArray(item) ? item : [];
					if (typeof key !== 'string' || !e || typeof e.at !== 'number') continue;
					try {
						const value = decode ? decode(e.value) : e.value;
						if (!isValid(value)) continue;
						const entry = { at: e.at, value };
						if (alive(entry)) merged.set(key, entry);
					} catch {
						// A malformed record is simply dropped.
					}
				}
			}
			// Anything fetched meanwhile is newer than what was saved.
			for (const [key, e] of memory) {
				merged.delete(key);
				merged.set(key, e);
			}
			memory = merged;
			trim();
			hydrated = true;
			if (dirty) persist();
			notify();
		})().catch((err) => {
			console.warn('[birdie] cache hydrate failed', storageKey, err);
			hydrated = true;
		});
		return hydrating;
	}

	const peek = (key: string): T | null => {
		const e = memory.get(key);
		return e && alive(e) ? e.value : null;
	};

	const set = (key: string, value: T): void => {
		memory.delete(key);
		memory.set(key, { at: Date.now(), value });
		trim();
		persist();
		notify();
	};

	return {
		hydrate,
		peek,
		set,
		subscribe(listener) {
			listeners.add(listener);
			return () => listeners.delete(listener);
		},
		entry: (key) => memory.get(key) ?? null,
		entries: () => Array.from(memory.entries()),
		async load(key, fetcher, signal) {
			await hydrate();
			const hit = memory.get(key);
			if (hit && Date.now() - hit.at < freshMs) return hit.value;
			const stale = () => peek(key);
			if (signal?.aborted) return stale();
			return joinShared<T | null>(
				inflight,
				key,
				async (sig) => {
					try {
						const value = await fetcher(sig);
						if (value === null || sig.aborted) return stale();
						set(key, value);
						return value;
					} catch (err) {
						console.warn('[birdie] cache load failed', storageKey, err);
						return stale();
					}
				},
				signal,
				stale,
			);
		},
	};
}

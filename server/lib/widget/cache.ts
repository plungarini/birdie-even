// Widget cache keys and TTLs on top of lib/cache.ts. Nothing here throws: a broken cache only costs work.
import { cacheGet, cacheKey, cacheSet } from '../cache';
import type { Cell } from '../bird-of-the-day';
import type { WidgetViewId } from '../../shared/widget';

const DAY_S = 24 * 60 * 60;

export const WIDGET_TTL = {
	image: 30 * DAY_S,
	/** Anything keyed by local date: it outlives the longest local day. */
	day: 26 * 60 * 60,
	speciesPhoto: 7 * DAY_S,
	notFound: 60 * 60,
	forecast: 60 * 60,
	lastGood: 3 * DAY_S,
	failed: 5 * 60,
	rateLimited: 15 * 60,
} as const;

export const widgetKey = (...parts: string[]): Request => cacheKey('widget', 'v1', ...parts);

export const cellId = (cell: Cell): string => `${cell.lat},${cell.lng}`;

export const imageKey = (kind: string, id: string, size: string, maxLevel: number): Request =>
	widgetKey('img', kind, id, size, String(maxLevel));

/** The last good answer of a view, served when upstream fails. `variant` separates langs, prefs etc. */
export const lastGoodKey = (view: WidgetViewId, cell: Cell, variant = ''): Request =>
	widgetKey('last', view, cellId(cell), variant);

export async function readWidgetCache<T>(key: Request): Promise<T | null> {
	try {
		return await cacheGet<T>(key);
	} catch {
		return null;
	}
}

export async function writeWidgetCache(key: Request, value: unknown, ttl: number): Promise<void> {
	try {
		await cacheSet(key, value, ttl);
	} catch (err) {
		console.warn('[birdie-proxy] widget cache write failed', err instanceof Error ? err.message : err);
	}
}

export interface CacheTtls {
	found: number;
	/** For a `load` that answers null: upstream has nothing. */
	missing?: number;
}

/**
 * The cached value, else `load()`'s. A null answer and a failure (a throw) are remembered too, so that
 * polling widgets leave a struggling upstream alone. Never throws.
 */
export async function remember<T>(key: Request, ttl: CacheTtls, load: () => Promise<T | null>): Promise<T | null> {
	const hit = await readWidgetCache<{ value: T | null }>(key);
	if (hit) return hit.value;
	try {
		const value = await load();
		await writeWidgetCache(key, { value }, value === null ? (ttl.missing ?? WIDGET_TTL.notFound) : ttl.found);
		return value;
	} catch (err) {
		const limited = (err as { status?: number }).status === 429;
		console.warn('[birdie-proxy] widget upstream', err instanceof Error ? err.message : err);
		await writeWidgetCache(key, { value: null }, limited ? WIDGET_TTL.rateLimited : WIDGET_TTL.failed);
		return null;
	}
}

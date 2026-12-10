// Stale-while-error for upstream data. Only data that is the same for everyone in a cell goes through here:
// a composed response holds the user's own figures and must never be served to another request.
import { readWidgetCache, WIDGET_TTL, writeWidgetCache } from './cache';

export interface LastGood<T> {
	data: T | null;
	stale: boolean;
}

export async function withLastGood<T>(key: Request, load: () => Promise<T | null>): Promise<LastGood<T>> {
	let fresh: T | null = null;
	try {
		fresh = await load();
	} catch (err) {
		console.warn('[birdie-proxy] widget load failed', err instanceof Error ? err.message : err);
	}
	if (fresh !== null) {
		await writeWidgetCache(key, fresh, WIDGET_TTL.lastGood);
		return { data: fresh, stale: false };
	}
	const kept = await readWidgetCache<T>(key);
	return { data: kept, stale: kept !== null };
}

import { cacheGet, cacheKey, cacheSet, CACHE_TTL } from '../../cache';
import { upstreamSignal } from '../../upstream';
import { userAgent } from '../../user-agent';
import { encodeGrey } from '../raster';
import { renderPhoto, type PhotoSpec } from './photo';

const TTL = 60 * 60 * 24 * 30;

/** How many photos a request may still decode. One, on the Free plan's CPU limit. */
export interface DecodeBudget {
	left: number;
}

export const decodeBudget = (left = 1): DecodeBudget => ({ left });

interface Cached {
	/** Null: the photo could not be had; not worth retrying for a while. */
	bmp: string | null;
}

async function fetchAndRender(url: string, spec: PhotoSpec, contact?: string): Promise<string | null> {
	const response = await fetch(url, { headers: { 'User-Agent': userAgent(contact) }, signal: upstreamSignal() });
	if (response.status >= 500 || response.status === 429) throw new Error(`photo ${response.status}`);
	if (!response.ok) return null;
	const bytes = new Uint8Array(await response.arrayBuffer());
	try {
		return encodeGrey(renderPhoto(bytes, spec), spec.width, spec.height);
	} catch {
		return null;
	}
}

/**
 * The photo at `url` as a base64 BMP, from the cache or made now. Null when it cannot be had in this request
 * (bad file, upstream down, or the budget is spent): show the silhouette, the next poll tries again.
 * Never throws.
 */
export async function photoBmp(url: string, spec: PhotoSpec, budget: DecodeBudget, contact?: string): Promise<string | null> {
	const { width, height, side, radius, maxLevel } = spec;
	try {
		const key = cacheKey('widget-img-v1', url, [width, height, side, radius, maxLevel].join('x'));
		const hit = await cacheGet<Cached>(key);
		if (hit) return hit.bmp;
		if (budget.left <= 0) return null;
		budget.left--;
		const bmp = await fetchAndRender(url, spec, contact);
		await cacheSet(key, { bmp } satisfies Cached, bmp === null ? CACHE_TTL.negative : TTL);
		return bmp;
	} catch {
		return null;
	}
}

// The bird of the day's fun fact: the Wikipedia summary in the user's language, else in English.
import { trimFact } from '../shared/trim-fact';

const TIMEOUT_MS = 8_000;

export interface Fact {
	text: string;
	source: 'wikipedia';
	url?: string;
}

export interface FactStats {
	fetches: number;
	/** An optional upstream failed: cache the answer only briefly. */
	degraded: boolean;
}

// Null on failure; anything but "not found" marks the answer as degraded.
async function tryJson<T>(url: string, ua: string, stats: FactStats): Promise<T | null> {
	stats.fetches += 1;
	try {
		const headers = { 'User-Agent': ua, Accept: 'application/json' };
		const res = await fetch(url, { headers, signal: AbortSignal.timeout(TIMEOUT_MS) });
		if (res.ok) return (await res.json()) as T;
		if (res.status !== 404) throw new Error(`${res.status} ${url}`);
	} catch (err) {
		stats.degraded = true;
		console.warn('[birdie-proxy] botd upstream', err instanceof Error ? err.message : err);
	}
	return null;
}

interface WikiSummary {
	type?: string;
	extract?: string;
	wikibase_item?: string;
	content_urls?: { mobile?: { page?: string }; desktop?: { page?: string } };
}

async function summary(lang: string, title: string, ua: string, stats: FactStats): Promise<WikiSummary | null> {
	const data = await tryJson<WikiSummary>(
		`https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, '_'))}`,
		ua,
		stats,
	);
	return data?.type === 'standard' && data.extract?.trim() ? data : null;
}

export async function fetchFact(name: string, lang: string, ua: string, stats: FactStats): Promise<Fact | null> {
	let page = await summary(lang, name, ua, stats);
	if (!page && lang !== 'en') {
		const english = await summary('en', name, ua, stats);
		const qid = english?.wikibase_item;
		if (qid) {
			const data = await tryJson<{
				entities?: Record<string, { sitelinks?: Record<string, { title?: string }> }>;
			}>(
				`https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${encodeURIComponent(qid)}` +
					`&props=sitelinks&sitefilter=${lang}wiki&format=json`,
				ua,
				stats,
			);
			const title = data?.entities?.[qid]?.sitelinks?.[`${lang}wiki`]?.title;
			if (title) page = await summary(lang, title, ua, stats);
		}
		page ??= english;
	}
	const text = page?.extract ? trimFact(page.extract) : '';
	if (!text) return null;
	return { text, source: 'wikipedia', url: page?.content_urls?.mobile?.page ?? page?.content_urls?.desktop?.page };
}

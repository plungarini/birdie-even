// The fun fact: the Wikipedia summary, in the user's language when there is one.
import { trimFact } from '../../../server/shared/trim-fact';
import { fetchJson } from '../../net/http';
import type { BirdOfTheDayFact } from './types';

interface WikiSummary {
	type?: string;
	title?: string;
	extract?: string;
	wikibase_item?: string;
	content_urls?: { mobile?: { page?: string }; desktop?: { page?: string } };
}

interface WikiPage {
	extract: string;
	url?: string;
	title: string;
	wikibaseItem?: string;
}

async function fetchWikiSummary(
	lang: string,
	title: string,
	signal: AbortSignal,
	failures: { transient: boolean },
): Promise<WikiPage | null> {
	const data = await fetchJson<WikiSummary>(
		`https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, '_'))}`,
		signal,
		failures,
	);
	if (!data || data.type !== 'standard' || !data.extract?.trim()) return null;
	return {
		extract: data.extract,
		url: data.content_urls?.mobile?.page ?? data.content_urls?.desktop?.page,
		title: data.title ?? title,
		wikibaseItem: data.wikibase_item,
	};
}

async function localTitleFromWikidata(
	qid: string,
	lang: string,
	signal: AbortSignal,
	failures: { transient: boolean },
): Promise<string | null> {
	const data = await fetchJson<{
		entities?: Record<string, { sitelinks?: Record<string, { title?: string }> }>;
	}>(
		`https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${encodeURIComponent(qid)}` +
			`&props=sitelinks&sitefilter=${lang}wiki&format=json&origin=*`,
		signal,
		failures,
	);
	return data?.entities?.[qid]?.sitelinks?.[`${lang}wiki`]?.title ?? null;
}

// `failures.transient` tells the caller a null fact may only be a failed request.
export async function fetchFact(
	scientificName: string,
	lang: string,
	signal: AbortSignal,
	failures: { transient: boolean },
): Promise<BirdOfTheDayFact | null> {
	const toFact = (page: WikiPage): BirdOfTheDayFact | null => {
		const text = trimFact(page.extract);
		return text ? { text, source: 'wikipedia', url: page.url } : null;
	};

	const local = await fetchWikiSummary(lang, scientificName, signal, failures);
	if (local) return toFact(local);
	if (lang === 'en' || signal.aborted) return null;

	// No page under the scientific name in this language: English page -> Wikidata -> local title.
	const english = await fetchWikiSummary('en', scientificName, signal, failures);
	if (!english) return null;
	if (english.wikibaseItem) {
		const title = await localTitleFromWikidata(english.wikibaseItem, lang, signal, failures);
		const translated = title ? await fetchWikiSummary(lang, title, signal, failures) : null;
		if (translated) return toFact(translated);
	}
	return toFact(english);
}

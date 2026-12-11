// Scientific name to iNaturalist taxon: its common name and a freely licensed photo. Not per user.
import { freePhoto, INAT_BASE, type InatPhoto, type Photo, type TaxonResponse } from '../shared/botd';
import type { BotdConfig } from '../shared/botd-config';
import { fetchJson, type ContactEnv } from './fetch-json';

export interface TaxonMatch {
	taxonId: number;
	/** In the language asked for, when iNaturalist has one. */
	commonName: string | null;
	/** Medium size. Null when none of the species' photos is freely licensed. */
	photo: Photo | null;
}

interface TaxaSearch {
	results: Array<{
		id: number;
		name: string;
		/** What the search matched: the older name of a renamed species. */
		matched_term?: string;
		preferred_common_name?: string;
		default_photo?: InatPhoto | null;
	}>;
}

// The search only carries the default photo; the taxon's others cost one more request.
async function otherPhoto(env: ContactEnv, taxonId: number, lang: string, cfg: BotdConfig): Promise<Photo | null> {
	const url = `${INAT_BASE}/taxa/${taxonId}?locale=${lang}`;
	const taxon = (await fetchJson<TaxonResponse>(url, env)).results?.[0];
	for (const item of taxon?.taxon_photos ?? []) {
		const photo = freePhoto(item.photo, cfg);
		if (photo) return photo;
	}
	return null;
}

/** Null when iNaturalist has no species of that name. Throws when it cannot be reached. */
export async function findTaxon(
	env: ContactEnv,
	scientificName: string,
	lang: string,
	cfg: BotdConfig,
): Promise<TaxonMatch | null> {
	const wanted = scientificName.trim().toLowerCase();
	const url = `${INAT_BASE}/taxa?q=${encodeURIComponent(wanted)}&rank=species&per_page=5&locale=${lang}`;
	const { results } = await fetchJson<TaxaSearch>(url, env);
	const match =
		results.find((r) => r.name.toLowerCase() === wanted) ??
		results.find((r) => r.matched_term?.toLowerCase() === wanted);
	if (!match) return null;
	const photo = freePhoto(match.default_photo, cfg) ?? (await otherPhoto(env, match.id, lang, cfg));
	return { taxonId: match.id, commonName: match.preferred_common_name ?? null, photo };
}

// Scientific name to iNaturalist taxon id, common name and a freely licensed photo (75 px square). Not per user.
import { DEFAULT_BOTD_CONFIG } from '../../../shared/botd-config';
import { freePhoto, INAT_BASE, type InatPhoto, type Photo, type TaxonResponse } from '../../../shared/botd';
import { remember, widgetKey, WIDGET_TTL } from '../cache';
import { fetchJson, type ContactEnv } from './fetch-json';

export interface SpeciesPhoto {
	scientificName: string;
	taxonId: number;
	/** In the language asked for, when iNaturalist has one. */
	commonName: string | null;
	/** Null when none of the species' photos is freely licensed. */
	photoUrl: string | null;
	attribution: string | null;
}

/** iNaturalist serves every size under the same path. */
export const squarePhotoUrl = (url: string): string => url.replace('/medium.', '/square.');

interface TaxaSearch {
	results: Array<{ id: number; name: string; preferred_common_name?: string; default_photo?: InatPhoto | null }>;
}

// The search only carries the default photo; the taxon's others cost one more request.
async function otherPhoto(env: ContactEnv, taxonId: number, lang: string): Promise<Photo | null> {
	const url = `${INAT_BASE}/taxa/${taxonId}?locale=${lang}`;
	const taxon = (await fetchJson<TaxonResponse>(url, env)).results?.[0];
	for (const item of taxon?.taxon_photos ?? []) {
		const photo = freePhoto(item.photo, DEFAULT_BOTD_CONFIG);
		if (photo) return photo;
	}
	return null;
}

export async function loadSpeciesPhoto(
	env: ContactEnv,
	scientificName: string,
	lang = 'en',
): Promise<SpeciesPhoto | null> {
	const wanted = scientificName.trim().toLowerCase();
	if (!wanted) return null;
	const key = widgetKey('species-v2', wanted, lang);
	return remember<SpeciesPhoto>(key, { found: WIDGET_TTL.speciesPhoto }, async () => {
		const url = `${INAT_BASE}/taxa?q=${encodeURIComponent(wanted)}&rank=species&per_page=1&locale=${lang}`;
		const match = (await fetchJson<TaxaSearch>(url, env)).results.find((r) => r.name.toLowerCase() === wanted);
		if (!match) return null;
		const photo = freePhoto(match.default_photo, DEFAULT_BOTD_CONFIG) ?? (await otherPhoto(env, match.id, lang));
		return {
			scientificName: match.name,
			taxonId: match.id,
			commonName: match.preferred_common_name ?? null,
			photoUrl: photo ? squarePhotoUrl(photo.url) : null,
			attribution: photo?.attribution ?? null,
		};
	});
}

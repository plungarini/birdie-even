// A species as the widget shows it: its name in the user's language and a 75 px square photo.
import { DEFAULT_BOTD_CONFIG } from '../../../shared/botd-config';
import type { ContactEnv } from '../../fetch-json';
import { findTaxon } from '../../species-photo';
import { remember, widgetKey, WIDGET_TTL } from '../cache';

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

export async function loadSpeciesPhoto(
	env: ContactEnv,
	scientificName: string,
	lang = 'en',
): Promise<SpeciesPhoto | null> {
	const name = scientificName.trim();
	if (!name) return null;
	const key = widgetKey('species-v3', name.toLowerCase(), lang);
	return remember<SpeciesPhoto>(key, { found: WIDGET_TTL.speciesPhoto }, async () => {
		const match = await findTaxon(env, name, lang, DEFAULT_BOTD_CONFIG);
		return (
			match && {
				scientificName: name,
				taxonId: match.taxonId,
				commonName: match.commonName,
				photoUrl: match.photo ? squarePhotoUrl(match.photo.url) : null,
				attribution: match.photo?.attribution ?? null,
			}
		);
	});
}

import type { InatData } from './shared/inat-types';

import type { RecipientsBinding } from './lib/notify/store';

export type Env = {
	BIRDNET_API_KEY: string;
	BIRDNET_SERVER_URL: string;
	ALLOWED_ORIGIN: string;
	EBIRD_API_TOKEN: string;
	XENO_CANTO_API_KEY: string;
	/** Optional contact address, added to the User-Agent sent upstream. */
	BIRDIE_CONTACT?: string;
	/** Opted-in notification recipients. Absent in local dev and tests: notifications are then off. */
	RECIPIENTS?: RecipientsBinding;
	/** Bird of the day tuning, all optional (defaults in shared/botd-config.ts). Strings: see wrangler.toml. */
	BOTD_VERSION?: string;
	BOTD_CYCLE_DAYS?: string;
	BOTD_RADII_KM?: string;
	BOTD_SOUND_RADIUS_KM?: string;
	BOTD_CELL_DEG?: string;
	BOTD_WANTED_LISTENABLE?: string;
	BOTD_MIN_COUNT?: string;
	BOTD_MIN_VOCAL?: string;
	BOTD_DEFAULT_VOCAL?: string;
	BOTD_FINDABLE_SHARE?: string;
	BOTD_EVERYDAY_SHARE?: string;
	BOTD_EVERYDAY_WEIGHT?: string;
	BOTD_SOUNDLESS_WEIGHT?: string;
	BOTD_MAX_PHOTO_TRIES?: string;
	BOTD_SPECIES_PER_PAGE?: string;
	BOTD_INTRODUCED_PER_PAGE?: string;
	BOTD_FREE_LICENSES?: string;
};

export type RarityTier = 'legendary' | 'rare' | 'uncommon' | 'common' | 'very_common';

export type IucnStatus = 'LC' | 'NT' | 'VU' | 'EN' | 'CR' | 'EW' | 'EX' | 'DD';

export interface BirdDetailRequest {
	scientificName: string;
	locale?: string;
	lat?: number;
	lng?: number;
	/** iNaturalist results fetched by the app; anything missing is fetched here. */
	inat?: InatData;
}

export interface BirdDetailResponse {
	identity: {
		inatTaxonId: number;
		gbifTaxonKey: number;
		scientificName: string;
		commonName: string | null;
		family: string | null;
		order: string | null;
		class: string | null;
	};

	media: {
		heroPhoto: {
			url: string;
			attribution: string;
			license: string;
		} | null;
		gallery: Array<{ url: string; largeUrl: string; attribution: string; license: string }>;
	};

	description: {
		taglineShort: string | null;
		descriptionLong: string | null;
		descriptionIsFallback: boolean;
		wikipediaUrl: string | null;
	};

	conservation: {
		iucnStatus: IucnStatus | null;
		iucnInfo: {
			code: IucnStatus;
			severityIndex: number;
			label: string;
			blurb: string | null;
			redListUrl: string | null;
		} | null;
		native: boolean | null;
		introduced: boolean | null;
		endemic: boolean | null;
		threatened: boolean | null;
	};

	stats: {
		globalObservationsCount: number | null;
		recordingsAvailable: number | null;
	};

	recordings: Array<{
		id: string;
		audioUrl: string;
		types: string[];
		lengthSeconds: number | null;
		country: string | null;
		location: string | null;
		recordist: string;
		license: string;
		date: string | null;
	}>;

	rarity: {
		tier: RarityTier;
		localCount90d: number;
		lastSeenNearby: {
			date: string;
			placeName: string | null;
			distanceKm: number;
		} | null;
	} | null;

	map: {
		globalTileUrlTemplate: string;
		nearbyPins: Array<{
			lat: number;
			lng: number;
			date: string;
			placeName: string | null;
			photoUrl: string | null;
		}>;
	} | null;
}

export interface TaxonomyInfo {
	scientific_name: string;
	common_name: string;
	species_code: string;
	category: string;
	taxon_order: number;
	com_name_codes: string;
	sci_name_codes: string;
	banding_codes: string;
	order: string;
	family_com_name: string;
	family_sci_name: string;
	report_as: string;
	extinct: boolean;
	extinct_year: number | null;
	family_code: string;
}

export interface EnrichedSpecies {
	image_url: string;
	taxonomy: TaxonomyInfo | null;
}

export interface EnrichRequestBody {
	species?: unknown;
	locale?: unknown;
}

export interface EnrichResponse {
	locale?: string;
	results: Record<string, EnrichedSpecies>;
	errors?: Record<string, string>;
}

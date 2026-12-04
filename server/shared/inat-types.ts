// Subset of the iNaturalist API shared by the app (which fetches it) and the worker.
export interface InatConservationStatus {
	place_id: number | null;
	status: string;
	authority?: string;
	iucn?: number;
	url?: string;
}

export interface InatEstablishmentMeans {
	establishment_means: 'native' | 'introduced' | 'endemic' | string;
	place?: { id: number; name?: string };
}

export interface InatTaxon {
	id: number;
	name: string;
	preferred_common_name: string | null;
	default_photo: { medium_url: string; original_url: string; attribution: string; license_code: string } | null;
	taxon_photos: Array<{ photo: { url: string; attribution: string; license_code: string } }>;
	observations_count: number;
	wikipedia_summary: string | null;
	ancestors: Array<{ rank: string; name: string }>;
	conservation_status: InatConservationStatus | null;
	conservation_statuses: InatConservationStatus[] | null;
	establishment_means: InatEstablishmentMeans | null;
}

export interface InatObservation {
	id: number;
	geojson: { coordinates: [number, number] } | null;
	observed_on: string | null;
	place_guess: string | null;
	photos: Array<{ url: string }>;
}

export interface InatObservations {
	results: InatObservation[];
	total_results: number;
}

export interface InatData {
	taxonId: number;
	taxon: InatTaxon | null;
	observations: InatObservations | null;
}

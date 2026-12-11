// Bird of the day: what the Worker and the app share. The days themselves are planned by botd-mix.
// Pure code, no I/O and no storage.
import type { BotdConfig } from './botd-config';

export const INAT_BASE = 'https://api.inaturalist.org/v1';

export interface Cell {
	lat: number;
	lng: number;
}

export interface Photo {
	url: string;
	attribution: string | null;
	license: string;
}

export interface InatPhoto {
	medium_url?: string;
	url?: string;
	attribution?: string;
	license_code?: string | null;
}

export interface TaxonResponse {
	results?: Array<{
		preferred_common_name?: string;
		taxon_photos?: Array<{ photo?: InatPhoto }>;
	}>;
}

export function snapToCell(lat: number, lng: number, cfg: BotdConfig): Cell {
	const snap = (v: number) => Math.round(v / cfg.cellDeg) * cfg.cellDeg || 0;
	return { lat: snap(lat), lng: snap(lng) };
}

// A photo is usable when its licence allows reuse and we can credit it as the licence asks.
export function freePhoto(photo: InatPhoto | null | undefined, cfg: BotdConfig): Photo | null {
	const license = photo?.license_code?.toLowerCase();
	const url = photo?.medium_url ?? photo?.url?.replace('/square.', '/medium.');
	if (!url || !license || !cfg.freeLicenses.includes(license)) return null;
	const attribution = photo?.attribution || null;
	if (!attribution && license !== 'cc0' && license !== 'pd') return null;
	return { url, attribution, license };
}

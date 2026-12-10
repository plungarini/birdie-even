// iNaturalist is queried from the phone: it answers HTTP 429 to the shared
// addresses Cloudflare Workers call from. The raw results are posted to the
// worker, which still builds the bird detail response from them.
import { resolveSupportedLocale } from '../locale';
import type { InatData, InatObservations, InatTaxon } from '../../server/shared/inat-types';
import { tierFromCount } from '../../server/shared/rarity';
import type { EnrichedDetection } from './types';

const INAT_BASE = 'https://api.inaturalist.org/v1';
const TIMEOUT_MS = 7_000;
const OBSERVATION_WINDOW_MS = 90 * 24 * 60 * 60 * 1000;
const RARITY_WAIT_MS = 2_500;
const RARITY_TTL_MS = 60 * 60 * 1000;
const RARITY_RETRY_MS = 5 * 60 * 1000;

type Position = { lat: number; lng: number };
type Rarity = NonNullable<EnrichedDetection['rarity']>;

async function getJson<T>(path: string, signal: AbortSignal): Promise<T | null> {
	try {
		const res = await fetch(`${INAT_BASE}${path}`, { signal });
		if (!res.ok) {
			console.warn('[birdie] iNaturalist http', res.status, path);
			return null;
		}
		return (await res.json()) as T;
	} catch (err) {
		console.warn('[birdie] iNaturalist fetch failed', path, err instanceof Error ? err.message : err);
		return null;
	}
}

async function findTaxonId(scientificName: string, signal: AbortSignal): Promise<number | null> {
	const search = await getJson<{ results: Array<{ id: number; name: string }> }>(
		`/taxa?q=${encodeURIComponent(scientificName)}&rank=species&per_page=1`,
		signal,
	);
	const match = search?.results.find((r) => r.name.toLowerCase() === scientificName.toLowerCase());
	return match?.id ?? null;
}

// Observations of a species within 50 km over the last 90 days.
function observationsPath(taxonId: number, { lat, lng }: Position): string {
	const since = new Date(Date.now() - OBSERVATION_WINDOW_MS).toISOString().split('T')[0];
	return `/observations?taxon_id=${taxonId}&lat=${lat}&lng=${lng}&radius=50&d1=${since}`;
}

async function lookUpRarity(scientificName: string, at: Position): Promise<Rarity | null> {
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
	try {
		const taxonId = await findTaxonId(scientificName, controller.signal);
		if (!taxonId) return null;
		const data = await getJson<{ total_results: number }>(
			`${observationsPath(taxonId, at)}&per_page=0`,
			controller.signal,
		);
		return data && { tier: tierFromCount(data.total_results), localCount90d: data.total_results };
	} finally {
		clearTimeout(timer);
	}
}

// The same species keeps being heard, so remember each answer for an hour.
// Failed lookups are tried again after a few minutes, not on every clip (rate limits).
const rarityCache = new Map<string, { at: number; result: Promise<Rarity | null> }>();

function cachedRarity(scientificName: string, at: Position): Promise<Rarity | null> {
	const key = `${scientificName}|${at.lat.toFixed(1)}|${at.lng.toFixed(1)}`;
	const hit = rarityCache.get(key);
	if (hit && Date.now() - hit.at < RARITY_TTL_MS) return hit.result;
	const result = lookUpRarity(scientificName, at);
	rarityCache.set(key, { at: Date.now(), result });
	void result.then((value) => {
		if (!value) rarityCache.set(key, { at: Date.now() - RARITY_TTL_MS + RARITY_RETRY_MS, result });
	});
	return result;
}

// Fills in rarity the worker could not get. Waits only briefly so listening is not
// held up; a slower lookup lands in the cache for the next detection.
export async function attachRarity(detections: EnrichedDetection[], at: Position): Promise<void> {
	let open = true;
	const lookups = detections
		.filter((d) => !d.rarity)
		.map(async (d) => {
			const rarity = await cachedRarity(d.scientific_name, at);
			if (open && rarity) d.rarity = rarity;
		});
	if (lookups.length === 0) return;
	let timer: ReturnType<typeof setTimeout> | undefined;
	await Promise.race([
		Promise.all(lookups),
		new Promise((resolve) => {
			timer = setTimeout(resolve, RARITY_WAIT_MS);
		}),
	]);
	open = false;
	clearTimeout(timer);
}

// Never throws: whatever is missing here, the worker tries to fetch itself.
export async function fetchInatData(
	scientificName: string,
	locale: string,
	position: Position | null,
	signal?: AbortSignal,
): Promise<InatData | undefined> {
	const controller = new AbortController();
	const abort = () => controller.abort();
	const timer = setTimeout(abort, TIMEOUT_MS);
	signal?.addEventListener('abort', abort, { once: true });

	const get = <T>(path: string) => getJson<T>(path, controller.signal);

	try {
		const [taxonId, placeId] = await Promise.all([
			findTaxonId(scientificName, controller.signal),
			position ? fetchPlaceId(position) : Promise.resolve(null),
		]);
		if (!taxonId) return undefined;

		const language = resolveSupportedLocale(locale).split('_')[0];
		const place = placeId === null ? '' : `&place_id=${placeId}`;
		const [taxa, observations] = await Promise.all([
			get<{ results: InatTaxon[] }>(`/taxa/${taxonId}?locale=${language}${place}`),
			position ? fetchObservations(taxonId, position) : Promise.resolve(null),
		]);

		return {
			taxonId,
			taxon: taxa?.results[0] ? trimTaxon(taxa.results[0]) : null,
			observations,
		};
	} finally {
		clearTimeout(timer);
		signal?.removeEventListener('abort', abort);
	}

	async function fetchPlaceId({ lat, lng }: Position): Promise<number | null> {
		const buf = 0.5;
		const data = await get<{ results: { standard: Array<{ id: number; bbox_area: number }> } }>(
			`/places/nearby?nelat=${lat + buf}&nelng=${lng + buf}&swlat=${lat - buf}&swlng=${lng - buf}`,
		);
		// The smallest standard place containing the point is the most specific one.
		const places = [...(data?.results.standard ?? [])].sort((a, b) => a.bbox_area - b.bbox_area);
		return places[0]?.id ?? null;
	}

	async function fetchObservations(taxonId: number, at: Position): Promise<InatObservations | null> {
		const data = await get<InatObservations>(
			`${observationsPath(taxonId, at)}&per_page=50&order=desc&order_by=observed_on`,
		);
		return data && trimObservations(data);
	}
}

// The raw records are hundreds of KB; keep only what the worker reads.
function trimTaxon(t: InatTaxon): InatTaxon {
	return {
		id: t.id,
		name: t.name,
		preferred_common_name: t.preferred_common_name,
		default_photo: t.default_photo && {
			medium_url: t.default_photo.medium_url,
			original_url: t.default_photo.original_url,
			attribution: t.default_photo.attribution,
			license_code: t.default_photo.license_code,
		},
		taxon_photos: (t.taxon_photos ?? []).map(({ photo }) => ({
			photo: photo && {
				url: photo.url,
				attribution: photo.attribution,
				license_code: photo.license_code,
			},
		})),
		observations_count: t.observations_count,
		wikipedia_summary: t.wikipedia_summary,
		ancestors: (t.ancestors ?? []).map(({ rank, name }) => ({ rank, name })),
		conservation_status: t.conservation_status && trimStatus(t.conservation_status),
		conservation_statuses: t.conservation_statuses?.map(trimStatus) ?? null,
		establishment_means: t.establishment_means && {
			establishment_means: t.establishment_means.establishment_means,
		},
	};
}

function trimStatus(s: NonNullable<InatTaxon['conservation_status']>) {
	return { place_id: s.place_id, status: s.status, authority: s.authority, url: s.url };
}

function trimObservations(data: InatObservations): InatObservations {
	return {
		total_results: data.total_results,
		results: data.results.map((r) => ({
			id: r.id,
			geojson: r.geojson && { coordinates: r.geojson.coordinates },
			observed_on: r.observed_on,
			place_guess: r.place_guess,
			photos: (r.photos ?? []).slice(0, 1).map(({ url }) => ({ url })),
		})),
	};
}

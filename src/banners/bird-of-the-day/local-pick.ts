// The app's own pick, with the worker's rules, for when the worker cannot answer.
import {
	classifierFilter,
	describeFirst,
	INAT_BASE,
	orderForDay,
	snapToCell,
	type PoolBird,
	type TaxonResponse,
} from '../../../server/shared/botd';
import { localDayKey, type Place } from '../../place';
import { currentBotdConfig } from './config-store';
import { fetchFact } from './fact';
import { fetchInat } from './inat';
import { loadPool } from './pool';
import type { BirdOfTheDay } from './types';

// The label list is large and only needed without the worker: loaded on demand.
let recogniser: Promise<(bird: PoolBird) => boolean> | null = null;

function loadRecogniser(): Promise<(bird: PoolBird) => boolean> {
	recogniser ??= import('../../../server/shared/birdnet-labels').then(
		(m) => classifierFilter(m.BIRDNET_LABELS),
		(err) => {
			recogniser = null;
			throw err;
		},
	);
	return recogniser;
}

// The whole pipeline without the final-answer cache (the pool cache still applies).
// Null when the pool could not be loaded or the signal was aborted.
export async function computeBirdOfTheDay(
	place: Place,
	now: Date,
	signal: AbortSignal,
	meta?: { factIncomplete: boolean },
): Promise<BirdOfTheDay | null> {
	const day = localDayKey(now);
	const cfg = currentBotdConfig();
	const pool = await loadPool(place, day, cfg, signal);
	if (!pool || signal.aborted) return null;
	const recognised = await loadRecogniser();
	const order = orderForDay(snapToCell(place.lat, place.lng, cfg), day, pool, recognised, cfg);
	const chosen = await describeFirst(
		order,
		place.lang,
		(id) => fetchInat<TaxonResponse>(`${INAT_BASE}/taxa/${id}?locale=${place.lang}`, signal),
		cfg,
	);
	if (!chosen || signal.aborted) return null;
	const { bird, photo, common } = chosen;
	const failures = { transient: false };
	const fact = await fetchFact(bird.name, place.lang, signal, failures);
	if (signal.aborted) return null;
	if (meta) meta.factIncomplete = !fact && failures.transient;
	return {
		day,
		scientificName: bird.name,
		commonName: common,
		photoUrl: photo.url,
		photoAttribution: photo.attribution,
		photoLicense: photo.license,
		observationCount: bird.count,
		fact,
		source: 'local',
	};
}

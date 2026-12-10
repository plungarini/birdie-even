// The worker's pick, the same bird for everyone in an area.
import { snapToCell } from '../../../server/shared/botd';
import { config } from '../../config';
import { fetchJson } from '../../net/http';
import type { Place } from '../../place';
import { adoptBotdConfig, currentBotdConfig } from './config-store';
import { isBird } from './day-cache';
import type { BirdOfTheDay } from './types';

// Null when the worker cannot answer (offline, not deployed, no data for the area).
export async function fetchWorkerPick(place: Place, day: string, signal: AbortSignal): Promise<BirdOfTheDay | null> {
	const cell = snapToCell(place.lat, place.lng, currentBotdConfig()); // about 50 km: all the worker learns about the location
	const base = config.useLocalAnalyzeProxy ? '' : config.workerUrl;
	const data = await fetchJson<BirdOfTheDay & { config?: unknown }>(
		`${base}/bird-of-the-day?lat=${cell.lat}&lng=${cell.lng}&date=${day}&lang=${place.lang}`,
		signal,
	);
	if (!isBird(data) || data.day !== day) return null;
	adoptBotdConfig(data.config); // the local fallback then picks by the Worker's rules
	const { scientificName, commonName, photoUrl, photoAttribution, photoLicense, observationCount, fact } = data;
	return { day, scientificName, commonName, photoUrl, photoAttribution, photoLicense, observationCount, fact };
}

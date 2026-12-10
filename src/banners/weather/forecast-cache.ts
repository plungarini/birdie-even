// Weather and a birding verdict, from Open-Meteo (keyless, CORS open, free for non-commercial use).
// One hourly forecast is fetched per place and local day, refreshed after 3 h; the current hour is
// derived on the phone. Cached through the shared SWR cache (memory + bridge storage); never throws.
// Requests go straight from the phone, so Open-Meteo's per-IP limits apply to each user alone.
import { createSwrCache } from '../../net/swr-cache';
import { coordsKey, currentPlace, localDayKey, type Place } from '../../place';
import { WEATHER_FRESH_MS } from './config';
import { hourIndex, rawAt } from './current-hour';
import { describeWeather } from './describe';
import { fetchForecast } from './fetch-forecast';
import { isForecast } from './forecast';
import type { Forecast, Weather } from './types';

const STORAGE_KEY = 'birdie.banners.weather.v3';
// A stale forecast is still good for its own day: the day is part of the cache key.
const MAX_STALE_MS = 24 * 60 * 60 * 1000;
const MAX_ENTRIES = 3;

const cache = createSwrCache<Forecast>({
	storageKey: STORAGE_KEY,
	freshMs: WEATHER_FRESH_MS,
	maxAgeMs: MAX_STALE_MS,
	maxEntries: MAX_ENTRIES,
	maxPersisted: MAX_ENTRIES,
	isValid: isForecast,
});

export const subscribeWeather = cache.subscribe;
export const hydrateWeatherCache = cache.hydrate;

// A new local day is a new key, so yesterday's forecast is never shown.
function cacheKey(place: Place): string {
	return `${localDayKey()}|${coordsKey(place)}`;
}

// Derived (localized) value, memoised so useSyncExternalStore sees a stable reference.
let derived: { forecast: Forecast; index: number; lang: string; intlLocale: string; weather: Weather } | null = null;

function localized(key: string, forecast: Forecast, place: Place): Weather | null {
	const index = hourIndex(forecast.hours, Date.now());
	if (index < 0) return null;
	if (
		derived &&
		derived.forecast === forecast &&
		derived.index === index &&
		derived.lang === place.lang &&
		derived.intlLocale === place.intlLocale
	) {
		return derived.weather;
	}
	const weather = describeWeather(rawAt(forecast.hours, index), cache.entry(key)?.at ?? Date.now(), place);
	derived = { forecast, index, lang: place.lang, intlLocale: place.intlLocale, weather };
	return weather;
}

// Synchronous: the current hour of today's cached forecast for the current location.
export function getCachedWeather(): Weather | null {
	const place = currentPlace();
	if (!place) return null;
	const key = cacheKey(place);
	const forecast = cache.peek(key);
	return forecast ? localized(key, forecast, place) : null;
}

// Never throws. A forecast younger than 3 h is used as is; when a refresh fails today's stale one
// is used; null when there is no location or nothing usable. Concurrent calls share one request.
export async function ensureWeather(signal?: AbortSignal): Promise<Weather | null> {
	const place = currentPlace();
	if (!place) return null;
	const key = cacheKey(place);
	const forecast = await cache.load(key, (sig) => fetchForecast(place, sig), signal);
	return forecast ? localized(key, forecast, place) : null;
}

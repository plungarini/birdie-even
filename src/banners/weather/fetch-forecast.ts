// The Open-Meteo request, with its timeout and rate-limit back-off.
import { netStats } from '../../net/http';
import type { Place } from '../../place';
import { HOUR_MS } from './config';
import { toForecast, type OpenMeteoResponse } from './forecast';
import type { Forecast } from './types';

const API = 'https://api.open-meteo.com/v1/forecast';
const FORECAST_HOURS = 30; // the rest of the day plus the 6 h rain window
const TIMEOUT_MS = 7_000;
const BACKOFF_BASE_MS = 15 * 60 * 1000;
const BACKOFF_MAX_MS = 6 * HOUR_MS;

// Shared by every place: the limit is per IP.
let blockedUntil = 0;
let rejections = 0;

function backOff(retryAfter: string | null): void {
	rejections += 1;
	// Retry-After is seconds or an HTTP date (readable only if CORS exposes it).
	const seconds = Number(retryAfter);
	const asked =
		!retryAfter ? 0
		: Number.isFinite(seconds) ? seconds * 1000
		: Date.parse(retryAfter) - Date.now() || 0;
	const exponential = Math.min(BACKOFF_MAX_MS, BACKOFF_BASE_MS * 2 ** (rejections - 1));
	blockedUntil = Date.now() + Math.max(asked, exponential);
}

export async function fetchForecast(place: Place, signal: AbortSignal): Promise<Forecast | null> {
	if (signal.aborted || Date.now() < blockedUntil) return null;
	// At most 10 variables and 2 weeks: counts as a single API call.
	const url =
		`${API}?latitude=${place.lat}&longitude=${place.lng}` +
		'&hourly=temperature_2m,weather_code,wind_speed_10m,precipitation,precipitation_probability,is_day' +
		`&forecast_hours=${FORECAST_HOURS}&timeformat=unixtime`;
	const controller = new AbortController();
	const abort = () => controller.abort();
	const timer = setTimeout(abort, TIMEOUT_MS);
	signal.addEventListener('abort', abort, { once: true });
	try {
		netStats.requests += 1;
		const res = await fetch(url, { signal: controller.signal });
		if (!res.ok) {
			if (res.status === 429 || res.status === 503) backOff(res.headers.get('Retry-After'));
			console.warn('[birdie] weather http', res.status);
			return null;
		}
		const text = await res.text();
		netStats.bytes += text.length;
		rejections = 0;
		blockedUntil = 0;
		return toForecast(JSON.parse(text) as OpenMeteoResponse);
	} catch (err) {
		if (!signal.aborted) console.warn('[birdie] weather fetch failed', err instanceof Error ? err.message : err);
		return null;
	} finally {
		clearTimeout(timer);
		signal.removeEventListener('abort', abort);
	}
}

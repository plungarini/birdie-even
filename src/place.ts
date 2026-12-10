import { resolveSupportedLocale } from './locale';
import { getBirdiePreferences } from './preferences';

export interface Place {
	/** Rounded to 0.1 degree (about 11 km): stable keys, and less precise data leaves the phone. */
	lat: number;
	lng: number;
	/** Language part of the locale preference ('it', 'en', ...). */
	lang: string;
	/** Locale preference, as a BCP 47 tag for Intl ('it', 'en-US', ...). */
	intlLocale: string;
}

export function roundCoord(value: number): number {
	return Math.round(value * 10) / 10 || 0; // `|| 0` turns -0 into 0
}

export function languageOf(locale: string): string {
	return resolveSupportedLocale(locale).split('_')[0];
}

export function toIntlLocale(locale: string): string {
	const resolved = resolveSupportedLocale(locale);
	if (resolved === 'en_us') return 'en-US';
	if (resolved === 'en_uk') return 'en-GB';
	return resolved.replace(/_/g, '-');
}

// Null until the user has shared a location.
export function currentPlace(): Place | null {
	const { locationLat, locationLon, locale } = getBirdiePreferences();
	if (locationLat === null || locationLon === null) return null;
	return {
		lat: roundCoord(locationLat),
		lng: roundCoord(locationLon),
		lang: languageOf(locale),
		intlLocale: toIntlLocale(locale),
	};
}

export function placeKey(place: Place): string {
	return `${place.lat.toFixed(1)},${place.lng.toFixed(1)},${place.lang}`;
}

export function coordsKey(place: Place): string {
	return `${place.lat.toFixed(1)},${place.lng.toFixed(1)}`;
}

// Local calendar day, 'YYYY-MM-DD'.
export function localDayKey(date: Date = new Date()): string {
	const month = String(date.getMonth() + 1).padStart(2, '0');
	const day = String(date.getDate()).padStart(2, '0');
	return `${date.getFullYear()}-${month}-${day}`;
}

export function isoWeek(date: Date): number {
	const t = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
	t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
	const yearStart = Date.UTC(t.getUTCFullYear(), 0, 1);
	return Math.ceil(((t.getTime() - yearStart) / 86_400_000 + 1) / 7);
}

export function msUntilNextLocalMidnight(now: Date = new Date()): number {
	const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
	return next.getTime() - now.getTime();
}

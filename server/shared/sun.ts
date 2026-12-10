// Sunrise and sunset, NOAA's solar equations. Pure; good to about a minute below the polar circles.
import { localInstant } from './zone';

export interface SunTimes {
	/** Epoch ms. */
	sunrise: number;
	sunset: number;
}

const RAD = Math.PI / 180;
const DAY_MS = 86_400_000;
/** Zenith of the sun's upper edge on the horizon, refraction included. */
const HORIZON = 90.833 * RAD;

// Declination (radians) and equation of time (minutes) at an instant.
function solar(at: number): { decl: number; eot: number } {
	const t = (at / DAY_MS + 2440587.5 - 2451545) / 36525;
	const l = ((280.46646 + t * (36000.76983 + t * 0.0003032)) % 360) * RAD;
	const m = (357.52911 + t * (35999.05029 - 0.0001537 * t)) * RAD;
	const e = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);
	const centre =
		Math.sin(m) * (1.914602 - t * (0.004817 + 0.000014 * t)) +
		Math.sin(2 * m) * (0.019993 - 0.000101 * t) +
		Math.sin(3 * m) * 0.000289;
	const omega = (125.04 - 1934.136 * t) * RAD;
	const lambda = l + (centre - 0.00569 - 0.00478 * Math.sin(omega)) * RAD;
	const seconds = 21.448 - t * (46.815 + t * (0.00059 - t * 0.001813));
	const obliquity = (23 + (26 + seconds / 60) / 60 + 0.00256 * Math.cos(omega)) * RAD;
	const y = Math.tan(obliquity / 2) ** 2;
	const eot =
		(4 / RAD) *
		(y * Math.sin(2 * l) -
			2 * e * Math.sin(m) +
			4 * e * y * Math.sin(m) * Math.cos(2 * l) -
			0.5 * y * y * Math.sin(4 * l) -
			1.25 * e * e * Math.sin(2 * m));
	return { decl: Math.asin(Math.sin(obliquity) * Math.sin(lambda)), eot };
}

// Cosine of the hour angle at which the sun is on the horizon; beyond ±1 it never gets there.
const hourCos = (lat: number, decl: number) =>
	Math.cos(HORIZON) / (Math.cos(lat * RAD) * Math.cos(decl)) - Math.tan(lat * RAD) * Math.tan(decl);

// The solar noon closest to the zone's noon of that date (they differ near the date line).
function solarNoon(date: string, tz: string, lng: number): number {
	const near = localInstant(date, 12, tz);
	const utcNoon = Math.floor(near / DAY_MS) * DAY_MS + DAY_MS / 2;
	const noon = utcNoon - (4 * lng + solar(near).eot) * 60_000;
	return noon + Math.round((near - noon) / DAY_MS) * DAY_MS;
}

/** Null when the sun does not rise or set on that local date (see polarSun). */
export function sunTimes(date: string, tz: string, lat: number, lng: number): SunTimes | null {
	const noon = solarNoon(date, tz, lng);
	const cos = hourCos(lat, solar(noon).decl);
	if (!(cos >= -1 && cos <= 1)) return null;
	const half = (Math.acos(cos) / RAD) * 4 * 60_000;
	return { sunrise: Math.round(noon - half), sunset: Math.round(noon + half) };
}

/** 'day' when the sun stays up all of that date, 'night' when it stays down, else null. */
export function polarSun(date: string, tz: string, lat: number, lng: number): 'day' | 'night' | null {
	const cos = hourCos(lat, solar(solarNoon(date, tz, lng)).decl);
	if (cos < -1) return 'day';
	return cos > 1 ? 'night' : null;
}

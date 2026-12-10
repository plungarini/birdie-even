// The hour in progress, read out of a day's forecast.
import { HOUR_MS } from './config';
import type { Hour, RawWeather } from './types';

const RAIN_WINDOW_HOURS = 6;

// Index of the hour in progress, or -1 when the forecast does not cover now.
export function hourIndex(hours: Hour[], now: number): number {
	for (let i = hours.length - 1; i >= 0; i -= 1) {
		const start = hours[i][0] * 1000;
		if (now >= start) return now < start + HOUR_MS ? i : -1;
	}
	return -1;
}

export function rawAt(hours: Hour[], index: number): RawWeather {
	const [, tempC, weatherCode, windKmh, , , isDay] = hours[index];
	const chances = hours
		.slice(index, index + RAIN_WINDOW_HOURS)
		.map((h) => h[5])
		.filter((v): v is number => typeof v === 'number');
	return {
		tempC,
		windKmh,
		weatherCode,
		isDay: isDay === 1,
		// Precipitation is summed over the preceding hour: the hour in progress is in the next row.
		precipitationMm: (hours[index + 1] ?? hours[index])[4],
		rainChance: chances.length ? Math.max(...chances) : null,
	};
}

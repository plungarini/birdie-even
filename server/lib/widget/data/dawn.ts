// Hourly forecast of a cell for a local date and the next one (Open-Meteo), with both days' sun times.
import type { Cell } from '../../bird-of-the-day';
import { cellId, remember, widgetKey, WIDGET_TTL } from '../cache';
import { fetchJson, type ContactEnv } from '../../fetch-json';
import { sunTimes, type SunTimes } from '../../../shared/sun';
import { addDays } from '../../../shared/zone';

export interface HourForecast {
	/** Start of the hour, epoch ms. */
	at: number;
	tempC: number;
	windKmh: number;
	weatherCode: number;
	/** Within this hour. */
	precipitationMm: number;
	/** 0..100. */
	rainChance: number | null;
}

export interface DawnData {
	hours: HourForecast[];
	/** Of `date`; null in polar day or night. */
	sun: SunTimes | null;
	nextSun: SunTimes | null;
}

type Column = Array<number | null> | undefined;

interface Forecast {
	hourly?: { time?: number[] } & Record<string, Column>;
}

function toHours({ hourly }: Forecast): HourForecast[] {
	const hours: HourForecast[] = [];
	(hourly?.time ?? []).forEach((time, i) => {
		const tempC = hourly?.temperature_2m?.[i];
		const weatherCode = hourly?.weather_code?.[i];
		const windKmh = hourly?.wind_speed_10m?.[i];
		if (time == null || tempC == null || weatherCode == null || windKmh == null) return;
		hours.push({
			at: time * 1000,
			tempC,
			windKmh,
			weatherCode,
			// Open-Meteo sums precipitation over the preceding hour: this hour's is in the next row.
			precipitationMm: hourly?.precipitation?.[i + 1] ?? hourly?.precipitation?.[i] ?? 0,
			rainChance: hourly?.precipitation_probability?.[i] ?? null,
		});
	});
	return hours;
}

function loadHours(env: ContactEnv, cell: Cell, date: string, tz: string): Promise<HourForecast[] | null> {
	const key = widgetKey('forecast', cellId(cell), date, tz);
	return remember<HourForecast[]>(key, { found: WIDGET_TTL.forecast, missing: WIDGET_TTL.failed }, async () => {
		const url =
			`https://api.open-meteo.com/v1/forecast?latitude=${cell.lat}&longitude=${cell.lng}` +
			'&hourly=temperature_2m,weather_code,wind_speed_10m,precipitation,precipitation_probability' +
			`&start_date=${date}&end_date=${addDays(date, 1)}&timezone=${encodeURIComponent(tz)}&timeformat=unixtime`;
		const hours = toHours(await fetchJson<Forecast>(url, env));
		return hours.length ? hours : null;
	});
}

/** Null when there is no forecast. An unknown `tz` is refused upstream, so it ends up null too. */
export async function loadDawn(env: ContactEnv, cell: Cell, date: string, tz: string): Promise<DawnData | null> {
	const hours = await loadHours(env, cell, date, tz);
	if (!hours) return null;
	return {
		hours,
		sun: sunTimes(date, tz, cell.lat, cell.lng),
		nextSun: sunTimes(addDays(date, 1), tz, cell.lat, cell.lng),
	};
}

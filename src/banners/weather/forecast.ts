// The hourly forecast: shape, validation and parsing of the Open-Meteo answer.
import type { Forecast, Hour } from './types';

export function isHour(value: unknown): value is Hour {
	return Array.isArray(value) && value.length === 7 && [0, 1, 2, 3, 4].every((i) => Number.isFinite(value[i]));
}

export function isForecast(value: unknown): value is Forecast {
	const v = value as Forecast | null;
	return !!v && Array.isArray(v.hours) && v.hours.length > 0 && v.hours.every(isHour);
}

export interface OpenMeteoResponse {
	hourly?: {
		time?: number[];
		temperature_2m?: Array<number | null>;
		weather_code?: Array<number | null>;
		wind_speed_10m?: Array<number | null>;
		precipitation?: Array<number | null>;
		precipitation_probability?: Array<number | null>;
		is_day?: Array<number | null>;
	};
}

export function toForecast(data: OpenMeteoResponse): Forecast | null {
	const h = data.hourly;
	const hours: Hour[] = [];
	(h?.time ?? []).forEach((time, i) => {
		const hour = [
			time,
			h?.temperature_2m?.[i],
			h?.weather_code?.[i],
			h?.wind_speed_10m?.[i],
			h?.precipitation?.[i] ?? 0,
			h?.precipitation_probability?.[i] ?? null,
			h?.is_day?.[i] === 1 ? 1 : 0,
		];
		if (isHour(hour)) hours.push(hour);
	});
	return hours.length ? { hours } : null;
}

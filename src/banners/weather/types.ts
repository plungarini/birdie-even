import type { BirdingLevel, BirdingReason } from '../../../server/shared/birding';

export interface Weather {
	tempC: number;
	windKmh: number;
	weatherCode: number;
	isDay: boolean;
	precipitationMm: number;
	/** Highest chance of precipitation over the next 6 hours, 0-100. */
	rainChance: number | null;
	/** Short localized label, e.g. "Partly cloudy". */
	condition: string;
	/** Localized temperature, e.g. "12 °C". */
	temperature: string;
	birding: { level: BirdingLevel; reason: string };
	fetchedAt: number;
}

export interface RawWeather {
	tempC: number;
	windKmh: number;
	weatherCode: number;
	isDay: boolean;
	precipitationMm: number;
	rainChance: number | null;
}

export type ConditionKey =
	| 'clear'
	| 'mostlyClear'
	| 'partlyCloudy'
	| 'overcast'
	| 'fog'
	| 'drizzle'
	| 'rain'
	| 'freezingRain'
	| 'snow'
	| 'showers'
	| 'snowShowers'
	| 'thunderstorm';

export interface Labels {
	conditions: Record<ConditionKey, string>;
	reasons: Record<BirdingReason, string>;
}

/** [unix seconds, °C, WMO code, km/h, mm in the preceding hour, rain chance %, 1 = day] */
export type Hour = [number, number, number, number, number, number | null, 0 | 1];

export interface Forecast {
	hours: Hour[];
}

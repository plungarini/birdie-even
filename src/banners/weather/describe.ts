// Raw readings into the localized weather the banner shows.
import { birdingVerdict } from '../../../server/shared/birding';
import type { Place } from '../../place';
import { LABELS } from './labels';
import type { ConditionKey, RawWeather, Weather } from './types';

// WMO weather interpretation codes.
function conditionKey(code: number): ConditionKey {
	if (code === 0) return 'clear';
	if (code === 1) return 'mostlyClear';
	if (code === 2) return 'partlyCloudy';
	if (code === 3) return 'overcast';
	if (code === 45 || code === 48) return 'fog';
	if (code === 51 || code === 53 || code === 55) return 'drizzle';
	if (code === 56 || code === 57 || code === 66 || code === 67) return 'freezingRain';
	if (code >= 61 && code <= 65) return 'rain';
	if (code >= 71 && code <= 77) return 'snow';
	if (code >= 80 && code <= 82) return 'showers';
	if (code === 85 || code === 86) return 'snowShowers';
	if (code >= 95 && code <= 99) return 'thunderstorm';
	return 'overcast';
}

function formatTemperature(tempC: number, intlLocale: string): string {
	try {
		return new Intl.NumberFormat(intlLocale, {
			style: 'unit',
			unit: 'celsius',
			maximumFractionDigits: 0,
		}).format(tempC);
	} catch {
		return `${Math.round(tempC)} °C`;
	}
}

export function describeWeather(raw: RawWeather, at: number, place: Pick<Place, 'lang' | 'intlLocale'>): Weather {
	const labels = LABELS[place.lang] ?? LABELS.en;
	const verdict = birdingVerdict(raw);
	return {
		...raw,
		condition: labels.conditions[conditionKey(raw.weatherCode)],
		temperature: formatTemperature(raw.tempC, place.intlLocale),
		birding: { level: verdict.level, reason: labels.reasons[verdict.reason] },
		fetchedAt: at,
	};
}

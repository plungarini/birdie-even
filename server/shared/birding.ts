// Is now a good moment to listen for birds? Pure, from the current hour's weather.

export type BirdingLevel = 'good' | 'fair' | 'poor';

export type BirdingReason = 'calm' | 'rain' | 'wind' | 'storm' | 'breezy' | 'cold' | 'hot';

export interface BirdingInput {
	weatherCode: number;
	precipitationMm: number;
	windKmh: number;
	tempC: number;
}

export function birdingVerdict(raw: BirdingInput): { level: BirdingLevel; reason: BirdingReason } {
	if (raw.weatherCode >= 95) return { level: 'poor', reason: 'storm' };
	if (raw.precipitationMm > 0.2) return { level: 'poor', reason: 'rain' };
	if (raw.windKmh >= 30) return { level: 'poor', reason: 'wind' };
	if (raw.windKmh < 15 && raw.tempC >= 4 && raw.tempC <= 28) return { level: 'good', reason: 'calm' };
	if (raw.windKmh >= 15) return { level: 'fair', reason: 'breezy' };
	return { level: 'fair', reason: raw.tempC < 4 ? 'cold' : 'hot' };
}

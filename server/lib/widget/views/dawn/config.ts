import type { BirdingLevel } from '../../../../shared/birding';

const VERDICT: Record<BirdingLevel, string> = {
	good: 'Good to listen',
	fair: 'Fair to listen',
	poor: 'Poor to listen',
};

export const DAWN_COPY = {
	foot: { dawn: 'This morning', dusk: 'Tonight at dusk', tomorrow: 'Tomorrow at dawn' },
	window: (from: string, to: string) => `${from} - ${to}`,
	verdict: VERDICT,
	noForecast: 'No forecast',
	noSun: { day: 'Midnight sun', night: 'Polar night' },
	noSunLines: { day: ['The sun does', 'not set today'], night: ['The sun does', 'not rise today'] },
	now: (temp: string) => `Now ${temp}`,
	wind: (speed: string) => `Wind ${speed}`,
	divider: ' | ',
	rainShort: (chance: number) => `Rain ${chance}%`,
	rain: (chance: number) => `Rain ${chance}% in the next 6 hours`,
	sunrise: (time: string) => `Sunrise ${time}`,
	sunset: (time: string) => `Sunset ${time}`,
	week: 'Last 7 days',
} as const;

export const UNITS = {
	metric: { wind: (kmh: number) => `${Math.round(kmh)} km/h`, temp: (c: number) => `${Math.round(c)}°C` },
	imperial: {
		wind: (kmh: number) => `${Math.round(kmh / 1.609344)} mph`,
		temp: (c: number) => `${Math.round((c * 9) / 5 + 32)}°F`,
	},
} as const;

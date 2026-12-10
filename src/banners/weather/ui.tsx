import { Umbrella, Wind } from 'lucide-react';
import { coordsKey, localDayKey } from '../../place';
import { HOUR_MS, WEATHER_ATTRIBUTION, WEATHER_FRESH_MS } from './config';
import { ensureWeather, getCachedWeather, subscribeWeather } from './forecast-cache';
import type { Weather } from './types';
import { defineBanner } from '../types';
import { WeatherIcon } from './WeatherIcon';

// Dot colours on the dark backgrounds. The label carries the meaning.
const LEVEL = {
	good: { label: 'Good for birding', dot: '#86efac' },
	fair: { label: 'Fair for birding', dot: '#fcd34d' },
	poor: { label: 'Poor for birding', dot: '#fca5a5' },
} as const;

type Scene = 'sunny' | 'night' | 'cloudy' | 'rain' | 'snow' | 'fog' | 'storm';

// Open-Meteo WMO weather codes. Wet weather keeps its own scene; otherwise night wins.
function sceneFor(code: number, isDay: boolean): Scene {
	if (code >= 95) return 'storm';
	if ((code >= 71 && code <= 77) || code === 85 || code === 86) return isDay ? 'snow' : 'night';
	if (code >= 51 && code <= 82) return 'rain';
	if (!isDay) return 'night';
	if (code === 45 || code === 48) return 'fog';
	return code === 3 ? 'cloudy' : 'sunny';
}

function Card({ data: weather }: { data: Weather }) {
	const level = LEVEL[weather.birding.level];
	const age = Date.now() - weather.fetchedAt;
	const scene = sceneFor(weather.weatherCode, weather.isDay);
	return (
		<div className={`banner-flow banner-flow--${scene}`}>
			<div className='banner-head'>
				<p className='banner-kicker min-w-0 truncate'>{weather.condition}</p>
				<span className='banner-glass banner-chip'>
					<span className='h-2 w-2 flex-none rounded-full' style={{ background: level.dot }} />
					{level.label}
				</span>
			</div>
			<div className='weather-row'>
				<WeatherIcon code={weather.weatherCode} isDay={weather.isDay} size={40} />
				<p className='weather-temp whitespace-nowrap font-medium leading-none tracking-tight tabular-nums'>
					{weather.temperature}
				</p>
			</div>
			<div className='banner-glass mt-2 flex-none px-3 py-2'>
				<p className='banner-meta line-clamp-2'>{weather.birding.reason}</p>
				<p className='banner-meta weather-meta tabular-nums'>
					<span>
						<Wind size={13} aria-label='Wind' />
						{Math.round(weather.windKmh)} km/h
					</span>
					{weather.rainChance !== null ?
						<span>
							<Umbrella size={13} aria-label='Chance of rain in the next 6 hours' />
							{weather.rainChance}%
						</span>
					:	null}
				</p>
			</div>
			{/* Age is shown only for a forecast that could not be refreshed. */}
			<div className='banner-foot'>
				<p className='banner-credit line-clamp-1'>
					{WEATHER_ATTRIBUTION}
					{age >= WEATHER_FRESH_MS ? ` · ${Math.floor(age / HOUR_MS)} h old` : ''}
				</p>
			</div>
		</div>
	);
}

// Informational only: no tap action.
export const weatherBanner = defineBanner<Weather>({
	id: 'weather',
	order: 30,
	precondition: (ctx) => ctx.place !== null,
	data: {
		key: (ctx) => `${localDayKey()}|${coordsKey(ctx.place!)}|${ctx.place!.lang}`,
		subscribe: subscribeWeather,
		peek: () => getCachedWeather(),
		load: (_, signal) => ensureWeather(signal),
	},
	Component: Card,
});

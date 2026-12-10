import {
	Cloud,
	CloudDrizzle,
	CloudFog,
	CloudHail,
	CloudLightning,
	CloudMoon,
	CloudMoonRain,
	CloudRain,
	CloudSnow,
	CloudSun,
	CloudSunRain,
	Moon,
	Snowflake,
	Sun,
	type LucideIcon,
} from 'lucide-react';

// Open-Meteo WMO weather codes.
function iconFor(code: number, isDay: boolean): LucideIcon {
	if (code <= 1) return isDay ? Sun : Moon;
	if (code === 2) return isDay ? CloudSun : CloudMoon;
	if (code === 45 || code === 48) return CloudFog;
	if (code >= 51 && code <= 55) return CloudDrizzle;
	if (code === 56 || code === 57 || code === 66 || code === 67) return CloudHail;
	if (code >= 61 && code <= 65) return CloudRain;
	if (code >= 71 && code <= 77) return Snowflake;
	if (code >= 80 && code <= 82) return isDay ? CloudSunRain : CloudMoonRain;
	if (code === 85 || code === 86) return CloudSnow;
	if (code >= 95) return CloudLightning;
	return Cloud;
}

export function WeatherIcon({ code, isDay, size = 32 }: { code: number; isDay: boolean; size?: number }) {
	const Icon = iconFor(code, isDay);
	return <Icon size={size} strokeWidth={1.5} className='flex-none' aria-hidden='true' />;
}

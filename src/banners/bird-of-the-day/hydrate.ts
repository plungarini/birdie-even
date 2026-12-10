// Restores every cache the Home banners keep in bridge storage.
import { hydrateWeatherCache } from '../weather/forecast-cache';
import { hydrateBotdConfig } from './config-store';
import { days } from './day-cache';
import { pools } from './pool';

// Call once the bridge is ready (safe to call repeatedly; also restores the weather cache).
export async function hydrateBannerCache(): Promise<void> {
	await Promise.all([pools.hydrate(), days.hydrate(), hydrateBotdConfig(), hydrateWeatherCache()]);
}

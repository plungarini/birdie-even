// Adding a banner: write a module (see README.md) and put it in one of the groups below.
import { birdOfTheDayBanner } from './bird-of-the-day/ui';
import { dawnChorusBanner } from './dawn-chorus/ui';
import { evenhubAppsBanner } from './evenhub-apps/ui';
import { locationBanner } from './location/ui';
import { milestoneBanner } from './milestone/ui';
import { notificationsBanner } from './notifications/ui';
import { recentlyHeardBanner } from './recently-heard/ui';
import { supportBanner } from './support/ui';
import type { AnyBannerModule } from './types';
import { weatherBanner } from './weather/ui';

// Always first, in this order: location (while no place is saved), then reminders (while they are off).
const FIRST: AnyBannerModule[] = [locationBanner, notificationsBanner];

// Fixed positions, in this order. A module with `priority` (dawn chorus) is also listed here for
// its normal slot, but the carousel moves it to the front while it is active at launch.
const PINNED: AnyBannerModule[] = [birdOfTheDayBanner, weatherBanner, dawnChorusBanner];

// Reordered once per app launch; add new cards here.
const SHUFFLE: AnyBannerModule[] = [recentlyHeardBanner, milestoneBanner];

// Always at the end, in this order.
const LAST: AnyBannerModule[] = [supportBanner, evenhubAppsBanner];

function shuffled<T>(items: readonly T[]): T[] {
	const out = items.slice();
	for (let i = out.length - 1; i > 0; i -= 1) {
		const j = Math.floor(Math.random() * (i + 1));
		[out[i], out[j]] = [out[j], out[i]];
	}
	return out;
}

// Computed once at module load, so the order is stable for the whole session. The carousel runs
// one hook per entry, in this order: it must never change.
export const BANNERS: readonly AnyBannerModule[] = [...FIRST, ...PINNED, ...shuffled(SHUFFLE), ...LAST];

export const FIRST_IDS: ReadonlySet<string> = new Set(FIRST.map((m) => m.id));

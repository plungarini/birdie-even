import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getCachedBirdOfTheDay } from '../../src/banners/bird-of-the-day/day-cache';
import { ensureBirdOfTheDay } from '../../src/banners/bird-of-the-day/ensure';
import { cancelWorkerRetry } from '../../src/banners/bird-of-the-day/retries';
import { fetchWorkerPick } from '../../src/banners/bird-of-the-day/worker-pick';

vi.mock('../../src/banners/bird-of-the-day/hydrate', () => ({ hydrateBannerCache: async () => {} }));
vi.mock('../../src/banners/bird-of-the-day/worker-pick', () => ({ fetchWorkerPick: vi.fn() }));
vi.mock('../../src/place', async (original) => ({
	...(await original<typeof import('../../src/place')>()),
	currentPlace: () => ({ lat: 45, lng: 9, lang: 'en', intlLocale: 'en-GB' }),
}));
vi.mock('../../src/journal/storage', () => ({
	whenJournalBridge: async () => false,
	readJSON: async () => null,
	writeJSON: async () => {},
}));

const pick = vi.mocked(fetchWorkerPick);

beforeEach(() => vi.useFakeTimers({ now: new Date(2026, 5, 15, 9) }));
afterEach(() => {
	cancelWorkerRetry();
	vi.useRealTimers();
	pick.mockReset();
});

describe('ensureBirdOfTheDay', () => {
	it('has nothing while the worker fails, retries with back-off, then has the pick', async () => {
		pick.mockResolvedValue(null);
		expect(await ensureBirdOfTheDay()).toBeNull();
		expect(getCachedBirdOfTheDay()).toBeNull();

		await vi.advanceTimersByTimeAsync(60_000);
		expect(pick).toHaveBeenCalledTimes(2);
		await vi.advanceTimersByTimeAsync(60_000);
		expect(pick).toHaveBeenCalledTimes(2);

		const bird = {
			day: '2026-06-15',
			scientificName: 'Erithacus rubecula',
			commonName: 'Robin',
			photoUrl: '',
			photoAttribution: null,
			photoLicense: null,
			observationCount: 3,
			fact: null,
		};
		pick.mockResolvedValue(bird);
		await vi.advanceTimersByTimeAsync(60_000);
		expect(pick).toHaveBeenCalledTimes(3);
		expect(getCachedBirdOfTheDay()).toEqual(bird);

		// The next day nothing earlier stands in.
		vi.setSystemTime(new Date(2026, 5, 16, 9));
		expect(getCachedBirdOfTheDay()).toBeNull();
	});
});

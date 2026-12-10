import type { EvenAppBridge } from '@evenrealities/even_hub_sdk';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { dawnWindowOn } from '../../server/shared/dawn-window';
import { localDate } from '../../server/shared/zone';
import { beginSession, endSession, recordDetections } from '../../src/journal/recorder';
import { getJournalIndex, initJournalRepository, loadSession } from '../../src/journal/repository';
import { getDraftPoints } from '../../src/points/events';
import { DAWN_BONUS } from '../../src/points/rules';
import { updateBirdiePreferences } from '../../src/preferences';
import type { EnrichedDetection } from '../../src/net/types';

const storage = new Map<string, string>();
const bridge = {
	getLocalStorage: async (key: string) => storage.get(key) ?? '',
	setLocalStorage: async (key: string, value: string) => (storage.set(key, value), true),
} as unknown as EvenAppBridge;

const bird = { scientific_name: 'Turdus merula', common_name: 'Blackbird', image_url: '', taxonomy: null, confidence: 0.9 };
const hear = () => recordDetections([bird as unknown as EnrichedDetection]);

const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
// On the equator the sun always rises.
const place = { locationLat: 0, locationLon: 0 };
const dawn = dawnWindowOn(localDate(Date.parse('2026-06-21T12:00:00Z'), tz), tz, 0, 0)!;

async function listen(at: number) {
	vi.setSystemTime(at);
	beginSession();
	hear();
	const session = await endSession();
	return (await loadSession(session!.id))!;
}

describe('dawn chorus bonus', () => {
	beforeAll(async () => {
		vi.useFakeTimers({ toFake: ['Date'] });
		await initJournalRepository(bridge);
	});
	afterAll(() => vi.useRealTimers());

	it('is not earned without a saved place', async () => {
		expect((await listen(dawn.start)).points?.dawn).toBe(0);
	});

	it('is earned once a day', async () => {
		updateBirdiePreferences(place);
		vi.setSystemTime(dawn.start + 60_000);
		beginSession();
		hear();
		const live = getDraftPoints();
		hear();
		expect(getDraftPoints() - live).toBeLessThan(DAWN_BONUS);
		const first = await endSession();
		expect((await loadSession(first!.id))!.points?.dawn).toBe(DAWN_BONUS);
		expect((await listen(dawn.end - 60_000)).points?.dawn).toBe(0);
		expect(getJournalIndex().stats?.dawnHeardDays).toHaveLength(1);
	});
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { preloadPhoto } from '../../src/banners/bird-of-the-day/preload-photo';

const images: FakeImage[] = [];

class FakeImage {
	onload: (() => void) | null = null;
	onerror: (() => void) | null = null;
	src = '';
	constructor() {
		images.push(this);
	}
}

const url = 'https://example.test/small.jpg';

function track(promise: Promise<void>) {
	const state = { done: false };
	void promise.then(() => (state.done = true));
	return state;
}

const flush = () => vi.advanceTimersByTimeAsync(0);

describe('preloadPhoto', () => {
	beforeEach(() => {
		images.length = 0;
		vi.useFakeTimers();
		vi.stubGlobal('Image', FakeImage);
	});

	afterEach(() => {
		vi.useRealTimers();
		vi.unstubAllGlobals();
	});

	it.each(['onload', 'onerror'] as const)('resolves on %s', async (event) => {
		const state = track(preloadPhoto(url));
		expect(images[0].src).toBe(url);
		await flush();
		expect(state.done).toBe(false);
		images[0][event]?.();
		await flush();
		expect(state.done).toBe(true);
	});

	it('resolves after 4 s', async () => {
		const state = track(preloadPhoto(url));
		await vi.advanceTimersByTimeAsync(3_999);
		expect(state.done).toBe(false);
		await vi.advanceTimersByTimeAsync(1);
		expect(state.done).toBe(true);
	});

	it('resolves when the signal aborts', async () => {
		const controller = new AbortController();
		const state = track(preloadPhoto(url, controller.signal));
		controller.abort();
		await flush();
		expect(state.done).toBe(true);
	});

	it('resolves at once without a URL, after an abort, or without Image', async () => {
		await preloadPhoto('');
		await preloadPhoto(url, AbortSignal.abort());
		expect(images).toHaveLength(0);
		vi.stubGlobal('Image', undefined);
		await preloadPhoto(url);
	});
});

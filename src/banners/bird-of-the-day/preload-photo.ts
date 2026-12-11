// Loads a photo before its card appears, so the card is not drawn with an empty frame.
const PRELOAD_TIMEOUT_MS = 4_000;

/** Resolves on load, error, timeout or abort. Never rejects. */
export function preloadPhoto(url: string, signal?: AbortSignal): Promise<void> {
	if (!url || typeof Image === 'undefined' || signal?.aborted) return Promise.resolve();
	return new Promise((resolve) => {
		const image = new Image();
		const done = () => {
			clearTimeout(timer);
			signal?.removeEventListener('abort', done);
			image.onload = image.onerror = null;
			resolve();
		};
		const timer = setTimeout(done, PRELOAD_TIMEOUT_MS);
		signal?.addEventListener('abort', done);
		image.onload = image.onerror = done;
		image.src = url;
	});
}

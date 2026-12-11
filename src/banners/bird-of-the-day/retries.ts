// Later tries after the worker could not answer, each wait twice the one before.
const FIRST_RETRY_MS = 60_000;
const MAX_RETRIES = 6; // then only when the app asks again (foreground, network back, place or day change)

let timer: ReturnType<typeof setTimeout> | null = null;
let runs = 0;

export function scheduleWorkerRetry(again: () => Promise<unknown>): void {
	if (timer || runs >= MAX_RETRIES) return;
	timer = setTimeout(
		() => {
			timer = null;
			runs += 1;
			void again();
		},
		FIRST_RETRY_MS * 2 ** runs,
	);
}

/** Drops a pending retry and starts the back-off over. */
export function cancelWorkerRetry(): void {
	if (timer) clearTimeout(timer);
	timer = null;
	runs = 0;
}

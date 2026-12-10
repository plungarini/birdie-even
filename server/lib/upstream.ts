// A slow upstream must not hold an answer past the phone's own timeout.
export const UPSTREAM_TIMEOUT_MS = 5_000;

export function upstreamSignal(signal?: AbortSignal): AbortSignal {
	return signal ?? AbortSignal.timeout(UPSTREAM_TIMEOUT_MS);
}

// The preview's request: the same query the manifest builds from bridge storage, to the same route.
import { containerFields, type WidgetResponse } from '../../../server/shared/widget';
import type { WidgetValues } from '../mirror/values';

const TIMEOUT_MS = 10_000;
/** The query for the preview: what the manifest builds from bridge storage. */
export function previewQuery(values: Partial<WidgetValues>): string {
	const query = new URLSearchParams();
	for (const [name, value] of Object.entries(values)) if (value) query.set(name, value);
	return query.toString();
}

export function isWidgetResponse(body: unknown): body is WidgetResponse {
	if (!body || typeof body !== 'object') return false;
	const record = body as Record<string, unknown>;
	return Object.values(containerFields()).every((field) => typeof record[field] === 'string');
}

/** Null when the Worker cannot be reached or answers something else. */
export async function fetchWidget(url: string, signal: AbortSignal): Promise<WidgetResponse | null> {
	// AbortSignal.any is too new for older iPhones, so the two ways to give up share a controller.
	const controller = new AbortController();
	const abort = () => controller.abort();
	const timer = setTimeout(abort, TIMEOUT_MS);
	signal.addEventListener('abort', abort);
	try {
		const response = await fetch(url, { signal: controller.signal });
		if (!response.ok) return null;
		const body: unknown = await response.json();
		return isWidgetResponse(body) ? body : null;
	} catch {
		return null;
	} finally {
		clearTimeout(timer);
		signal.removeEventListener('abort', abort);
	}
}

// The preview's request: the same query the manifest builds from bridge storage, to the same route.
import {
	containerFields,
	PREVIEW_TIME_PARAM,
	type WidgetDaypart,
	type WidgetResponse,
} from '../../../server/shared/widget';
import type { WidgetValues } from '../mirror/values';

const TIMEOUT_MS = 10_000;
/** The local hour the preview renders for each daypart. */
const PREVIEW_HOUR: Record<WidgetDaypart, number> = { day: 12, night: 23 };

/** With a daypart picked in the preview, it is forced and the Worker is asked for a matching time of day. */
export function previewQuery(values: Partial<WidgetValues>, daypart: WidgetDaypart | null, now = new Date()): string {
	const query = new URLSearchParams();
	for (const [name, value] of Object.entries(values)) if (value) query.set(name, value);
	if (daypart) {
		const at = new Date(now);
		at.setHours(PREVIEW_HOUR[daypart], 0, 0, 0);
		query.set('dp', daypart);
		query.set(PREVIEW_TIME_PARAM, at.toISOString());
	}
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

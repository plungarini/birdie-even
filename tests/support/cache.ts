// Map-backed stand-in for the Workers Cache API (`caches.default`). TTLs are not enforced.
import { vi } from 'vitest';

export function stubCaches(): Map<string, Response> {
	const entries = new Map<string, Response>();
	const keyOf = (key: Request | string) => (typeof key === 'string' ? key : key.url);
	vi.stubGlobal('caches', {
		default: {
			match: async (key: Request | string) => entries.get(keyOf(key))?.clone(),
			put: async (key: Request | string, value: Response) => {
				entries.set(keyOf(key), value.clone());
			},
			delete: async (key: Request | string) => entries.delete(keyOf(key)),
		},
	});
	return entries;
}

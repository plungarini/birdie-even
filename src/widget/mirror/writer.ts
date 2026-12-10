// Writes the values to bridge storage, changed keys only. Calls run one after the other.
import { WIDGET_STORAGE_KEYS, type WidgetParam } from '../../../server/shared/widget';
import type { WidgetValues } from './values';

type SetItem = (key: string, value: string) => Promise<boolean>;

export function createMirrorWriter(setItem: SetItem): (values: Partial<WidgetValues>) => Promise<void> {
	const written = new Map<string, string>();
	let queue: Promise<void> = Promise.resolve();

	async function write(values: Partial<WidgetValues>): Promise<void> {
		for (const [param, value] of Object.entries(values) as [WidgetParam, string][]) {
			const key = WIDGET_STORAGE_KEYS[param];
			if (written.get(key) === value) continue;
			try {
				// Not recorded on failure, so the next change tries again.
				if (await setItem(key, value)) written.set(key, value);
			} catch (err) {
				console.warn('[birdie] widget mirror write failed', { key, err });
			}
		}
	}

	return (values) => {
		queue = queue.then(() => write(values));
		return queue;
	};
}

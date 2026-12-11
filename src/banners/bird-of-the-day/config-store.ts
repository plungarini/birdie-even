// The bird-of-the-day config the app runs with: the defaults, merged with the last config the Worker
// returned (the cell size sent to it and the widget mirror follow the Worker's rules). Kept in bridge
// storage, the only storage that survives a restart.
import {
	botdFingerprint,
	DEFAULT_BOTD_CONFIG,
	resolveBotdConfig,
	type BotdConfig,
} from '../../../server/shared/botd-config';
import { readJSON, whenJournalBridge, writeJSON } from '../../journal/storage';

const CONFIG_STORAGE_KEY = 'birdie.banners.botdconfig.v2';
const BRIDGE_WAIT_MS = 2_500;

let current: BotdConfig = DEFAULT_BOTD_CONFIG;
let savedFingerprint: string | null = null; // null: not read back yet, so anything adopted is written
let hydrating: Promise<void> | null = null;

export const currentBotdConfig = (): BotdConfig => current;

/** Restores the saved config. Safe to call repeatedly; retries until the bridge is there. */
export function hydrateBotdConfig(): Promise<void> {
	hydrating ??= (async () => {
		if (!(await whenJournalBridge(BRIDGE_WAIT_MS))) {
			hydrating = null;
			return;
		}
		const saved = await readJSON<Partial<BotdConfig>>(CONFIG_STORAGE_KEY);
		// A config the Worker returned while this was reading is newer than the saved one.
		if (savedFingerprint !== null) return;
		current = saved ? resolveBotdConfig(saved) : DEFAULT_BOTD_CONFIG;
		savedFingerprint = botdFingerprint(current);
	})();
	return hydrating;
}

/** Takes the config of a Worker answer (validated; invalid values keep their defaults). */
export function adoptBotdConfig(raw: unknown): void {
	if (!raw || typeof raw !== 'object') return;
	current = resolveBotdConfig(raw as Partial<BotdConfig>);
	const fingerprint = botdFingerprint(current);
	if (fingerprint === savedFingerprint) return;
	savedFingerprint = fingerprint;
	void writeJSON(CONFIG_STORAGE_KEY, current);
}

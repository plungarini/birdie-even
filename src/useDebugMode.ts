import { useSyncExternalStore } from 'react';
import { getPreferencesState, subscribePreferences } from './preferences';

/** True in dev builds, or in any build once debug mode is switched on in Settings. */
export function useDebugMode(): boolean {
	const { values } = useSyncExternalStore(subscribePreferences, getPreferencesState, getPreferencesState);
	return import.meta.env.DEV || values.debugMode;
}

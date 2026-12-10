import { useEffect, useState, useSyncExternalStore } from 'react';
import { currentPlace } from '../../place';
import { getJournalState, subscribeJournal } from '../../journal';
import { getPreferencesState, subscribePreferences } from '../../preferences';
import { getWidgetSettings, subscribeWidgetSettings } from '../../widget/store';
import type { AnyBannerModule, BannerContext } from '../types';

// Without a bridge (plain browser) preferences never hydrate: stop waiting after this.
const PREFS_WAIT_MS = 3_000;

export function useBannerContext(): BannerContext {
	const prefs = useSyncExternalStore(subscribePreferences, getPreferencesState);
	const journal = useSyncExternalStore(subscribeJournal, getJournalState);
	const widget = useSyncExternalStore(subscribeWidgetSettings, getWidgetSettings);
	const [timedOut, setTimedOut] = useState(false);
	useEffect(() => {
		const timer = window.setTimeout(() => setTimedOut(true), PREFS_WAIT_MS);
		return () => window.clearTimeout(timer);
	}, []);
	return {
		ready: prefs.hydrated || timedOut,
		place: currentPlace(),
		notifyOn: widget.loaded || timedOut ? widget.notify.on : null,
		journal,
	};
}

export type BannerState = { status: 'hidden' } | { status: 'loading' } | { status: 'ready'; data: unknown };

const noSubscribe = () => () => {};

interface Settled {
	key: string;
	data: unknown;
}

// Cached data renders at once; `load` then runs in an effect and again when the app returns to
// the foreground or the network comes back. Aborted on unmount and on key change.
export function useBannerState(module: AnyBannerModule, ctx: BannerContext): BannerState {
	const available = module.precondition(ctx);
	const key = available === true ? (module.data.key?.(ctx) ?? '') : null;
	const cached = useSyncExternalStore(module.data.subscribe ?? noSubscribe, () =>
		available === true ? module.data.peek(ctx) : null,
	);
	const [settled, setSettled] = useState<Settled | null>(null);

	useEffect(() => {
		const load = module.data.load;
		if (key === null || !load) return undefined;
		const controller = new AbortController();
		const run = () => {
			void load(ctx, controller.signal)
				.catch(() => null)
				.then((data) => {
					if (!controller.signal.aborted) setSettled({ key, data });
				});
		};
		run();
		const onVisible = () => {
			if (document.visibilityState === 'visible') run();
		};
		document.addEventListener('visibilitychange', onVisible);
		window.addEventListener('online', run);
		return () => {
			controller.abort();
			document.removeEventListener('visibilitychange', onVisible);
			window.removeEventListener('online', run);
		};
		// `key` stands for everything in `ctx` that `load` reads.
	}, [module, key]);

	if (available === false) return { status: 'hidden' };
	if (available === 'pending') return { status: 'loading' };
	const current = settled?.key === key ? settled : null;
	const data = cached ?? current?.data ?? null;
	if (data !== null) return { status: 'ready', data };
	return module.data.load && !current ? { status: 'loading' } : { status: 'hidden' };
}

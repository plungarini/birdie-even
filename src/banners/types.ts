import type { FunctionComponent } from 'react';
import type { NavigateFunction } from 'react-router';
import type { Place } from '../place';
import type { getJournalState } from '../journal';

export type OpenBirdHandler = (
	scientificName: string,
	commonName: string,
	imageUrl: string | null,
	imageCredit?: string | null,
) => void;

export interface BannerContext {
	/** Preferences were read (or we gave up waiting). Before that `place` is unknown, not absent. */
	ready: boolean;
	/** Null until the user shares a location. */
	place: Place | null;
	/** Glasses reminders are on; null until the widget settings are read. */
	notifyOn: boolean | null;
	journal: ReturnType<typeof getJournalState>;
}

export interface BannerActions {
	navigate: NavigateFunction;
	openBird: OpenBirdHandler;
}

export interface BannerModule<D> {
	id: string;
	/** Legacy, ignored: the position is decided in `registry.ts` (see README, "Order"). */
	order?: number;
	/** While the precondition holds, jump above the pinned cards (only cards visible at launch). */
	priority?: boolean;
	/** No placeholder while `'pending'` or loading: the slide appears only once there is data. */
	hideWhileLoading?: boolean;
	/** `true`: may show. `false`: left out. `'pending'`: can't tell yet, keep a placeholder. */
	precondition(ctx: BannerContext): boolean | 'pending';
	data: {
		/** A change of key reloads. Defaults to a constant. */
		key?(ctx: BannerContext): string;
		/** Called when `peek` may return something new. */
		subscribe?(listener: () => void): () => void;
		/** Synchronous cached value. Must return the same reference while nothing changed. */
		peek(ctx: BannerContext): D | null;
		/** Lazy fetch, run after first paint. Resolve null when there is nothing to show; never reject. */
		load?(ctx: BannerContext, signal: AbortSignal): Promise<D | null>;
	};
	Component: FunctionComponent<{ data: D; ctx: BannerContext; actions: BannerActions }>;
	/** Whole-card tap. Without it the card is not interactive. */
	action?: {
		label(data: D): string;
		run(data: D, actions: BannerActions): void;
		/** Runs on pointer down, to warm whatever `run` opens. */
		prefetch?(data: D): void;
	};
}

// The registry holds modules of different data types; each one only ever receives its own data.
export type AnyBannerModule = BannerModule<any>;

export function defineBanner<D>(module: BannerModule<D>): BannerModule<D> {
	return module;
}

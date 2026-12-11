// What a slide shows, from the module's precondition and its data.
import type { AnyBannerModule } from '../types';

export type BannerState = { status: 'hidden' } | { status: 'loading' } | { status: 'ready'; data: unknown };

/** `settled` is the finished `load` for the current key, null while there is none. */
export function bannerState(
	module: Pick<AnyBannerModule, 'data' | 'hideWhileLoading'>,
	available: boolean | 'pending',
	cached: unknown,
	settled: { data: unknown } | null,
): BannerState {
	if (available === false) return { status: 'hidden' };
	const waiting: BannerState = { status: module.hideWhileLoading ? 'hidden' : 'loading' };
	if (available === 'pending') return waiting;
	const data = cached ?? settled?.data ?? null;
	if (data !== null) return { status: 'ready', data };
	return module.data.load && !settled ? waiting : { status: 'hidden' };
}

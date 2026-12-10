import type { AnyBannerModule, BannerActions, BannerContext } from '../types';
import type { BannerState } from './useBanner';

// One carousel slide. The whole-card action is a button laid under the content, so a banner may
// hold buttons of its own (class `banner-hit`) without nesting interactive elements.
export function BannerSlot({
	module,
	state,
	ctx,
	actions,
	single,
}: {
	module: AnyBannerModule;
	state: Exclude<BannerState, { status: 'hidden' }>;
	ctx: BannerContext;
	actions: BannerActions;
	single: boolean;
}) {
	const size = `banner-slot ${single ? 'w-full' : 'w-[88%]'}`;
	if (state.status === 'loading') {
		return <div className={`${size} birdie-skeleton`} data-banner={module.id} aria-hidden='true' />;
	}
	const { Component, action } = module;
	return (
		<div className={size} data-banner={module.id}>
			{action ?
				<button
					type='button'
					className='banner-action'
					aria-label={action.label(state.data)}
					onClick={() => action.run(state.data, actions)}
					onPointerDown={() => action.prefetch?.(state.data)}
				/>
			:	null}
			<div className='banner-content'>
				<Component data={state.data} ctx={ctx} actions={actions} />
			</div>
		</div>
	);
}

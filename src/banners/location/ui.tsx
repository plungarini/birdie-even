import { ChevronRight, MapPin } from 'lucide-react';
import { getBirdiePreferences, updateBirdiePreferences } from '../../preferences';
import { defineBanner } from '../types';

// Static invitation, shown only while no location is saved and the reminder was not turned off.
const DATA = {};

export const locationBanner = defineBanner<typeof DATA>({
	id: 'location',
	// `ctx.ready` means the preferences (this flag included) were read; the carousel re-renders on
	// every preference change, so reading the store here reacts at once.
	precondition: (ctx) => {
		if (ctx.place) return false;
		if (!ctx.ready) return 'pending';
		return !getBirdiePreferences().locationPromptDismissed;
	},
	data: { peek: () => DATA },
	Component: () => (
		<div className='banner-flow banner-flow--location'>
			<div className='banner-head'>
				<p className='banner-kicker'>Near you</p>
			</div>
			<p className='banner-title flex items-center gap-2'>
				<MapPin size={20} className='flex-none' aria-hidden='true' />
				Set your location
			</p>
			<p className='banner-body line-clamp-3'>
				Unlocks the bird of the day and how rare each species is around you.
			</p>
			<div className='banner-foot banner-foot--row'>
				<span className='banner-glass banner-chip banner-chip--chev'>
					Open settings
					<ChevronRight size={15} aria-hidden='true' />
				</span>
				<button
					type='button'
					className='banner-hit banner-hit-44 banner-text-button'
					onClick={(e) => {
						e.stopPropagation();
						updateBirdiePreferences({ locationPromptDismissed: true });
					}}
				>
					Don't show again
				</button>
			</div>
		</div>
	),
	action: {
		label: () => 'Set your location in settings',
		run: (_, { navigate }) => navigate('/settings?section=location'),
	},
});

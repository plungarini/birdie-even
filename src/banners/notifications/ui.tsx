import { Bell, ChevronRight } from 'lucide-react';
import { getBirdiePreferences, updateBirdiePreferences } from '../../preferences';
import { defineBanner } from '../types';

// Static invitation, shown only while glasses reminders are off and the card was not hidden.
const DATA = {};

export const notificationsBanner = defineBanner<typeof DATA>({
	id: 'notifications',
	// `ctx.notifyOn` is null until the widget settings are read (or the wait ran out, see useBannerContext).
	precondition: (ctx) => {
		if (ctx.notifyOn === null) return 'pending';
		if (ctx.notifyOn) return false;
		if (!ctx.ready) return 'pending';
		return !getBirdiePreferences().notifyPromptDismissed;
	},
	data: { peek: () => DATA },
	Component: () => (
		<div className="banner-flow banner-flow--notify">
			<div className="banner-head">
				<p className="banner-kicker">Reminders</p>
			</div>
			<p className="banner-title flex items-center gap-2">
				<Bell size={20} className="flex-none" aria-hidden="true" />
				Get a nudge to listen
			</p>
			<p className="banner-body line-clamp-3">
				A daily reminder on your glasses with the bird of the day, plus a streak reminder.
			</p>
			<div className="banner-foot banner-foot--row">
				<span className="banner-glass banner-chip banner-chip--chev">
					Open settings
					<ChevronRight size={15} aria-hidden="true" />
				</span>
				<button
					type="button"
					className="banner-hit banner-hit-44 banner-text-button"
					onClick={(e) => {
						e.stopPropagation();
						updateBirdiePreferences({ notifyPromptDismissed: true });
					}}
				>
					Don't show again
				</button>
			</div>
		</div>
	),
	action: {
		label: () => 'Set up reminders in settings',
		run: (_, { navigate }) => navigate('/settings?section=notifications'),
	},
});

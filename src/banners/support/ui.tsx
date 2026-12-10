import { ChevronRight, Coffee } from 'lucide-react';
import { localDayKey } from '../../place';
import { openExternal } from '../shared/open-external';
import { defineBanner } from '../types';

const URL = 'https://buymeacoffee.com/wheresbebo';
const MIN_SESSIONS = 3;
// One local day in this many: rare on purpose, never a nag.
const EVERY_N_DAYS = 7;

// Static card; whether it shows is decided by `precondition`.
const DATA = {};

// Stable hash of the day key (djb2), so the same day always gives the same answer. No storage.
function isSupportDay(dayKey: string): boolean {
	let h = 5381;
	for (let i = 0; i < dayKey.length; i += 1) h = ((h * 33) ^ dayKey.charCodeAt(i)) >>> 0;
	return h % EVERY_N_DAYS === 0;
}

export const supportBanner = defineBanner<typeof DATA>({
	id: 'support',
	order: 80,
	precondition: (ctx) =>
		ctx.journal.hydrated && ctx.journal.index.sessionIds.length >= MIN_SESSIONS && isSupportDay(localDayKey()),
	data: { peek: () => DATA },
	Component: () => (
		<div className='banner-flow banner-flow--support'>
			<div className='banner-head'>
				<p className='banner-kicker min-w-0 truncate'>Support Birdie</p>
			</div>
			<p className='banner-title'>Buy me a coffee</p>
			<p className='banner-body line-clamp-3'>
				Birdie is free and ad-free. A coffee helps keep it going.
			</p>
			<div className='banner-foot'>
				<span className='banner-glass banner-chip banner-chip--chev'>
					<Coffee size={14} aria-hidden='true' />
					Buy a coffee
					<ChevronRight size={15} aria-hidden='true' />
				</span>
			</div>
		</div>
	),
	action: {
		label: () => 'Support Birdie: buy me a coffee (opens in the browser)',
		run: () => openExternal(URL),
	},
});

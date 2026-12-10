import { ChevronRight } from 'lucide-react';
import { openExternal } from '../shared/open-external';
import { defineBanner } from '../types';

const URL = 'https://bio.pietro.lungarini.it/evenhub-apps/';

// Static card, always last.
const DATA = {};

export const evenhubAppsBanner = defineBanner<typeof DATA>({
	id: 'evenhub-apps',
	order: 90,
	precondition: () => true,
	data: { peek: () => DATA },
	Component: () => (
		<div className='banner-flow banner-flow--apps'>
			<div className='banner-head'>
				<p className='banner-kicker min-w-0 truncate'>More from the maker</p>
			</div>
			<p className='banner-title'>My Even Hub apps</p>
			<p className='banner-body line-clamp-3'>
				Birdie is one of several apps I build for the Even G2 glasses. See them all.
			</p>
			<div className='banner-foot'>
				<span className='banner-glass banner-chip banner-chip--chev'>
					See all apps
					<ChevronRight size={15} aria-hidden='true' />
				</span>
			</div>
		</div>
	),
	action: {
		label: () => 'See all my Even Hub apps (opens in the browser)',
		run: () => openExternal(URL),
	},
});

import { Bird, ChevronRight } from 'lucide-react';
import {
	getJournalIndex,
	orderedLifeList,
	subscribeJournal,
	type JournalIndex,
	type JournalLifeListEntry,
} from '../../journal';
import { useBrokenImages } from '../../webview/useBrokenImages';
import { displayCommonName } from '../../webview/utils';
import { prefetchBird } from '../shared/prefetch';
import { defineBanner, type BannerActions } from '../types';

const MAX_BIRDS = 3;

// Memoised per journal index: `peek` must keep returning the same reference.
const memo = new WeakMap<JournalIndex, JournalLifeListEntry[]>();

function recentBirds(): JournalLifeListEntry[] | null {
	const index = getJournalIndex();
	let recent = memo.get(index);
	if (!recent) {
		recent = orderedLifeList(index).slice(0, MAX_BIRDS);
		memo.set(index, recent);
	}
	return recent.length > 0 ? recent : null;
}

function BirdTile({ entry, openBird }: { entry: JournalLifeListEntry; openBird: BannerActions['openBird'] }) {
	const [broken, markBroken] = useBrokenImages();
	const name = displayCommonName(entry);
	const image = entry.image_url && !broken.has(entry.image_url) ? entry.image_url : null;
	return (
		<button
			type='button'
			className='banner-glass banner-tile banner-hit'
			onClick={() => openBird(entry.scientific_name, name, entry.image_url || null)}
			onPointerDown={() => prefetchBird(entry.scientific_name)}
		>
			<span className='relative flex min-h-0 w-full flex-1 items-center justify-center bg-white/10'>
				{image ?
					<img
						src={image}
						alt=''
						className='absolute inset-0 h-full w-full object-cover'
						onError={() => markBroken(image)}
					/>
				:	<Bird size={22} className='text-white' aria-hidden='true' />}
			</span>
			{/* Always two lines tall, so the pictures line up. */}
			<span className='block h-[2.6rem] w-full px-1.5 pt-1'>
				<span className='line-clamp-2 break-words text-[0.8125rem] font-medium leading-[1.2] text-white'>{name}</span>
			</span>
		</button>
	);
}

export const recentlyHeardBanner = defineBanner<JournalLifeListEntry[]>({
	id: 'recent',
	order: 40,
	precondition: (ctx) => (ctx.journal.hydrated ? recentBirds() !== null : ctx.ready ? false : 'pending'),
	data: { subscribe: subscribeJournal, peek: recentBirds },
	Component: ({ data, actions }) => (
		<div className='banner-flow banner-flow--recent'>
			<div className='banner-head'>
				<p className='banner-kicker min-w-0'>Recently heard</p>
				<span className='banner-glass banner-chip banner-chip--chev' aria-hidden='true'>
					Life list
					<ChevronRight size={15} />
				</span>
			</div>
			{/* Always three columns: one or two birds keep their size and stay left. */}
			<div className='grid min-h-0 flex-1 grid-cols-3 grid-rows-1 gap-2'>
				{data.map((entry) => (
					<BirdTile key={entry.scientific_name} entry={entry} openBird={actions.openBird} />
				))}
			</div>
		</div>
	),
	action: {
		label: () => 'Recently heard: open the life list',
		run: (_, { navigate }) => navigate('/journal?tab=lifelist'),
	},
});

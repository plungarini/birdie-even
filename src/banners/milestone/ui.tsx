import { Bird, Flame } from 'lucide-react';
import {
	getJournalIndex,
	orderedLifeList,
	selectStats,
	subscribeJournal,
	type JournalIndex,
	type JournalLifeListEntry,
} from '../../journal';
import { useBrokenImages } from '../../webview/useBrokenImages';
import { displayCommonName } from '../../webview/utils';
import { defineBanner } from '../types';
import { nextMilestone, previousMilestone } from '../../../server/shared/milestones';
import { countSize, formatCount } from './count';

/*
 * Visibility rule (tune here). The card shows only when the life list has at least one species AND
 *  - the next milestone is at most APPROACH_WINDOW species away, or
 *  - a milestone was passed (previous milestone > 0) at most JUST_PASSED_WINDOW species ago.
 * Everywhere else it is hidden, so it is not an always-visible card.
 */
const APPROACH_WINDOW = 5;
const JUST_PASSED_WINDOW = 3;

/** Recently added species shown as the avatar stack. */
const MAX_AVATARS = 3;
/** "+N this week" counts species first identified within this many days. */
const WEEK_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

const RING_SIZE = 80;
const RING_STROKE = 6;
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

interface Milestone {
	species: number;
	/** The milestone being worked towards. */
	next: number;
	/** The one before it (0 at first). */
	prev: number;
	/** Consecutive active weeks; 0 or 1 shows no chip. */
	weeks: number;
	/** The newest life-list species, newest first. */
	latest: JournalLifeListEntry[];
	/** Species first identified in the last WEEK_DAYS days. */
	thisWeek: number;
}

// Memoised per journal index: `peek` must keep returning the same reference.
const memo = new WeakMap<JournalIndex, Milestone | null>();

function build(index: JournalIndex): Milestone | null {
	const list = orderedLifeList(index);
	const species = list.length;
	if (species < 1) return null;
	const next = nextMilestone(species);
	const prev = previousMilestone(species);
	const near = next - species <= APPROACH_WINDOW;
	const justPassed = prev > 0 && species - prev <= JUST_PASSED_WINDOW;
	if (!near && !justPassed) return null;
	const since = Date.now() - WEEK_DAYS * DAY_MS;
	return {
		species,
		next,
		prev,
		weeks: selectStats(index).weekStreak.current,
		latest: list.slice(0, MAX_AVATARS),
		thisWeek: list.filter((entry) => entry.firstIdentifiedAt >= since).length,
	};
}

function peek(): Milestone | null {
	const index = getJournalIndex();
	if (!memo.has(index)) memo.set(index, build(index));
	return memo.get(index) ?? null;
}

function Avatar({ entry }: { entry: JournalLifeListEntry }) {
	const [broken, markBroken] = useBrokenImages();
	const image = entry.image_url && !broken.has(entry.image_url) ? entry.image_url : null;
	return (
		<span className='milestone-avatar'>
			{image ?
				<img src={image} alt='' className='h-full w-full object-cover' onError={() => markBroken(image)} />
			:	<Bird size={16} aria-hidden='true' />}
		</span>
	);
}

export const milestoneBanner = defineBanner<Milestone>({
	id: 'milestone',
	order: 45,
	precondition: (ctx) =>
		ctx.journal.hydrated ? peek() !== null : ctx.ready ? false : 'pending',
	data: { subscribe: subscribeJournal, peek },
	Component: ({ data }) => {
		const { species, next, prev, weeks, latest, thisWeek } = data;
		const fraction = Math.min(1, Math.max(0, (species - prev) / (next - prev)));
		const remaining = next - species;
		return (
			<div className='banner-flow banner-flow--milestone'>
				<div className='banner-head'>
					<p className='banner-kicker min-w-0 truncate'>Life list</p>
					{weeks >= 2 ?
						<span className='banner-glass banner-chip milestone-chip'>
							<Flame size={14} aria-hidden='true' className='flex-none' />
							<span className='milestone-chip__text'>{formatCount(weeks)}-week streak</span>
						</span>
					:	null}
				</div>
				<div className='milestone-main'>
					<div
						className='milestone-ring'
						role='progressbar'
						aria-label={`Progress to ${formatCount(next)} species`}
						aria-valuemin={prev}
						aria-valuemax={next}
						aria-valuenow={species}
					>
						<svg viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`} aria-hidden='true'>
							<circle
								cx={RING_SIZE / 2}
								cy={RING_SIZE / 2}
								r={RING_RADIUS}
								fill='none'
								stroke='rgba(255,255,255,0.25)'
								strokeWidth={RING_STROKE}
							/>
							<circle
								cx={RING_SIZE / 2}
								cy={RING_SIZE / 2}
								r={RING_RADIUS}
								fill='none'
								stroke='#fff'
								strokeWidth={RING_STROKE}
								strokeLinecap='round'
								strokeDasharray={RING_CIRCUMFERENCE}
								strokeDashoffset={RING_CIRCUMFERENCE * (1 - fraction)}
								transform={`rotate(-90 ${RING_SIZE / 2} ${RING_SIZE / 2})`}
							/>
						</svg>
						<span className='milestone-count'>
							<span className={`milestone-count__n milestone-count__n--${countSize(species)}`}>{formatCount(species)}</span>
							<span className='banner-credit'>species</span>
						</span>
					</div>
					<p className='banner-body milestone-remaining'>
						{formatCount(remaining)} more to reach <span className='whitespace-nowrap'>{formatCount(next)}</span>
					</p>
				</div>
				<div className='milestone-foot'>
					<div className='milestone-stack' role='group' aria-label={`Latest: ${latest.map((e) => displayCommonName(e)).join(', ')}`}>
						{latest.map((entry) => (
							<Avatar key={entry.scientific_name} entry={entry} />
						))}
					</div>
					{thisWeek > 0 ?
						<span className='banner-glass banner-chip milestone-chip'>
							<span className='milestone-chip__text'>+{formatCount(thisWeek)} this week</span>
						</span>
					:	null}
				</div>
			</div>
		);
	},
	action: {
		label: (data) => `Life list: ${formatCount(data.species)} species. Open the life list`,
		run: (_, { navigate }) => navigate('/journal?tab=lifelist'),
	},
});

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { getJournalState, orderedLifeList, selectStats, subscribeJournal } from '../../journal';
import { toIntlLocale } from '../../place';
import { formatCompactNumber, formatListenTime, getLivePoints, subscribePoints } from '../../points';
import { getBirdiePreferences, subscribePreferences } from '../../preferences';
import { PointsBurst } from '../PointsBurst';

function Tile({
	label,
	value,
	sub,
	pulse = false,
	className = '',
}: {
	label: string;
	value: string;
	sub: string;
	pulse?: boolean;
	className?: string;
}) {
	return (
		<div className={`min-w-0 border-border px-3.5 py-3 ${className}`}>
			<p className='birdie-section-kicker'>{label}</p>
			<p
				className={`mt-1.5 truncate text-[1.5rem] font-medium leading-none tabular-nums text-text ${
					pulse ? 'birdie-stat-pulse' : ''
				}`}
			>
				{value}
			</p>
			<p className='mt-1.5 truncate text-detail tabular-nums text-text-dim'>{sub}</p>
		</div>
	);
}

export function StatsGrid() {
	const journal = useSyncExternalStore(subscribeJournal, getJournalState, getJournalState);
	const points = useSyncExternalStore(subscribePoints, getLivePoints, getLivePoints);
	const { locale } = useSyncExternalStore(subscribePreferences, getBirdiePreferences, getBirdiePreferences);
	const index = journal.index;
	const stats = selectStats(index);
	const species = orderedLifeList(index).length;
	const { current, best } = stats.weekStreak;

	// Celebrate whenever the Points value goes up (not when the journal first loads).
	const prev = useRef<number | null>(journal.hydrated ? points : null);
	const [pulseKey, setPulseKey] = useState(0);
	useEffect(() => {
		if (!journal.hydrated) return;
		if (prev.current !== null && points > prev.current) setPulseKey((k) => k + 1);
		prev.current = points;
	}, [points, journal.hydrated]);

	const empty = [species, points, stats.totalListenMs, stats.sessionCount, current, best].every((v) => v === 0);
	if (empty) return null;

	const intlLocale = toIntlLocale(locale);

	return (
		<section aria-label='Stats' className='birdie-surface-card grid grid-cols-2'>
			<Tile
				label='Listening'
				value={formatListenTime(stats.totalListenMs)}
				sub={`${stats.sessionCount} ${stats.sessionCount === 1 ? 'session' : 'sessions'}`}
				className='border-b border-r'
			/>
			<Tile
				label='Species'
				value={formatCompactNumber(species, intlLocale)}
				sub='in life list'
				className='border-b'
			/>
			<Tile label='Week streak' value={`${current} wk`} sub={`Best ${best} wk`} className='border-r' />
			<div key={pulseKey} className='relative min-w-0'>
				<Tile
					label='Points'
					value={formatCompactNumber(points, intlLocale)}
					sub='Score'
					pulse={pulseKey > 0}
				/>
				{pulseKey > 0 && <PointsBurst seed={pulseKey} />}
			</div>
		</section>
	);
}

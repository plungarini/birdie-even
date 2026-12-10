import { allIcons } from 'even-toolkit/web';
import { useEffect, useState, useSyncExternalStore } from 'react';
import type { JournalSession } from '../../journal';
import { toIntlLocale } from '../../place';
import { formatCompactNumber } from '../../points/format';
import { getBirdiePreferences, subscribePreferences } from '../../preferences';
import { fetchCity } from '../../net/reverse-geocode';
import { formatLocalizedDateTime } from '../utils';

const IcChevronUp = allIcons['guide-chevron-small-drill-up'];

function formatLocationLabel(session: JournalSession, city?: string | null): string {
	if (session.location) {
		if (city) return city;
		return `${session.location.lat.toFixed(2)}°, ${session.location.lon.toFixed(2)}°`;
	}
	switch (session.locationStatus) {
		case 'denied':
			return 'Location off';
		case 'unavailable':
			return 'No location';
		case 'pending':
			return 'Location pending';
		default:
			return 'No location';
	}
}

const formatDuration = (seconds: number): string => {
	// seconds
	if (seconds < 60) {
		return `${seconds}s`;
	}

	// minutes
	if (seconds < 3600) {
		const mins = Math.floor(seconds / 60);
		const secs = seconds % 60;
		return `${mins}m${secs > 0 ? ` ${secs}s` : ''}`;
	}

	// hours
	const hours = Math.floor(seconds / 3600);
	const mins = Math.floor((seconds % 3600) / 60);
	const hoursPart = `${hours}h`;
	const minsPart = mins > 0 ? ` ${mins}m` : '';
	return hoursPart + minsPart;
};

export function SessionHeader({
	session,
	expanded,
	showCity = false,
}: {
	session: JournalSession;
	expanded: boolean;
	showCity?: boolean;
}) {
	const [city, setCity] = useState<string | null>(null);
	const { locale } = useSyncExternalStore(subscribePreferences, getBirdiePreferences, getBirdiePreferences);
	const points = session.points?.total ?? 0;

	useEffect(() => {
		if (!showCity || !session.location) return;
		let cancelled = false;
		const { locale } = getBirdiePreferences();
		void fetchCity(session.location.lat, session.location.lon, locale).then((resolved) => {
			if (!cancelled) setCity(resolved);
		});
		return () => { cancelled = true; };
	}, [showCity, session.location, locale]);

	const count = session.detections.length;
	const duration =
		session.startedAt && session.endedAt ?
			Math.round((session.endedAt - session.startedAt) / 1000)
		:	0;
	const formattedDuration = formatDuration(duration);

	return (
		<div className='flex w-full items-center gap-3'>
			<div className='min-w-0 flex-1'>
				<p className='truncate text-normal-title text-text'>
					{formatLocalizedDateTime(session.startedAt)}
				</p>
				<p className='mt-1 flex items-center gap-1 whitespace-nowrap text-detail tabular-nums text-text-dim'>
					<span className='truncate'>
						{formatLocationLabel(session, showCity ? city : null)}
					</span>
					<span className='flex-none'>
						{' · '}
						{formattedDuration}
						{' · '}
						{count === 0 ? 'No birds' : `${count} bird${count === 1 ? '' : 's'}`}
						{points > 0 && ` · +${formatCompactNumber(points, toIntlLocale(locale))} pts`}
					</span>
				</p>
			</div>
			<span
				aria-hidden
				className={`flex-none text-text-dim transition-transform duration-200 ${expanded ? 'rotate-180' : 'rotate-90'}`}
			>
				<IcChevronUp width={16} height={16} />
			</span>
		</div>
	);
}

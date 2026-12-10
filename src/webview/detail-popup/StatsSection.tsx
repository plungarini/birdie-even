import { Card } from 'even-toolkit/web';
import type { BirdDetail, PersonalStats } from '../../net/detail-types';
import { pluralize } from './shared';

export function StatsSection({
	detail,
	personalStats,
}: {
	detail: BirdDetail;
	personalStats?: PersonalStats | null;
}) {
	const hasGlobalStats = detail.stats.globalObservationsCount !== null ||
		detail.stats.recordingsAvailable !== null;
	const hasPersonalStats = personalStats !== null && personalStats !== undefined;
	if (!hasGlobalStats && !hasPersonalStats) return null;

	return (
		<Card padding='none' className='birdie-surface-card'>
			<div className='birdie-card-body'>
				<p className='birdie-section-kicker mb-1'>Stats</p>
				<dl className='m-0 divide-y divide-border'>
					{detail.stats.globalObservationsCount !== null && (
						<StatRow
							label='Global observations'
							value={detail.stats.globalObservationsCount.toLocaleString()}
						/>
					)}
					{detail.stats.recordingsAvailable !== null && (
						<StatRow label='Recordings available' value={detail.stats.recordingsAvailable} />
					)}
					{personalStats && (
						<>
							<StatRow
								label="You've spotted it"
								value={`${personalStats.detectionCount} ${pluralize(personalStats.detectionCount, 'time')}`}
							/>
							<StatRow
								label='First spotted'
								value={new Date(personalStats.firstIdentifiedAt).toLocaleDateString()}
							/>
							<StatRow
								label='Last spotted'
								value={new Date(personalStats.lastDetectedAt).toLocaleDateString()}
							/>
						</>
					)}
				</dl>
			</div>
		</Card>
	);
}

function StatRow({ label, value }: { label: string; value: string | number }) {
	return (
		<div className='flex items-center justify-between gap-3 py-2 text-detail'>
			<dt className='text-text-dim'>{label}</dt>
			<dd className='m-0 tabular-nums text-text'>{value}</dd>
		</div>
	);
}

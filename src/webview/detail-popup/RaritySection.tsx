import { Card } from 'even-toolkit/web';
import type { BirdDetail } from '../../net/detail-types';
import { RarityBadge } from '../RarityBadge';
import { pluralize } from './shared';

export function RaritySection({ detail }: { detail: BirdDetail }) {
	if (!detail.rarity) return null;
	const r = detail.rarity;

	return (
		<Card padding='none' className='birdie-surface-card'>
			<div className='birdie-card-body'>
				<div className='mb-2 flex items-center justify-between gap-3'>
					<p className='birdie-section-kicker'>Rarity</p>
					<RarityBadge tier={r.tier} size='md' />
				</div>
				<div>
					{r.localCount90d !== undefined && (
						<p className='text-detail text-text-dim'>
							{r.localCount90d === 0 ?
								'No iNaturalist sightings logged nearby'
							:	`Seen ${r.localCount90d} ${pluralize(r.localCount90d, 'time')} nearby`}{' '}
							in the last 90 days
						</p>
					)}
					{r.lastSeenNearby && (
						<p className='text-detail text-text-dim mt-0.5'>
							Last seen {r.lastSeenNearby.date}
							{r.lastSeenNearby.placeName ?
								` at ${r.lastSeenNearby.placeName}`
							:	''}
							{' · '}
							{r.lastSeenNearby.distanceKm} km away
						</p>
					)}
				</div>
			</div>
		</Card>
	);
}

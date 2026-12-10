import { Card } from 'even-toolkit/web';
import type { BirdDetail } from '../../net/detail-types';

export function MapSection({ detail }: { detail: BirdDetail }) {
	if (!detail.map || detail.map.nearbyPins.length === 0) return null;
	const m = detail.map;

	return (
		<Card padding='none' className='birdie-surface-card'>
			<div className='birdie-card-body'>
				<p className='birdie-section-kicker mb-1'>Nearby sightings</p>
				<ul className='m-0 list-none divide-y divide-border p-0'>
					{m.nearbyPins.slice(0, 5).map((pin, i) => (
						<li key={i} className='flex items-center justify-between gap-3 py-2 text-detail'>
							<span className='min-w-0 truncate text-text'>
								{pin.placeName ?? 'Unnamed place'}
							</span>
							<span className='flex-none tabular-nums text-text-dim'>{pin.date}</span>
						</li>
					))}
				</ul>
			</div>
		</Card>
	);
}

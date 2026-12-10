import { Card } from 'even-toolkit/web';
import type { BirdDetail } from '../../net/detail-types';

export function DescriptionSection({ detail }: { detail: BirdDetail }) {
	const { taglineShort, descriptionLong, descriptionIsFallback } =
		detail.description;
	const longText = descriptionLong?.trim() || null;
	const shortText = taglineShort?.trim() || null;
	const bodyText = longText ?? shortText;

	if (!bodyText) {
		return (
			<Card padding='none' className='birdie-surface-card'>
				<div className='birdie-card-body'>
					<p className='birdie-section-kicker mb-2'>About</p>
					<p className='text-detail text-text-dim'>
						No description available from Wikipedia for this species.
					</p>
				</div>
			</Card>
		);
	}

	return (
		<Card padding='none' className='birdie-surface-card'>
			<div className='birdie-card-body'>
				<p className='birdie-section-kicker mb-2'>About</p>
				<div className='flex flex-col gap-2'>
					{bodyText
						.split('\n')
						.filter(Boolean)
						.map((para, i) => (
							<p
								key={i}
								className='text-normal-body text-text leading-relaxed'
							>
								{para}
							</p>
						))}
					{descriptionIsFallback && longText && (
						<p className='text-detail text-text-dim'>
							(Description from iNaturalist)
						</p>
					)}
				</div>
				{/* {wikipediaUrl && (
					<a
						href={wikipediaUrl}
						target='_blank'
						rel='noopener noreferrer'
						className='text-detail font-medium text-accent hover:underline'
					>
						Read more on Wikipedia →
					</a>
				)} */}
			</div>
		</Card>
	);
}

import { getCachedBirdOfTheDay, subscribeBirdOfTheDay } from './day-cache';
import { ensureBirdOfTheDay } from './ensure';
import { previewPhotoUrl } from './preview-url';
import type { BirdOfTheDay } from './types';
import { localDayKey, placeKey } from '../../place';
import { getJournalIndex } from '../../journal';
import { useBrokenImages } from '../../webview/useBrokenImages';
import { prefetchBird } from '../shared/prefetch';
import { defineBanner } from '../types';

function Card({ data: bird }: { data: BirdOfTheDay }) {
	// Remembered by URL, so a new bird gets a fresh attempt.
	const [broken, markBroken] = useBrokenImages();
	const today = localDayKey();
	const journal = getJournalIndex();
	const heard = journal.stats?.botdHeardDays?.includes(today) ?? false;
	const isNew = !journal.lifeList?.[bird.scientificName];
	const small = previewPhotoUrl(bird.photoUrl);
	const preview = small && !broken.has(small) ? small : null;
	const photo = bird.photoUrl && !broken.has(bird.photoUrl) ? bird.photoUrl : null;

	return (
		// The flowing background shows while the photo loads and stands in when it can't.
		<div className='banner-flow banner-flow--botd'>
			{photo ?
				<>
					{/* Under the sharp photo, which paints over it once it has loaded. */}
					{preview ?
						<img
							src={preview}
							alt=''
							className='absolute inset-0 h-full w-full object-cover'
							onError={() => markBroken(preview)}
						/>
					:	null}
					<img
						src={photo}
						alt=''
						className='absolute inset-0 h-full w-full object-cover'
						onError={() => markBroken(photo)}
					/>
					<div className='absolute inset-0 bg-black/60' aria-hidden='true' />
				</>
			:	null}
			<div className='relative flex min-h-0 flex-1 flex-col'>
				<div className='banner-head'>
					<p className='banner-kicker min-w-0'>Bird of the day</p>
					<span className={`banner-glass banner-chip ${heard ? 'banner-chip--solid' : ''}`}>
						{heard ? 'Heard today · +25' : isNew ? 'New for you' : 'Listen for it'}
					</span>
				</div>
				<p className='banner-title line-clamp-1'>{bird.commonName}</p>
				{bird.fact ?
					<p className='banner-body line-clamp-3'>{bird.fact.text}</p>
				:	null}
				{photo && bird.photoAttribution ?
					<div className='banner-foot'>
						<p className='banner-credit line-clamp-1'>{bird.photoAttribution}</p>
					</div>
				:	null}
			</div>
		</div>
	);
}

export const birdOfTheDayBanner = defineBanner<BirdOfTheDay>({
	id: 'botd',
	order: 20,
	precondition: (ctx) => ctx.place !== null,
	hideWhileLoading: true, // no placeholder: the card appears with today's pick or not at all
	data: {
		key: (ctx) => `${placeKey(ctx.place!)}|${localDayKey()}`,
		subscribe: subscribeBirdOfTheDay,
		peek: () => getCachedBirdOfTheDay(),
		load: (_, signal) => ensureBirdOfTheDay(signal),
	},
	Component: Card,
	action: {
		label: (bird) => `Bird of the day: ${bird.commonName}. Open details`,
		run: (bird, { openBird }) => openBird(bird.scientificName, bird.commonName, bird.photoUrl || null, bird.photoAttribution),
		prefetch: (bird) => prefetchBird(bird.scientificName),
	},
});

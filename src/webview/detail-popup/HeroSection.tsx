import type { BirdDetail, RarityTier } from '../../net/detail-types';
import { RarityBadge } from '../RarityBadge';
import { useBrokenImages } from '../useBrokenImages';

// Eased stops, so the photo dissolves into the sheet with no visible edge.
const FADE = `linear-gradient(to top, ${[
	[100, 0],
	[92, 14],
	[78, 26],
	[52, 38],
	[24, 50],
	[8, 60],
	[0, 70],
]
	.map(([alpha, at]) => `color-mix(in srgb, var(--color-bg) ${alpha}%, transparent) ${at}%`)
	.join(', ')})`;

// BirdNET's species images come without their author's name.
const BIRDNET_PHOTO = /birdnet\.cornell\.edu|\/bird-image\//;

/** Photo, names and rarity. Shared by the loaded, loading and failed states. */
export function HeroHeader({
	name,
	scientificName,
	imageUrl,
	imageCredit,
	fallbackImageUrl,
	fallbackCredit,
	tier,
}: {
	name: string | null;
	scientificName: string;
	imageUrl: string | null;
	/** Attribution of `imageUrl`, as its licence asks. */
	imageCredit?: string | null;
	fallbackCredit?: string | null;
	/** Shown when `imageUrl` does not load. */
	fallbackImageUrl?: string | null;
	tier?: RarityTier | null;
}) {
	const [broken, markBroken] = useBrokenImages();
	const photo = [imageUrl, fallbackImageUrl].find((url) => url && !broken.has(url)) ?? null;

	const credit =
		photo &&
		((photo === imageUrl && imageCredit) ||
			(photo === fallbackImageUrl && fallbackCredit) ||
			(BIRDNET_PHOTO.test(photo) ? 'Photo via BirdNET' : null));

	return (
		<div>
			{photo && (
				<div className='relative -z-10 -mx-4 -mt-4 h-70'>
					<img
						src={photo}
						alt={name ?? scientificName}
						className='h-full w-full object-cover'
						onError={() => markBroken(photo)}
					/>
					{/* 1px past the photo, so no hairline shows through on fractional pixels. */}
					<div
						className='pointer-events-none absolute inset-x-0 top-0 -bottom-px'
						style={{ background: FADE }}
					/>
				</div>
			)}
			<div className={`relative flex items-start justify-between gap-3 ${photo ? '-mt-14' : ''}`}>
				<div className='min-w-0 flex-1'>
					<h2 className='text-xl font-semibold text-text leading-tight'>
						{name ?? scientificName}
					</h2>
					{name && <p className='text-detail italic text-text-dim mt-0.5'>{scientificName}</p>}
				</div>
				{tier && <RarityBadge tier={tier} size='md' />}
			</div>
			{/* Below the names, on the solid sheet: text-dim is too faint for AA at this size. */}
			{credit && <p className='mt-1 text-[0.6875rem] leading-snug text-text/75'>{credit}</p>}
		</div>
	);
}

export function HeroSection({
	detail,
	fallbackImageUrl,
	fallbackCredit,
}: {
	detail: BirdDetail;
	fallbackImageUrl?: string | null;
	fallbackCredit?: string | null;
}) {
	return (
		<HeroHeader
			name={detail.identity.commonName}
			scientificName={detail.identity.scientificName}
			imageUrl={detail.media.heroPhoto?.url ?? null}
			imageCredit={detail.media.heroPhoto?.attribution}
			fallbackImageUrl={fallbackImageUrl}
			fallbackCredit={fallbackCredit}
			tier={detail.rarity?.tier}
		/>
	);
}

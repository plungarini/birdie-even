import type { RarityTier } from '../net/detail-types';

const LABELS: Record<RarityTier, string> = {
	very_common: 'Very common',
	common: 'Common',
	uncommon: 'Uncommon',
	rare: 'Rare',
	legendary: 'Legendary',
};

// One shape per tier, so tiers stay distinct without colour.
const ICONS: Record<RarityTier, string> = {
	very_common: 'M8 4.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7Z',
	common: 'M13.5 2.5C7 2.5 3 5.500 3 10c0 1 .2 1.800.5 2.500L2 14l1 .8 1.600-1.600c.7.4 1.500.6 2.400.6 4.500 0 6.500-4.800 6.500-11.300Z',
	uncommon: 'M8 1.5 14 8l-6 6.5L2 8Z',
	rare: 'M8 .8 10 6l5.2 2-5.200 2L8 15.2 6 10 .8 8 6 6Z',
	legendary: 'M1.500 4.5 5 7.5 8 2l3 5.500 3.500-3L13 12H3ZM3 13h10v1.500H3Z',
};

export function RarityBadge({
	tier,
	size = 'sm',
}: {
	tier: RarityTier;
	size?: 'sm' | 'md';
}) {
	return (
		<span className={`rarity-badge rarity-badge--${tier} rarity-badge--${size}`}>
			<svg viewBox='0 0 16 16' fill='currentColor' aria-hidden='true'>
				<path d={ICONS[tier]} />
			</svg>
			<span>
				<span className='sr-only'>Rarity: </span>
				{LABELS[tier]}
			</span>
		</span>
	);
}

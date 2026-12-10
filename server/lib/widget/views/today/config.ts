import type { RarityTier } from '../../../../types';

export const TODAY_COPY = {
	/** An earlier bird, shown while today's cannot be had. */
	earlier: 'Earlier bird',
	dawn: { today: 'Dawn today', tomorrow: 'Dawn tomorrow' },
} as const;

export const RARITY_TEXT: Record<RarityTier, string> = {
	legendary: 'Legendary',
	rare: 'Rare',
	uncommon: 'Uncommon',
	common: 'Common',
	very_common: 'Very common',
};

// Bird taxonomy facts used by the bird-of-the-day rules. Data, not tuning: these describe birds
// (iNaturalist taxon ids), so they are not part of BotdConfig.

export const PASSERIFORMES = 7251;

/** How much a bird of this order is worth listening for (iNaturalist taxon ids). */
export const VOCAL_BY_ORDER: Record<number, number> = {
	[PASSERIFORMES]: 1,
	1623: 0.9, // cuckoos
	17550: 0.8, // woodpeckers, barbets
	19350: 0.5, // owls: great voices, heard at night
	2708: 0.6, // pigeons
	2114: 0.6, // kingfishers, bee-eaters
	525653: 0.6, // hoopoes, hornbills
	18874: 0.6, // parrots
	20715: 0.6, // trogons
	793433: 0.6, // turacos
	573: 0.5, // pheasants, partridges
	4: 0.4, // rails, cranes
	1583761: 0.4, // swifts, hummingbirds
	67573: 0.5, // nightjars
	3686: 0.4, // mousebirds
	67561: 0.35, // waders, gulls
};

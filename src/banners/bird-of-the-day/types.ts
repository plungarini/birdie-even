export interface BirdOfTheDayFact {
	text: string;
	source: 'wikipedia';
	url?: string;
}

export interface BirdOfTheDay {
	/** Local calendar day, 'YYYY-MM-DD'. */
	day: string;
	scientificName: string;
	commonName: string;
	photoUrl: string;
	photoAttribution: string | null;
	photoLicense: string | null;
	/** Research-grade observations of this species nearby this month. */
	observationCount: number;
	fact: BirdOfTheDayFact | null;
	/** Set when the app picked on its own because the worker could not answer. */
	source?: 'local';
}

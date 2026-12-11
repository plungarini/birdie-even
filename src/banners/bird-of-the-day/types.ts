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
	fact: BirdOfTheDayFact | null;
}

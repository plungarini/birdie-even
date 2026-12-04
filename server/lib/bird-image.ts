export function buildBirdImageUrl(scientificName: string): string {
	return `https://birdnet.cornell.edu/taxonomy/api/image/${encodeURIComponent(scientificName)}?size=medium`;
}

// Birds that are "wild" to iNaturalist but not worth listening for. Shared by the worker and the
// app's local fallback.

// Domestic and feral forms, whatever the introduced flag says.
const DOMESTIC = new Set(['Anser cygnoides', 'Cairina moschata', 'Columba livia', 'Gallus gallus']);

// A species is introduced locally when more than half of its records are flagged as introduced
// (some, like Mallard, are only partly flagged).
const INTRODUCED_SHARE = 0.5;

export function isFeral(scientificName: string, total: number, introduced: number): boolean {
	return DOMESTIC.has(scientificName) || introduced > total * INTRODUCED_SHARE;
}

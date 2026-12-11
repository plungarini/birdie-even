// Birds that are "wild" to the area model but not worth listening for: domestic and feral forms.
// Used by the bird of the day.
const DOMESTIC = new Set(['Anser cygnoides', 'Cairina moschata', 'Columba livia', 'Gallus gallus']);

export const isFeral = (scientificName: string): boolean => DOMESTIC.has(scientificName);

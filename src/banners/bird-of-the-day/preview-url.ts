// iNaturalist serves each photo in several sizes. The pick carries the 500 px one; its 240 px copy
// weighs a quarter to a third as much, so the banner shows that while the sharp one loads.
const MEDIUM = /\/medium\.(?=[a-z]+(\?|$))/i;

/** Null when the URL has no smaller copy to show first. */
export function previewPhotoUrl(url: string): string | null {
	return MEDIUM.test(url) ? url.replace(MEDIUM, '/small.') : null;
}

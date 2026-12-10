import { prefetchBirdDetail } from '../../net/detail-cache';
import { getBirdiePreferences } from '../../preferences';

// Warm the detail popup's cache on pointer down.
export function prefetchBird(scientificName: string): void {
	const prefs = getBirdiePreferences();
	prefetchBirdDetail({
		scientificName,
		locale: prefs.locale,
		...(prefs.locationLat != null && prefs.locationLon != null ?
			{ lat: prefs.locationLat, lng: prefs.locationLon }
		:	{}),
	});
}

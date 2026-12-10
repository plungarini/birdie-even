// Words for a listening verdict, shorter than the app's own sentences.
import type { BirdingReason } from '../../shared/birding';

export const REASON_TEXT: Record<BirdingReason, string> = {
	calm: 'Dry and calm',
	rain: 'Rain muffles song',
	wind: 'Strong wind',
	storm: 'Thunderstorm',
	breezy: 'A bit breezy',
	cold: 'Chilly',
	hot: 'Hot',
};

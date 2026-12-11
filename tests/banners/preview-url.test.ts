import { describe, expect, it } from 'vitest';
import { previewPhotoUrl } from '../../src/banners/bird-of-the-day/preview-url';

const base = 'https://inaturalist-open-data.s3.amazonaws.com/photos/376663737';

describe('previewPhotoUrl', () => {
	it('gives the small copy of an iNaturalist photo', () => {
		expect(previewPhotoUrl(`${base}/medium.jpg`)).toBe(`${base}/small.jpg`);
		expect(previewPhotoUrl(`${base}/medium.jpeg?12`)).toBe(`${base}/small.jpeg?12`);
	});

	it('gives nothing for a URL without sizes', () => {
		expect(previewPhotoUrl('https://example.test/bird.jpg')).toBeNull();
		expect(previewPhotoUrl('')).toBeNull();
	});
});

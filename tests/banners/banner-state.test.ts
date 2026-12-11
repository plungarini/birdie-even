import { describe, expect, it } from 'vitest';
import { bannerState } from '../../src/banners/shared/banner-state';

const data = { peek: () => null, load: async () => null };
const usual = { data };
const quiet = { data, hideWhileLoading: true };

describe('bannerState', () => {
	it('keeps a placeholder while pending or loading', () => {
		expect(bannerState(usual, 'pending', null, null)).toEqual({ status: 'loading' });
		expect(bannerState(usual, true, null, null)).toEqual({ status: 'loading' });
	});

	it('shows nothing instead for a module that hides while loading', () => {
		expect(bannerState(quiet, 'pending', null, null)).toEqual({ status: 'hidden' });
		expect(bannerState(quiet, true, null, null)).toEqual({ status: 'hidden' });
		expect(bannerState(quiet, true, null, { data: null })).toEqual({ status: 'hidden' });
	});

	it('appears once the data arrives, also after a failed load', () => {
		expect(bannerState(quiet, true, 'bird', { data: null })).toEqual({ status: 'ready', data: 'bird' });
		expect(bannerState(quiet, true, null, { data: 'bird' })).toEqual({ status: 'ready', data: 'bird' });
	});
});

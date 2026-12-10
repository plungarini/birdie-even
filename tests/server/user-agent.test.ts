import { describe, expect, it } from 'vitest';
import { userAgent } from '../../server/lib/user-agent';

describe('userAgent', () => {
	it('has no contact part when none is configured', () => {
		expect(userAgent()).toBe('BirdieEven/1.0 (bird-watcher-app)');
		expect(userAgent('  ')).toBe('BirdieEven/1.0 (bird-watcher-app)');
	});

	it('adds the configured contact', () => {
		expect(userAgent(' the-contact ')).toBe('BirdieEven/1.0 (bird-watcher-app; mailto:the-contact)');
	});
});

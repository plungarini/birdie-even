import { defineConfig } from 'vitest/config';

// Separate from vite.config.ts: tests need none of the app build plugins or env checks.
export default defineConfig({
	test: {
		environment: 'node',
		include: ['tests/**/*.test.ts'],
	},
});

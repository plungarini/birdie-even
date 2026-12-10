import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Separate from vite.config.ts: tests need none of the app build plugins or env checks.
export default defineConfig({
	resolve: {
		// The Worker's Durable Object base class only exists in workerd.
		alias: { 'cloudflare:workers': fileURLToPath(new URL('./tests/support/cloudflare-workers.ts', import.meta.url)) },
	},
	test: {
		environment: 'node',
		include: ['tests/**/*.test.ts'],
	},
});

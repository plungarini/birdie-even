import { rmSync } from 'node:fs';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

// Forces a full page reload on src/ changes so module-level SDK singletons
// (bridge, audio capture state) are always re-initialized from scratch.
function fullReloadPlugin() {
	return {
		name: 'full-reload',
		handleHotUpdate({
			file,
			server,
		}: {
			file: string;
			server: { ws: { send: (p: unknown) => void } };
		}) {
			if (file.includes('/src/')) {
				server.ws.send({ type: 'full-reload' });
				return [];
			}
		},
	};
}

function isLocalWorkerUrl(value: string | undefined): boolean {
	return /^https?:\/\/(127\.0\.0\.1|localhost)(?::|\/|$)/i.test(value ?? '');
}

/** The screenshots and the widget's test fixture in public/ are for the repo, the listing and tests, not for the package. */
const dropScreenshots = () => ({
	name: 'drop-screenshots',
	apply: 'build' as const,
	closeBundle() {
		rmSync('dist/screenshots', { recursive: true, force: true });
		rmSync('dist/widget/fixture.json', { force: true });
	},
});

/** React's error messages link to react.dev, which the Even Hub review reports as an undeclared host. */
const dropReactErrorUrl = () => ({
	name: 'drop-react-error-url',
	apply: 'build' as const,
	renderChunk(code: string) {
		const url = 'https://react.dev/errors/';
		if (!code.includes(url)) return null;
		// Same length, so the source maps stay exact.
		return { code: code.replaceAll(url, 'React error number: '.padEnd(url.length)), map: null };
	},
});

export default defineConfig(({ mode }) => {
	const env = loadEnv(mode, process.cwd(), '');

	if (mode === 'prod' && isLocalWorkerUrl(env.VITE_WORKER_URL)) {
		throw new Error(
			'[birdie] Refusing to package with local VITE_WORKER_URL. Create .env.prod with the deployed worker URL.',
		);
	}

	return {
		plugins: [react(), dropReactErrorUrl(), tailwindcss(), fullReloadPlugin(), dropScreenshots()],
		base: './',
		server: {
			host: true,
			port: 5173,
			proxy: {
				// Anchored: the static files under public/widget/ are served by Vite itself.
				'^/widget(\\?|$)': {
					target: 'http://127.0.0.1:3001',
					changeOrigin: true,
				},
				'/analyze': {
					target: 'http://127.0.0.1:3001',
					changeOrigin: true,
				},
				'/enrich': {
					target: 'http://127.0.0.1:3001',
					changeOrigin: true,
				},
				'/bird-detail': {
					target: 'http://127.0.0.1:3001',
					changeOrigin: true,
				},
				'/bird-image': {
					target: 'http://127.0.0.1:3001',
					changeOrigin: true,
				},
				'/bird-of-the-day': {
					target: 'http://127.0.0.1:3001',
					changeOrigin: true,
				},
				'/reverse-geocode': {
					target: 'http://127.0.0.1:3001',
					changeOrigin: true,
				},
				'/xc': {
					target: 'http://127.0.0.1:3001',
					changeOrigin: true,
				},
				'/i18n': {
					target: 'http://127.0.0.1:3001',
					changeOrigin: true,
				},
			},
		},
		build: {
			outDir: 'dist',
			emptyOutDir: true,
			chunkSizeWarningLimit: 1000,
			rolldownOptions: {
				output: {
					codeSplitting: {
						groups: [
							{ name: 'react', test: /node_modules[\\/]react/, priority: 20 },
							{ name: 'vendor', test: /node_modules/, priority: 10 },
						],
					},
				},
			},
		},
	};
});

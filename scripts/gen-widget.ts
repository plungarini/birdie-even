// Writes public/widget/{layout,manifest,fixture}.json and the header logomarks. Run: npm run gen:widget
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { centered, footer, pinned } from '../server/lib/widget/chrome';
import { drawWeekStrip } from '../server/lib/widget/draw';
import { blankBmp, heroSpec, renderPhoto } from '../server/lib/widget/image';
import { encodeBmp, encodeGrey } from '../server/lib/widget/raster';
import {
	BLANK_TEXT,
	containerFields,
	DEFAULT_VIEW,
	IMAGE_SIZES,
	PARK_IMAGE_SIZE,
	TEXT_SLOTS,
	NOTIFY_INTERVAL_S,
	NOTIFY_URL,
	WIDGET_INTERVAL_S,
	WIDGET_LAYOUT,
	WIDGET_STORAGE_KEYS,
	WIDGET_URL,
	type WidgetResponse,
} from '../server/shared/widget';
import { LOGO_TITLES, logomarksSource, renderLogomark } from './widget-logomark';

const root = (file: string) => new URL(`../${file}`, import.meta.url);

/** The fixture's sample photo, as the Worker would render it. */
function photo(): string {
	const spec = heroSpec();
	const pixels = renderPhoto(readFileSync(root('tests/fixtures/robin-75.jpg')), spec);
	return encodeGrey(pixels, spec.width, spec.height);
}

/**
 * What shows before the first fetch, which no request can fill: the header and the app's tagline, centred as on the
 * status screens. A text is 32 bytes at most here (reddit-feed and quiet-minutes live with the same limit), so there is
 * no rule (each `─` is 3 bytes), no date and a single line.
 */
const LOADING = (JSON.parse(readFileSync(root('app.json'), 'utf8')) as { tagline: string }).tagline;

function defaultResponse(): WidgetResponse {
	const logo = renderLogomark(LOGO_TITLES.app);
	return {
		logoL: logo.left,
		logoR: logo.right,
		dateC: BLANK_TEXT,
		dateE: BLANK_TEXT,
		footC: BLANK_TEXT,
		footE: BLANK_TEXT,
		midC: centered([LOADING], TEXT_SLOTS.midC.width),
		midE: centered([LOADING], TEXT_SLOTS.midE.width),
		name: BLANK_TEXT,
		info: BLANK_TEXT,
		bodyC: BLANK_TEXT,
		bodyE: BLANK_TEXT,
		side: BLANK_TEXT,
		sideDim: BLANK_TEXT,
		art: blankBmp(IMAGE_SIZES.art),
		strip: blankBmp(IMAGE_SIZES.strip),
		blank: BLANK_TEXT,
		park: blankBmp(PARK_IMAGE_SIZE),
	};
}

/** A sample of the Today board, for the simulator and the preview tests. */
function fixtureResponse(): WidgetResponse {
	const date = 'Thu 10 Dec';
	const foot = (mode: 'card' | 'expanded') => footer(mode, 'Dawn tomorrow: good', '47 species');
	return {
		...defaultResponse(),
		dateC: pinned('', date, TEXT_SLOTS.dateC.width),
		dateE: pinned('', date, TEXT_SLOTS.dateE.width),
		footC: foot('card'),
		footE: foot('expanded'),
		name: 'European Robin',
		info: 'Very common\nErithacus rubecula',
		bodyC: 'Robins often sing at night near\nstreet lamps, even in winter.',
		bodyE: 'Robins often sing at night near street lamps,\nand hold a territory even in winter.',
		side: '3 to go\nuntil 50',
		sideDim: BLANK_TEXT,
		art: photo(),
		strip: encodeBmp(drawWeekStrip([false, true, false, false, true, false, true])),
	};
}

const CONFIG = { view: DEFAULT_VIEW, p: '', cell: '45.5,9', lang: 'en', tz: 'Europe/Rome', life: '', nf: '' };

export function buildWidgetFiles() {
	const fields = containerFields();
	const ids = [...new Set(Object.values(fields))];
	const params = Object.keys(WIDGET_STORAGE_KEYS) as (keyof typeof WIDGET_STORAGE_KEYS)[];
	const manifest = {
		layout: 'layout.json',
		config: Object.fromEntries(
			params.map((p) => [p, { type: 'string', source: { localStorage: WIDGET_STORAGE_KEYS[p] }, required: false }]),
		),
		interval: { seconds: WIDGET_INTERVAL_S },
		data: {
			interval: WIDGET_INTERVAL_S,
			endpoint: WIDGET_URL,
			request: {
				method: 'GET',
				url: WIDGET_URL,
				query: Object.fromEntries(params.map((p) => [p, { from: `config.${p}` }])),
			},
			responseMap: Object.fromEntries(ids.map((f) => [f, `$.${f}`])),
		},
		defaultData: { config: CONFIG, response: defaultResponse() },
		notify: { interval: NOTIFY_INTERVAL_S, endpoint: NOTIFY_URL },
		bindings: Object.fromEntries(Object.entries(fields).map(([name, f]) => [name, { from: `data.${f}` }])),
		icon: 'icon.png',
	};
	const fixture = { response: fixtureResponse() };
	return { 'layout.json': WIDGET_LAYOUT, 'manifest.json': manifest, 'fixture.json': fixture };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
	writeFileSync(root('server/shared/widget/logomarks.gen.ts'), logomarksSource());
	console.log('wrote server/shared/widget/logomarks.gen.ts');
	for (const [name, value] of Object.entries(buildWidgetFiles())) {
		// CRLF, like the other files of the app.
		writeFileSync(root(`public/widget/${name}`), `${JSON.stringify(value, null, '\t')}\n`.replace(/\n/g, '\r\n'));
		console.log(`wrote public/widget/${name}`);
	}
}

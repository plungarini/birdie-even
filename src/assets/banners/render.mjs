// Renders the banner backgrounds: `node src/assets/banners/render.mjs` (from apps/birdie).
// Flowing blurred ribbons, one composition per card. They are pre-rendered because live SVG
// filters are too costly on a phone. Prints each image's darkest and lightest pixel and the white
// text contrast against the lightest pixel; exits non-zero if any scene is below 4.5 at 70% opacity.
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';

const W = 640;
const H = 360;
const WHITE = [255, 255, 255]; // every card uses white text
const SOFT = 0.7; // lowest text opacity used on a card
const MIN_CONTRAST = 4.5; // WCAG AA
const GRAIN = 160; // tile size in px (grain.png, tiled by banners.css)
const GRAIN_ALPHA = 12; // strongest grain pixel, of 255 (about 5%); black and white specks cancel on average

const stroke = (d, color, width, opacity = 1) =>
	`<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" opacity="${opacity}"/>`;
const disc = (cx, cy, r, color, opacity = 1) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${color}" opacity="${opacity}"/>`;

// name: [ink (always white), base gradient stops, base direction (x2, y2), shapes, blur]
const SCENES = {
	// Location: ribbons rising from bottom left.
	'flow-location': [WHITE, ['#0a494f', '#0f5254'], [1, 0.6], [
		stroke('M-60 330 C120 340 220 120 380 130 S600 60 720 -20', '#175353', 80, 0.9),
		stroke('M-60 420 C160 400 300 230 440 240 S620 170 720 110', '#073b42', 90, 0.8),
		stroke('M-60 220 C80 200 160 40 300 20', '#114d4b', 60, 0.8),
	], 7],
	// Reminders: blue ribbons falling from the top right, apart from the teal of Location.
	'flow-notify': [WHITE, ['#0c3552', '#123f66'], [0.2, 1], [
		stroke('M720 -40 C560 -20 480 200 340 200 S120 300 -60 330', '#1a4d78', 80, 0.9),
		stroke('M720 80 C580 90 500 280 360 290 S160 360 -60 420', '#082a45', 90, 0.8),
		stroke('M720 -120 C620 -100 560 60 460 70', '#163f63', 60, 0.8),
	], 7],
	// Recently heard: rings spreading from the bottom right, like a call.
	'flow-recent': [WHITE, ['#0e514b', '#0a4747'], [0.4, 1], [
		...[110, 230, 350, 470, 590].map((r, i) =>
			`<circle cx="610" cy="390" r="${r}" fill="none" stroke="${i % 2 ? '#073c3d' : '#11534d'}" stroke-width="52" opacity="0.85"/>`),
	], 6],
	// Bird of the day without a photo: hanging drapes, deep teal.
	'flow-botd': [WHITE, ['#09373e', '#0e4b51'], [1, 1], [
		stroke('M90 -40 C30 90 170 220 90 400', '#0f565d', 80, 0.85),
		stroke('M300 -40 C240 100 400 230 300 400', '#082c35', 90, 0.9),
		stroke('M500 -40 C440 80 600 250 500 400', '#125a53', 70, 0.8),
	], 9],
	// Support: warm coffee and amber, steam curls rising from the bottom.
	'flow-support': [WHITE, ['#3a2110', '#4a2a12'], [1, 0.7], [
		stroke('M120 420 C60 300 200 240 140 120 S220 20 200 -40', '#5a3414', 70, 0.85),
		stroke('M320 420 C260 310 400 230 340 110 S420 10 400 -40', '#2c180b', 80, 0.9),
		stroke('M520 420 C460 300 600 250 540 130 S620 30 600 -40', '#573013', 60, 0.8),
	], 8],
	// Apps: deep indigo, a loose grid of soft tiles.
	'flow-apps': [WHITE, ['#16154a', '#241f66'], [1, 1], [
		...[[90, 70], [300, 70], [510, 70], [195, 200], [405, 200], [90, 330], [300, 330], [510, 330]].map(([x, y], i) =>
			`<rect x="${x - 70}" y="${y - 55}" width="140" height="110" rx="30" fill="${i % 2 ? '#2d2878' : '#100f3a'}" opacity="0.8"/>`),
	], 9],
	// Dawn: teal sky over a rose and amber horizon, a low sun and level currents.
	'flow-dawn': [WHITE, ['#0b3f4c', '#4a2438'], [0.1, 1], [
		disc(150, 300, 170, '#6a3532', 0.75),
		disc(150, 300, 85, '#7a4630', 0.8),
		stroke('M-60 250 C140 210 300 290 460 240 S640 220 720 240', '#5a2c3c', 44, 0.85),
		stroke('M-60 340 C140 300 320 380 480 330 S640 310 720 330', '#3a2034', 60, 0.9),
		stroke('M-60 90 C120 50 300 130 460 70 S640 50 720 70', '#0f5058', 50, 0.8),
	], 7],
	// Milestone: deep forest green, rising steps.
	'flow-milestone': [WHITE, ['#0a3722', '#0f4a2c'], [1, 0.4], [
		stroke('M-60 400 L140 300 L140 240 L340 180 L340 120 L540 60 L720 20', '#145a34', 70, 0.85),
		stroke('M-60 470 L200 360 L200 310 L400 250 L400 200 L620 130 L760 100', '#082a19', 80, 0.9),
		stroke('M-60 300 L100 220 L260 160', '#0f4f2f', 46, 0.8),
	], 7],
	// Sunny: deep sky blue, a muted sun in the top right and level currents.
	'weather-sunny': [WHITE, ['#074164', '#0f4c6c'], [0.2, 1], [
		disc(560, 40, 190, '#164b66', 0.7),
		disc(560, 40, 95, '#1d5069', 0.9),
		stroke('M-60 250 C120 200 260 300 420 250 S620 220 720 240', '#10495f', 36, 0.9),
		stroke('M-60 340 C140 300 280 390 460 330 S640 310 720 330', '#073753', 60, 0.85),
	], 6],
	// Night: deep blue teal, one long crescent sweep.
	'weather-night': [WHITE, ['#06182e', '#0a323e'], [0.5, 1], [
		stroke('M-60 400 C60 140 380 40 720 120', '#0d424f', 76, 0.9),
		stroke('M-40 440 C140 250 420 190 720 250', '#08243e', 80, 0.95),
		disc(540, 56, 60, '#1a5663', 0.75),
		disc(566, 40, 50, '#071e34', 1),
	], 6],
	// Cloudy: slate grey-blue, rounded masses.
	'weather-cloudy': [WHITE, ['#34484e', '#3e5359'], [0, 1], [
		disc(120, 60, 110, '#3e525a', 0.9), disc(250, 30, 90, '#3f545a', 0.9),
		disc(430, 130, 120, '#2b3f46', 0.75), disc(560, 90, 100, '#3c4d54', 0.9),
		disc(80, 330, 130, '#293c43', 0.65), disc(340, 360, 140, '#41565c', 0.85), disc(590, 330, 110, '#35484d', 0.8),
	], 10],
	// Rain: slanted streaks.
	'weather-rain': [WHITE, ['#204956', '#12333f'], [0, 1], [
		...Array.from({ length: 9 }, (_, i) =>
			stroke(`M${i * 96 - 20} -40 L${i * 96 - 190} 400`, i % 2 ? '#285462' : '#102e39', i % 3 ? 22 : 34, 0.85)),
	], 3],
	// Snow: steel ice blue-grey, drifts and flakes.
	'weather-snow': [WHITE, ['#2e4956', '#35525c'], [0, 1], [
		stroke('M-60 330 C100 260 240 360 400 300 S620 280 720 320', '#243f4c', 90, 0.9),
		stroke('M-60 390 C140 320 320 410 480 350 S640 340 720 370', '#334c55', 80, 0.95),
		...[[60, 60, 16], [170, 140, 10], [280, 50, 13], [390, 170, 18], [470, 70, 9], [560, 150, 14], [610, 40, 11], [90, 220, 12]]
			.map(([x, y, r]) => disc(x, y, r, '#394f59', 0.9)),
	], 3],
	// Fog: grey-teal flat soft bands.
	'weather-fog': [WHITE, ['#364a49', '#405653'], [0, 1], [
		...[30, 105, 180, 255, 330].map((y, i) =>
			stroke(`M${i % 2 ? -80 : 40} ${y} L${i % 2 ? 520 : 720} ${y}`, i % 2 ? '#2d413f' : '#3e5350', 34, 0.9)),
	], 6],
	// Storm: angular ribbons.
	'weather-storm': [WHITE, ['#122032', '#0e3038'], [1, 1], [
		stroke('M-60 90 L200 190 L330 110 L720 280', '#1e4352', 62, 0.9),
		stroke('M-60 270 L180 340 L420 230 L720 400', '#091625', 80, 0.9),
		stroke('M300 -40 L430 90 L400 130 L540 260', '#265558', 26, 0.85),
	], 5],
};

const channel = (c) => {
	const s = c / 255;
	return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};
const luminance = ([r, g, b]) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
const contrast = (a, b) => {
	const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
	return (hi + 0.05) / (lo + 0.05);
};
const hex = (rgb) => '#' + rgb.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('');

// One small tileable paper grain: half white, half black specks of random low alpha, so it stays
// neutral. It is drawn over the backgrounds (and over the glass panes' blur) by banners.css.
{
	const noise = randomBytes(GRAIN * GRAIN * 2);
	const px = Buffer.alloc(GRAIN * GRAIN * 4);
	for (let i = 0; i < GRAIN * GRAIN; i++) {
		const v = noise[i * 2] & 1 ? 255 : 0;
		px.set([v, v, v, Math.round((noise[i * 2 + 1] / 255) * GRAIN_ALPHA)], i * 4);
	}
	const file = fileURLToPath(new URL('grain.png', import.meta.url));
	const info = await sharp(px, { raw: { width: GRAIN, height: GRAIN, channels: 4 } })
		.png({ palette: true, colours: 16, compressionLevel: 9 })
		.toFile(file);
	console.log(`grain            ${String(info.size).padStart(5)} B  ${GRAIN}x${GRAIN}, alpha <= ${GRAIN_ALPHA}/255`);
}

let failed = false;
for (const [name, [ink, [from, to], [x2, y2], shapes, blur]] of Object.entries(SCENES)) {
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
<defs><linearGradient id="g" x1="0" y1="0" x2="${x2}" y2="${y2}"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient>
<filter id="b" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="${blur}"/></filter></defs>
<rect width="${W}" height="${H}" fill="url(#g)"/><g filter="url(#b)">${shapes.join('')}</g></svg>`;
	const file = fileURLToPath(new URL(`${name}.webp`, import.meta.url));
	const info = await sharp(Buffer.from(svg)).webp({ quality: 80 }).toFile(file);

	const { data } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
	let dark;
	let light;
	for (let i = 0; i < data.length; i += 3) {
		const px = [data[i], data[i + 1], data[i + 2]];
		if (!dark || luminance(px) < luminance(dark)) dark = px;
		if (!light || luminance(px) > luminance(light)) light = px;
	}
	const soft = ink.map((c, i) => c * SOFT + light[i] * (1 - SOFT));
	const full = contrast(ink, light);
	const atSoft = contrast(soft, light);
	const ok = atSoft >= MIN_CONTRAST;
	if (!ok) failed = true;
	console.log(
		`${name.padEnd(16)} ${String(info.size).padStart(5)} B  darkest ${hex(dark)} lightest ${hex(light)}  ` +
			`white ${full.toFixed(2)}  at ${SOFT * 100}% ${atSoft.toFixed(2)}  ${ok ? 'PASS' : 'FAIL'}`,
	);
}
if (failed) {
	console.error(`FAIL: some scenes are below ${MIN_CONTRAST}:1 at ${SOFT * 100}% text opacity`);
	process.exit(1);
}

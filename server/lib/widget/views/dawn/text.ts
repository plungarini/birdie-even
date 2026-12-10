import type { Cell } from '../../../bird-of-the-day';
import type { WidgetContext } from '../../context';
import { localTime, polarSun, type Outlook } from '../../data';
import { fitLines } from '../../fit';
import { REASON_TEXT } from '../../verdict-copy';
import type { ViewResult } from '../types';
import type { Chorus } from './chorus';
import { DAWN_COPY, UNITS } from './config';

export type Polar = 'day' | 'night' | null;

export const polarOf = (ctx: WidgetContext, cell: Cell, { sun }: Chorus): Polar =>
	sun ? null : polarSun(ctx.date, ctx.tz, cell.lat, cell.lng);

function headline(ctx: WidgetContext, polar: Polar, { window }: Chorus): string {
	let when: string = polar ? DAWN_COPY.noSun[polar] : DAWN_COPY.noForecast;
	if (!polar && window) when = DAWN_COPY.window(localTime(window.start, ctx.tz), localTime(window.end, ctx.tz));
	return fitLines('name', when, window && DAWN_COPY.verdict[window.level]);
}

function sunLine(ctx: WidgetContext, polar: Polar, { sun, kind }: Chorus): string | undefined {
	if (polar) return fitLines('side', ...DAWN_COPY.noSunLines[polar]);
	if (!sun) return undefined;
	return kind === 'dusk'
		? DAWN_COPY.sunset(localTime(sun.sunset, ctx.tz))
		: DAWN_COPY.sunrise(localTime(sun.sunrise, ctx.tz));
}

/**
 * Wind and rain on the bottom line of the body, apart by a bar. The Card has no room for "in the next 6
 * hours"; Expanded has.
 */
function conditions(wind: string | null | undefined, rain: number | null): Pick<ViewResult['text'], 'body' | 'bodyWide'> {
	const line = (rainText: string | null) => ['', [wind, rainText].filter(Boolean).join(DAWN_COPY.divider)];
	if (!wind && rain === null) return {};
	return {
		body: line(rain === null ? null : DAWN_COPY.rainShort(rain)),
		bodyWide: line(rain === null ? null : DAWN_COPY.rain(rain)),
	};
}

export function dawnText(ctx: WidgetContext, polar: Polar, chorus: Chorus, outlook: Outlook | null): ViewResult['text'] {
	const units = UNITS[ctx.prefs.dawn.units];
	const { window } = chorus;
	const rain = outlook?.rainChance;
	return {
		name: headline(ctx, polar, chorus),
		info: fitLines('info', window && REASON_TEXT[window.reason], outlook && DAWN_COPY.now(units.temp(outlook.tempC))),
		...conditions(outlook && DAWN_COPY.wind(units.wind(outlook.windKmh)), typeof rain === 'number' ? Math.round(rain) : null),
		side: sunLine(ctx, polar, chorus),
		sideDim: ctx.life?.count ? DAWN_COPY.week : undefined,
	};
}

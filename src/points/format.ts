/** Compact listening-time label: '42 min', '5 h 12 min', '42 h', '128 h', '1.2k h'. */
export function formatListenTime(ms: number): string {
	const totalMin = Math.max(0, Math.floor((Number.isFinite(ms) ? ms : 0) / 60_000));
	if (totalMin < 60) return `${totalMin} min`;
	const hours = Math.floor(totalMin / 60);
	if (hours < 24) {
		const min = totalMin % 60;
		return min === 0 ? `${hours} h` : `${hours} h ${min} min`;
	}
	if (hours >= 1000) {
		const k = Math.floor(hours / 100) / 10;
		return `${k.toFixed(1).replace(/\.0$/, '')}k h`;
	}
	return `${hours} h`;
}

const formatters = new Map<string, Intl.NumberFormat>();

function decimalFormatter(locale: string): Intl.NumberFormat {
	let formatter = formatters.get(locale);
	if (!formatter) {
		formatter = new Intl.NumberFormat(`${locale}-u-nu-latn`, { maximumFractionDigits: 1 });
		formatters.set(locale, formatter);
	}
	return formatter;
}

/**
 * Compact count: '999', '1.2k', '999.9k', '1.2M' ('1,2k' where the decimal separator is a comma).
 * Truncates, so it never shows more than the real value. The suffix is ours because
 * `notation: 'compact'` leaves thousands unabbreviated in some locales (it, de).
 * `locale` is a BCP 47 tag.
 */
export function formatCompactNumber(value: number, locale: string): string {
	const n = Math.max(0, Math.floor(Number.isFinite(value) ? value : 0));
	const [unit, suffix] = n >= 1_000_000 ? [1_000_000, 'M'] : n >= 1000 ? [1000, 'k'] : [1, ''];
	const scaled = unit === 1 ? n : Math.floor(n / (unit / 10)) / 10;
	return `${decimalFormatter(locale).format(scaled)}${suffix}`;
}

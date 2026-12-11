// Months as the mixing cycle, and the BirdNET week (1..48, 4 per month) that stands for each.

/** The week in the middle of a month (1..12): January 2, December 46. */
export const seasonWeek = (month: number): number => (month - 1) * 4 + 2;

/** The BirdNET week of a date (YYYY-MM-DD): the 29th and later still belong to the month's fourth. */
export const weekOf = (date: string): number =>
	(monthNumber(date) - 1) * 4 + Math.min(4, Math.floor((Number(date.slice(8, 10)) - 1) / 7) + 1);

export const monthNumber = (month: string): number => Number(month.slice(5, 7));

export function datesOf(month: string): string[] {
	const days = new Date(Date.UTC(Number(month.slice(0, 4)), monthNumber(month), 0)).getUTCDate();
	return Array.from({ length: days }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);
}

export function previousMonth(month: string): string {
	const year = Number(month.slice(0, 4));
	return new Date(Date.UTC(year, monthNumber(month) - 2, 1)).toISOString().slice(0, 7);
}

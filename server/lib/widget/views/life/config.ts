export const LIFE_COPY = {
	first: 'Your first bird',
	firstInfo: 'Not started yet',
	firstBody: 'Open Birdie and listen to start your life list.',
	toGo: (left: number, goal: number) => [`${left} to go`, `until ${goal} species`],
	days: (count: number) => [`${count} of 7 days`, 'out this week'],
	newThisWeek: (count: number) => `+${count} this week`,
	week: (number: number) => `Week ${number}`,
	latest: (name: string) => `Latest: ${name}`,
	streak: (weeks: number) => [`${weeks} week streak`, 'keep it going'],
	noStreak: ['No streak yet', 'listen this week'],
	thisWeek: 'This week',
	points: (points: number) => `${points} points`,
} as const;

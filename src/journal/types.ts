import type { TaxonomyInfo } from '../net/types';

export type JournalSchemaVersion = 1;
export const JOURNAL_SCHEMA_VERSION: JournalSchemaVersion = 1;

export type SessionId = string;

export type LocationStatus = 'granted' | 'denied' | 'unavailable' | 'disabled' | 'pending';

export interface JournalLocation {
	lat: number;
	lon: number;
	accuracy?: number;
}

export interface JournalSessionDetection {
	scientific_name: string;
	common_name: string;
	localized_common_name?: string;
	image_url: string;
	taxonomy: TaxonomyInfo | null;
	bestConfidence: number;
	count: number;
	firstDetectedAt: number;
	lastDetectedAt: number;
	rarity?: { tier: import('../net/detail-types').RarityTier; localCount90d?: number } | null;
	/** True when this was the bird of the day at detection time. */
	botd?: boolean;
	/** Local day ('YYYY-MM-DD') it was first heard in the dawn window, if ever. */
	dawnDay?: string;
}

/** Points one saved session earned; `total` includes the week-streak bonus. */
export interface JournalSessionPoints {
	detection: number;
	newSpecies: number;
	botd: number;
	/** Absent on records scored before the dawn chorus bonus. */
	dawn?: number;
	streak: number;
	total: number;
}

export interface JournalSession {
	id: SessionId;
	startedAt: number;
	endedAt: number;
	location: JournalLocation | null;
	locationStatus: LocationStatus;
	detections: JournalSessionDetection[];
	schemaVersion: JournalSchemaVersion;
	/** Absent on records that have not been scored. */
	points?: JournalSessionPoints;
}

export interface JournalLifeListEntry {
	scientific_name: string;
	common_name: string;
	localized_common_name?: string;
	image_url: string;
	taxonomy: TaxonomyInfo | null;
	firstIdentifiedAt: number;
	lastDetectedAt: number;
	detectionCount: number;
	bestConfidence: number;
	sessions: SessionId[];
	rarity?: { tier: import('../net/detail-types').RarityTier; localCount90d?: number } | null;
	/** Timestamp the species was first heard as the bird of the day. */
	botdAt?: number;
}

/** 2: session records carry their own `points`. */
export const JOURNAL_STATS_VERSION = 2;

export interface JournalStats {
	version: number;
	totalListenMs: number;
	sessionCount: number;
	/** ISO week keys like '2026-W50' (local timezone, Monday start), sorted unique. */
	activeWeeks: string[];
	points: number;
	/** 'YYYY-MM-DD' local days on which the bird of the day was heard. */
	botdHeardDays: string[];
	/** 'YYYY-MM-DD' local days on which a bird was heard in the dawn window. */
	dawnHeardDays: string[];
	/** Species whose new-species bonus has been paid; kept when sessions are deleted. */
	rewardedSpecies: string[];
}

export function emptyJournalStats(): JournalStats {
	return {
		version: JOURNAL_STATS_VERSION,
		totalListenMs: 0,
		sessionCount: 0,
		activeWeeks: [],
		points: 0,
		botdHeardDays: [],
		dawnHeardDays: [],
		rewardedSpecies: [],
	};
}

export interface JournalIndex {
	schemaVersion: JournalSchemaVersion;
	sessionIds: SessionId[];
	lifeList: Record<string, JournalLifeListEntry>;
	stats?: JournalStats;
}

export const EMPTY_JOURNAL_INDEX: JournalIndex = {
	schemaVersion: JOURNAL_SCHEMA_VERSION,
	sessionIds: [],
	lifeList: {},
};

export const JOURNAL_STORAGE_KEYS = {
	index: 'birdie.journal.index',
	sessionPrefix: 'birdie.journal.session.',
} as const;

export function sessionStorageKey(id: SessionId): string {
	return `${JOURNAL_STORAGE_KEYS.sessionPrefix}${id}`;
}

export const LIFE_LIST_SESSIONS_CAP = 100;

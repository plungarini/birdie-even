import { Button, Card, StatusDot, allIcons } from 'even-toolkit/web';
import React, { useCallback, useEffect, useRef, useSyncExternalStore, useState } from 'react';
import { requestCaptureControl } from '../control';
import {
	getJournalIndex,
	isNewToday,
	subscribeJournal,
	getJournalState,
} from '../journal';
import { birdieStore, selectOrderedDetections } from '../store';
import type { AggregatedDetection, BirdieStoreState } from '../store';
import { BirdList, BirdRow, type BirdRowData } from './BirdRow';
import { BirdDetailPopup } from './detail-popup';
import { prefetchBirdDetail } from '../net/detail-cache';
import { getBirdiePreferences } from '../preferences';
import { getBotd, localDayKey } from '../points';
import { BannerCarousel } from '../banners/BannerCarousel';
import { StatsGrid } from './home/StatsGrid';
import {
	buildBirdDetailsUrl,
	copyTextWithExecCommand,
	displayCommonName,
	formatShortRelative,
} from './utils';
import type { PersonalStats } from '../net/detail-types';

type SvgIcon = React.FC<React.SVGProps<SVGSVGElement>>;
const IcBird = allIcons['feat-message'] as SvgIcon;

function useStore(): BirdieStoreState {
	return useSyncExternalStore(birdieStore.subscribe, birdieStore.getState, birdieStore.getState);
}

function useJournal() {
	return useSyncExternalStore(subscribeJournal, getJournalState, getJournalState);
}

const BLIMP_DURATION_MS = 4500;

function LiveWaveform({ peaks, active }: { peaks: number[]; active: boolean }) {
	const width = 100;
	const height = 30;
	const gap = 1.15;
	const barWidth = Math.max(0.75, (width - gap * (peaks.length - 1)) / peaks.length);

	return (
		<div className="birdie-waveform-shell">
			<div className="flex items-center justify-between gap-3">
				<p className="birdie-section-kicker">Live audio</p>
				<p className="text-detail text-text-dim">{active ? 'Realtime mic preview' : 'Starts with the next listening pass'}</p>
			</div>
			<div className="birdie-waveform mt-3">
				<svg viewBox={`0 0 ${width} ${height}`} className="h-[60px] w-full" preserveAspectRatio="none" aria-hidden="true">
					{peaks.map((peak, index) => {
						const normalized = active ? Math.max(0.08, peak) : Math.max(0.04, peak * 0.45);
						const barHeight = Math.max(2, normalized * (height - 4));
						const x = index * (barWidth + gap);
						const y = (height - barHeight) / 2;
						return (
							<rect
								key={index}
								x={x}
								y={y}
								width={barWidth}
								height={barHeight}
								rx={barWidth / 2}
								fill='currentColor' fillOpacity={active ? 0.9 : 0.3}
							/>
						);
					})}
				</svg>
			</div>
		</div>
	);
}

export function HomeView() {
	const state = useStore();
	useJournal(); // re-render when life list updates
	const { hudStateType, lastError, isCaptureActive, waveformPeaks, latestBirdKeys, latestBirdUpdatedAt } = state;
	const ordered = selectOrderedDetections(state);
	
	const [blimpingKeys, setBlimpingKeys] = useState<ReadonlySet<string>>(new Set());
	const blimpTimers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
	const [popupSpecies, setPopupSpecies] = useState<BirdRowData | null>(null);
	const [bannerPopup, setBannerPopup] = useState<{
		scientificName: string;
		commonName: string;
		imageUrl: string | null;
		imageCredit?: string | null;
	} | null>(null);
	const [toast, setToast] = useState('');
	const toastTimeoutRef = useRef<number | null>(null);

	useEffect(() => {
		if (!latestBirdKeys.length || !latestBirdUpdatedAt) return;
		setBlimpingKeys((prev) => new Set([...prev, ...latestBirdKeys]));
		for (const key of latestBirdKeys) {
			const existing = blimpTimers.current.get(key);
			if (existing) clearTimeout(existing);
			blimpTimers.current.set(key, setTimeout(() => {
				setBlimpingKeys((prev) => {
					const next = new Set(prev);
					next.delete(key);
					return next;
				});
				blimpTimers.current.delete(key);
			}, BLIMP_DURATION_MS));
		}
	}, [latestBirdKeys, latestBirdUpdatedAt]);

	useEffect(() => {
		return () => {
			if (toastTimeoutRef.current !== null) {
				window.clearTimeout(toastTimeoutRef.current);
			}
		};
	}, []);

	// Warm the detail cache as birds are heard, so opening one is instant.
	useEffect(() => {
		if (!latestBirdKeys.length) return;
		const prefs = getBirdiePreferences();
		for (const name of latestBirdKeys) {
			prefetchBirdDetail({
				scientificName: name,
				locale: prefs.locale,
				...(prefs.locationLat != null && prefs.locationLon != null ?
					{ lat: prefs.locationLat, lng: prefs.locationLon }
				:	{}),
			});
		}
	}, [latestBirdKeys, latestBirdUpdatedAt]);

	const showToast = useCallback((message: string) => {
		setToast(message);
		if (toastTimeoutRef.current !== null) {
			window.clearTimeout(toastTimeoutRef.current);
		}
		toastTimeoutRef.current = window.setTimeout(() => {
			setToast('');
			toastTimeoutRef.current = null;
		}, 2200);
	}, []);

	const handleCopyBirdUrl = useCallback((detection: BirdRowData) => {
		const url = buildBirdDetailsUrl(detection);
		if (!url) {
			showToast('Bird details URL unavailable');
			return;
		}
		const copied = copyTextWithExecCommand(url);
		showToast(copied ? 'Copied bird details URL' : 'Copy failed');
	}, [showToast]);

	const handleTapDetection = useCallback((d: BirdRowData) => setPopupSpecies(d), []);

	const handleOpenBannerBird = useCallback(
		(scientificName: string, commonName: string, imageUrl: string | null, imageCredit?: string | null) =>
			setBannerPopup({ scientificName, commonName, imageUrl, imageCredit }),
		[],
	);

	function bannerPersonalStats(scientificName: string): PersonalStats {
		const live = state.detectionsByKey[scientificName];
		if (live) return popupPersonalStats(live);
		const entry = getJournalIndex().lifeList[scientificName];
		return entry ?
				{
					firstIdentifiedAt: entry.firstIdentifiedAt,
					lastDetectedAt: entry.lastDetectedAt,
					detectionCount: entry.detectionCount,
				}
			:	{ firstIdentifiedAt: 0, lastDetectedAt: 0, detectionCount: 0 };
	}

	function isCardBotd(d: AggregatedDetection): boolean {
		const botd = getBotd();
		if (botd && botd.day === localDayKey(Date.now()) && botd.scientificName === d.scientific_name) return true;
		return getJournalIndex().lifeList[d.scientific_name]?.botdAt != null;
	}

	function popupPersonalStats(d: AggregatedDetection): PersonalStats {
		return {
			firstIdentifiedAt: d.firstDetectedAt,
			lastDetectedAt: d.lastDetectedAt,
			detectionCount: d.count,
		};
	}

	function isCardNewToday(d: AggregatedDetection): boolean {
		const entry = getJournalIndex().lifeList[d.scientific_name];
		// Prefer life-list firstIdentifiedAt (persistent). Fall back to in-memory firstDetectedAt
		// for detections that haven't been committed yet (mid-session).
		return isNewToday(entry?.firstIdentifiedAt ?? d.firstDetectedAt);
	}

	const statusLine =
		isCaptureActive
			? 'Tap to stop the session.'
			: 'Tap to start a session.';

	return (
		<div className="birdie-scroll-panel">
			<div className="flex flex-col gap-3 pb-6">
				<BannerCarousel onOpenBird={handleOpenBannerBird} />
				<StatsGrid />

				<Card padding="none" className="birdie-surface-card overflow-hidden">
					<div className="birdie-card-body flex flex-col gap-3">
						<div className="flex items-center justify-between gap-3">
							<div className="min-w-0">
								<p className="text-normal-title text-text">
									{isCaptureActive ? 'Listening' : 'Not listening'}
								</p>
								<p className="mt-0.5 text-detail text-text-dim">{statusLine}</p>
							</div>
							<div className={isCaptureActive ? 'birdie-hero__pulse' : ''}>
								<StatusDot connected={isCaptureActive} />
							</div>
						</div>

						{isCaptureActive ? <LiveWaveform peaks={waveformPeaks} active={isCaptureActive} /> : null}
						<Button
							variant={isCaptureActive ? 'danger' : 'default'}
							onClick={() => requestCaptureControl(isCaptureActive ? 'stop' : 'start')}
							className={`birdie-listen-button ${isCaptureActive ? 'birdie-listen-button--stop' : ''}`}
						>
							{isCaptureActive ? 'Stop listening' : 'Start listening'}
						</Button>

						{ordered.length === 0 ? (
							<div className="flex flex-col items-center gap-2 rounded-[6px] bg-surface-light px-4 py-5 text-center">
								<IcBird width={28} height={28} className="text-text-dim" />
								<p className="text-normal-title text-text">No detections yet</p>
								<p className="mx-auto max-w-[26ch] text-detail text-text-dim">
									Start listening near an open window or outside.
								</p>
							</div>
						) : (
							<div className="-mb-1.5 flex items-center justify-between gap-3">
								<p className="birdie-section-kicker">Heard</p>
								<p className="text-detail text-text-dim">{ordered.length} species</p>
							</div>
						)}
					</div>

					{ordered.length > 0 ? (
						<BirdList className="border-t border-border">
							{ordered.map((d) => (
								<BirdRow
									key={d.scientific_name}
									bird={d}
									timeLabel={formatShortRelative(d.lastDetectedAt)}
									isBlimping={blimpingKeys.has(d.scientific_name)}
									isNew={isCardNewToday(d)}
									isBotd={isCardBotd(d)}
									onCopyUrl={handleCopyBirdUrl}
									onTap={handleTapDetection}
								/>
							))}
						</BirdList>
					) : null}
				</Card>

				{lastError && hudStateType === 'ERROR' && (
					<Card padding="none" className="birdie-surface-card">
						<div className="birdie-card-body">
							<p className="birdie-section-kicker mb-2">Error</p>
							<p className="text-normal-body text-negative">{lastError}</p>
						</div>
					</Card>
				)}

			</div>

			{toast && (
				<div className="fixed bottom-24 left-4 right-4 z-50">
					<div className="birdie-surface-card birdie-card-body text-center">
						<p className="birdie-section-title">{toast}</p>
						<p className="mt-1 text-detail text-text-dim">
							{toast === 'Copied bird details URL'
								? 'An eBird species page link is now on the clipboard.'
								: toast === 'Bird details URL unavailable'
									? 'This bird has no resolved eBird species code yet.'
									: 'Birdie could not copy the current eBird details link.'}
						</p>
					</div>
				</div>
			)}

			{bannerPopup && (
				<BirdDetailPopup
					scientificName={bannerPopup.scientificName}
					onClose={() => setBannerPopup(null)}
					personalStats={bannerPersonalStats(bannerPopup.scientificName)}
					birdUrl={null}
					fallback={{
						commonName: bannerPopup.commonName,
						imageUrl: bannerPopup.imageUrl,
						imageCredit: bannerPopup.imageCredit,
					}}
				/>
			)}

			{popupSpecies && (
				<BirdDetailPopup
					scientificName={popupSpecies.scientific_name}
					onClose={() => setPopupSpecies(null)}
					personalStats={popupPersonalStats(
						state.detectionsByKey[popupSpecies.scientific_name],
					)}
					birdUrl={buildBirdDetailsUrl(popupSpecies)}
					fallback={{
						commonName: displayCommonName(popupSpecies),
						imageUrl: popupSpecies.image_url || null,
					}}
				/>
			)}
		</div>
	);
}

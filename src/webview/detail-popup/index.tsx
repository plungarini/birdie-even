import React, { useEffect, useRef, useState } from 'react';
import { loadBirdDetail, peekBirdDetail } from '../../net/detail-cache';
import type {
	BirdDetail,
	BirdDetailRequest,
	PersonalStats,
} from '../../net/detail-types';
import { getBirdiePreferences } from '../../preferences';
import { copyTextWithExecCommand } from '../utils';
import { ConservationSection } from './ConservationSection';
import { DescriptionSection } from './DescriptionSection';
import { GallerySection } from './GallerySection';
import { HeroHeader, HeroSection } from './HeroSection';
import { LoadingSkeleton } from './LoadingSkeleton';
import { MapSection } from './MapSection';
import { RaritySection } from './RaritySection';
import { SoundsSection } from './SoundsSection';
import { StatsSection } from './StatsSection';

export interface BirdDetailPopupProps {
	scientificName: string;
	userLocale?: string;
	userLat?: number;
	userLng?: number;
	personalStats?: PersonalStats | null;
	birdUrl?: string | null;
	fallback?: {
		commonName?: string | null;
		imageUrl?: string | null;
		imageCredit?: string | null;
	};
	onClose: () => void;
}

// Fills missing identity/hero fields in the API response with whatever we already
// knew from the detection card. Keeps every section reading from a single BirdDetail.
function mergeFallback(
	detail: BirdDetail,
	fallback: BirdDetailPopupProps['fallback'],
): BirdDetail {
	if (!fallback) return detail;
	const commonName = detail.identity.commonName ?? fallback.commonName ?? null;
	const heroPhoto =
		detail.media.heroPhoto ??
		(fallback.imageUrl ?
			{ url: fallback.imageUrl, attribution: '', license: '' }
		:	null);
	return {
		...detail,
		identity: { ...detail.identity, commonName },
		media: { ...detail.media, heroPhoto },
	};
}

const ANIM_MS = 260;

function buildRequest(
	scientificName: string,
	userLocale?: string,
	userLat?: number,
	userLng?: number,
): BirdDetailRequest {
	const prefs = getBirdiePreferences();
	const lat = userLat ?? prefs.locationLat ?? undefined;
	const lng = userLng ?? prefs.locationLon ?? undefined;
	const request: BirdDetailRequest = { scientificName, locale: userLocale ?? prefs.locale };
	if (lat !== undefined && lng !== undefined) {
		request.lat = lat;
		request.lng = lng;
	}
	return request;
}

export function BirdDetailPopup({
	scientificName,
	userLocale,
	userLat,
	userLng,
	personalStats,
	birdUrl,
	fallback,
	onClose,
}: BirdDetailPopupProps) {
	const [detail, setDetail] = useState<BirdDetail | null>(() =>
		peekBirdDetail(buildRequest(scientificName, userLocale, userLat, userLng)),
	);
	const [loading, setLoading] = useState(() => detail === null);
	const [error, setError] = useState<string | null>(null);
	const [attempt, setAttempt] = useState(0);
	const [visible, setVisible] = useState(false);
	const [closing, setClosing] = useState(false);
	const [copied, setCopied] = useState(false);
	const copiedTimeoutRef = useRef<number | null>(null);
	const abortRef = useRef<AbortController | null>(null);

	useEffect(() => {
		return () => {
			if (copiedTimeoutRef.current !== null) window.clearTimeout(copiedTimeoutRef.current);
		};
	}, []);

	function handleCopyUrl() {
		if (!birdUrl) return;
		copyTextWithExecCommand(birdUrl);
		setCopied(true);
		if (copiedTimeoutRef.current !== null) window.clearTimeout(copiedTimeoutRef.current);
		copiedTimeoutRef.current = window.setTimeout(() => setCopied(false), 1800);
	}

	useEffect(() => {
		const raf = requestAnimationFrame(() => setVisible(true));
		return () => cancelAnimationFrame(raf);
	}, []);

	const handleClose = () => {
		setClosing(true);
		setTimeout(onClose, ANIM_MS + 20);
	};

	useEffect(() => {
		const abort = new AbortController();
		abortRef.current = abort;
		setError(null);

		const request = buildRequest(scientificName, userLocale, userLat, userLng);
		const cached = peekBirdDetail(request);
		setDetail(cached);
		setLoading(cached === null);

		loadBirdDetail(request, abort.signal, (fresh) => setDetail(fresh))
			.then(({ detail: data }) => {
				if (abort.signal.aborted) return;
				setDetail(data);
				setLoading(false);
			})
			.catch((err) => {
				if (abort.signal.aborted) return;
				console.warn('[birdie] bird detail failed', err);
				setError(describeError(err));
				setLoading(false);
			});

		return () => {
			abort.abort();
			abortRef.current = null;
		};
	}, [scientificName, userLocale, userLat, userLng, attempt]);

	// A failed popup tries again by itself when the network comes back.
	useEffect(() => {
		if (!error) return undefined;
		const retry = () => setAttempt((n) => n + 1);
		window.addEventListener('online', retry);
		return () => window.removeEventListener('online', retry);
	}, [error]);

	// Preload full-res gallery images during browser idle time
	// so the lightbox opens instantly on slow connections.
	useEffect(() => {
		if (!detail?.media.gallery.length) return;
		const urls = detail.media.gallery.map((p) => p.largeUrl);
		const w = window as Window & {
			requestIdleCallback?: (cb: () => void) => number;
			cancelIdleCallback?: (id: number) => void;
		};
		const schedule =
			w.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 200));
		const cancel = w.cancelIdleCallback ?? window.clearTimeout;
		const handle = schedule(() => {
			for (const url of urls) {
				const img = new Image();
				img.src = url;
			}
		});
		return () => cancel(handle as number);
	}, [detail]);

	const isOpen = visible && !closing;

	return (
		<div className='fixed inset-0 z-50 flex items-end justify-center'>
			<div
				className={`absolute inset-0 bg-black/40 transition-opacity duration-[260ms] ease-out ${isOpen ? 'opacity-100' : 'opacity-0'}`}
				onClick={handleClose}
			/>
			<div
				className={`relative z-10 max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-[12px] bg-bg transition-transform duration-[260ms] ease-out will-change-transform ${isOpen ? 'translate-y-0' : 'translate-y-full'}`}
			>
				<div className='sticky top-0 z-50 flex items-center justify-between border-b border-border bg-surface px-4 py-3'>
					{birdUrl ? (
						<button
							type='button'
							onClick={handleCopyUrl}
							className={`birdie-copy-icon-button inline-flex h-9 w-auto min-w-0 items-center gap-1.5 px-2.5 text-detail font-medium ${copied ? 'birdie-copy-icon-button--copied' : ''}`}
							aria-label={copied ? 'eBird link copied' : 'Copy eBird link'}
							title={copied ? 'eBird link copied' : 'Copy eBird link'}
						>
							{copied ? (
								<CheckIcon width={16} height={16} className='shrink-0' />
							) : (
								<GlobeIcon width={16} height={16} className='shrink-0' />
							)}
							<span className='shrink-0 whitespace-nowrap'>
								{copied ? 'Copied' : 'Copy eBird link'}
							</span>
						</button>
					) : (
						<span className='h-9 w-9' aria-hidden />
					)}
					<button
						type='button'
						onClick={handleClose}
						className='birdie-quiet-button flex h-9 w-9 items-center justify-center p-0 text-sm'
						aria-label='Close'
					>
						✕
					</button>
				</div>

				{loading && (
					<div className='flex flex-col gap-3 p-4'>
						<HeroHeader
							name={fallback?.commonName ?? null}
							scientificName={scientificName}
							imageUrl={fallback?.imageUrl ?? null}
							fallbackImageUrl={fallback?.imageUrl ?? null}
							fallbackCredit={fallback?.imageCredit}
						/>
						<LoadingSkeleton />
					</div>
				)}

				{!loading && detail && (
					<DetailContent
						detail={mergeFallback(detail, fallback)}
						fallbackImageUrl={fallback?.imageUrl ?? null}
						fallbackCredit={fallback?.imageCredit}
						personalStats={personalStats}
					/>
				)}

				{!loading && !detail && (
					<FallbackContent
						scientificName={scientificName}
						commonName={fallback?.commonName ?? null}
						imageUrl={fallback?.imageUrl ?? null}
						imageCredit={fallback?.imageCredit}
						error={error}
						onRetry={() => setAttempt((n) => n + 1)}
					/>
				)}
			</div>
		</div>
	);
}

function describeError(err: unknown): string {
	if (navigator.onLine === false) return "You're offline.";
	if (err instanceof Error && err.message.includes('429')) return 'Too many requests. Try again in a minute.';
	return "Birdie's server did not answer.";
}

function DetailContent({
	detail,
	personalStats,
	fallbackImageUrl,
	fallbackCredit,
}: {
	detail: BirdDetail;
	fallbackImageUrl: string | null;
	fallbackCredit?: string | null;
	personalStats?: PersonalStats | null;
}) {
	return (
		<div className='flex flex-col gap-3 p-4'>
			<HeroSection
				detail={detail}
				fallbackImageUrl={fallbackImageUrl}
				fallbackCredit={fallbackCredit}
			/>
			<DescriptionSection detail={detail} />
			<SoundsSection detail={detail} />
			<GallerySection detail={detail} />
			<ConservationSection detail={detail} />
			{detail.rarity && <RaritySection detail={detail} />}
			<MapSection detail={detail} />
			<StatsSection detail={detail} personalStats={personalStats} />
		</div>
	);
}

function FallbackContent({
	scientificName,
	commonName,
	imageUrl,
	imageCredit,
	error,
	onRetry,
}: {
	imageCredit?: string | null;
	onRetry: () => void;
	scientificName: string;
	commonName: string | null;
	imageUrl: string | null;
	error: string | null;
}) {
	return (
		<div className='flex flex-col gap-3 p-4'>
			<HeroHeader
				name={commonName}
				scientificName={scientificName}
				imageUrl={imageUrl}
				imageCredit={imageCredit}
			/>

			<div className='rounded-[6px] bg-surface px-4 py-5 text-center'>
				<p className='text-normal-body text-text'>
					We couldn't load extra details for this species.
				</p>
				<p className='mt-1 text-detail text-text-dim'>
					{error ??
						'No matching record was found in the public catalogs. Try again later.'}
				</p>
				<button
					type='button'
					onClick={onRetry}
					className='birdie-quiet-button mt-3 min-h-11 px-4 text-detail font-medium'
				>
					Try again
				</button>
			</div>
		</div>
	);
}

function GlobeIcon(props: React.SVGProps<SVGSVGElement>) {
	return (
		<svg
			viewBox='0 0 24 24'
			fill='none'
			stroke='currentColor'
			strokeWidth='1.85'
			strokeLinecap='round'
			strokeLinejoin='round'
			{...props}
		>
			<circle cx='12' cy='12' r='8.5' />
			<path d='M3.9 9h16.2' />
			<path d='M3.9 15h16.2' />
			<path d='M12 3.5c2.5 2.2 4 5.2 4 8.5s-1.5 6.3-4 8.5c-2.5-2.2-4-5.2-4-8.5s1.5-6.3 4-8.5Z' />
		</svg>
	);
}

function CheckIcon(props: React.SVGProps<SVGSVGElement>) {
	return (
		<svg
			viewBox='0 0 24 24'
			fill='none'
			stroke='currentColor'
			strokeWidth='2'
			strokeLinecap='round'
			strokeLinejoin='round'
			{...props}
		>
			<path d='m6.5 12.5 3.4 3.4 7.6-8.1' />
		</svg>
	);
}

import React, { useEffect, useRef, useState } from 'react';
import { prefetchBirdDetail } from '../net/detail-cache';
import type { RarityTier } from '../net/detail-types';
import type { TaxonomyInfo } from '../net/types';
import { getBirdiePreferences } from '../preferences';
import { RarityBadge } from './RarityBadge';
import { useBrokenImages } from './useBrokenImages';
import { buildBirdDetailsUrl, displayCommonName } from './utils';

export interface BirdRowData {
	scientific_name: string;
	common_name: string;
	localized_common_name?: string;
	image_url: string;
	taxonomy: TaxonomyInfo | null;
	bestConfidence: number;
	count: number;
	lastDetectedAt: number;
	rarity?: { tier: RarityTier; localCount90d?: number } | null;
}

/** Rows sharing one surface, separated by hairlines. */
export function BirdList({
	children,
	className = '',
}: {
	children: React.ReactNode;
	className?: string;
}) {
	return <ul className={`bird-list ${className}`.trim()}>{children}</ul>;
}

export const BirdRow = React.memo(function BirdRow({
	bird,
	timeLabel,
	isNew = false,
	isBotd = false,
	isBlimping = false,
	onCopyUrl,
	onTap,
}: {
	bird: BirdRowData;
	/** Formatted by the caller so the memoised row still ages. */
	timeLabel: string;
	isNew?: boolean;
	isBotd?: boolean;
	isBlimping?: boolean;
	onCopyUrl: (bird: BirdRowData) => void;
	onTap?: (bird: BirdRowData) => void;
}) {
	const [copied, setCopied] = useState(false);
	const [broken, markBroken] = useBrokenImages();
	const copiedTimeoutRef = useRef<number | null>(null);
	const birdUrl = buildBirdDetailsUrl(bird);
	const name = displayCommonName(bird);
	const hasImage = Boolean(bird.image_url) && !broken.has(bird.image_url);
	const copyLabel = birdUrl ? 'Copy bird details URL' : 'Bird details URL unavailable';

	useEffect(() => {
		return () => {
			if (copiedTimeoutRef.current !== null) window.clearTimeout(copiedTimeoutRef.current);
		};
	}, []);

	function handleCopyClick() {
		if (!birdUrl) return;
		onCopyUrl(bird);
		setCopied(true);
		if (copiedTimeoutRef.current !== null) window.clearTimeout(copiedTimeoutRef.current);
		copiedTimeoutRef.current = window.setTimeout(() => {
			setCopied(false);
			copiedTimeoutRef.current = null;
		}, 1800);
	}

	// Start loading the detail as soon as a finger lands, before the tap completes.
	function handlePrefetch() {
		if (!onTap) return;
		const prefs = getBirdiePreferences();
		prefetchBirdDetail({
			scientificName: bird.scientific_name,
			locale: prefs.locale,
			...(prefs.locationLat != null && prefs.locationLon != null ?
				{ lat: prefs.locationLat, lng: prefs.locationLon }
			:	{}),
		});
	}

	return (
		<li
			className={`bird-row ${isBlimping ? 'bird-row--blimp' : ''}`}
			onPointerDown={handlePrefetch}
		>
			<div className='bird-row__photo'>
				{hasImage ?
					<img
						src={bird.image_url}
						alt=''
						loading='lazy'
						decoding='async'
						onError={() => markBroken(bird.image_url)}
					/>
				:	<svg viewBox='0 0 24 24' width='26' height='26' fill='currentColor' aria-hidden='true'>
						<path d='M15.5 4a4.5 4.5 0 0 0-4.4 3.6L3 18h5.2A7.8 7.8 0 0 0 19 10.8V9l2.5-1.5L19 7a4.5 4.5 0 0 0-3.5-3Zm.5 3a1 1 0 1 1 0 2 1 1 0 0 1 0-2Z' />
					</svg>
				}
			</div>

			{(isNew || isBotd) && (
				<div className='bird-row__marks' aria-hidden='true'>
					{isNew && <span className='bird-row__new'>NEW</span>}
					{isBotd && (
						<span className='bird-row__botd' title='Bird of the day'>
							<svg viewBox='0 0 24 24' width='11' height='11' fill='currentColor'>
								<path d='m12 2.5 2.9 6.2 6.6.8-4.9 4.6 1.3 6.7L12 17.6l-5.9 3.2 1.3-6.7L2.5 9.5l6.6-.8Z' />
							</svg>
						</span>
					)}
				</div>
			)}

			<div className='min-w-0 flex-1'>
				<p className='bird-row__name'>{name}</p>
				<p className='bird-row__sci'>{bird.scientific_name}</p>
				<div className='bird-row__meta'>
					{bird.rarity && <RarityBadge tier={bird.rarity.tier} />}
					<span className='tabular-nums' aria-label={`Heard ${bird.count} times`}>
						{bird.count}×
					</span>
					<span aria-hidden='true'>·</span>
					<span className='truncate tabular-nums'>{timeLabel}</span>
				</div>
			</div>

			{onTap && (
				<button
					type='button'
					className='bird-row__hit'
					onClick={() => onTap(bird)}
					aria-label={`Open details for ${name}${isNew ? ', new today' : ''}${isBotd ? ', bird of the day' : ''}`}
				/>
			)}

			<button
				type='button'
				onClick={handleCopyClick}
				disabled={!birdUrl}
				aria-label={copyLabel}
				title={copyLabel}
				className={`birdie-copy-icon-button bird-row__copy ${copied ? 'birdie-copy-icon-button--copied' : ''}`}
			>
				<svg
					viewBox='0 0 24 24'
					width='16'
					height='16'
					fill='none'
					stroke='currentColor'
					strokeWidth='1.9'
					strokeLinecap='round'
					strokeLinejoin='round'
					aria-hidden='true'
				>
					{copied ?
						<path d='m6.5 12.5 3.4 3.4 7.6-8.1' />
					:	<>
							<circle cx='12' cy='12' r='8.5' />
							<path d='M3.9 9h16.2M3.9 15h16.2' />
							<path d='M12 3.5c2.5 2.2 4 5.2 4 8.5s-1.5 6.3-4 8.5c-2.5-2.2-4-5.2-4-8.5s1.5-6.3 4-8.5Z' />
						</>
					}
				</svg>
			</button>
		</li>
	);
});

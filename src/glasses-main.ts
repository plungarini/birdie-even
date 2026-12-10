import { OsEventTypeList, waitForEvenAppBridge, type EvenAppBridge } from '@evenrealities/even_hub_sdk';
import { initCapture, resumeCaptureIfStalled, startCapture, stopCapture } from './audio/capture';
import { config } from './config';
import { registerCaptureControlHandler } from './control';
import { generateBlackImageData, generateFrameImageData, loadBirdImageData } from './hud/bird-image';
import { generateHomeImageData } from './hud/home-image';
import { ANIM_FRAME_MS, IMG_H, IMG_W } from './hud/constants';
import { createHomeOrchestrator, type HomeOrchestrator } from './hud/home/orchestrator';
import {
	buildBodyText,
	buildFooterText,
	buildHeaderText,
	buildWaveContent,
	initialListeningContents,
	renderInitialListeningHud,
	renderStaticHud,
} from './hud/render';
import { MENU_ID } from './hud/menus';
import { CONFIRM_H, CONFIRM_W, HudSession, LAYOUTS } from './hud/session';
import { stateMachine } from './hud/state-machine';
import { centerLine } from './hud/utils';
import { WaveformBuffer } from './hud/waveform-buffer';
import {
	beginSession as journalBeginSession,
	endSession as journalEndSession,
	getJournalIndex,
	initJournalRepository,
	isInSessionDraft,
	isNewToday,
	isSessionActive as journalIsActive,
	recordDetections as journalRecordDetections,
	subscribeJournal,
} from './journal';
import { analyze } from './net/client';
import { AnalyzeError, type EnrichedDetection } from './net/types';
import {
	getAnalyzeRequestPreferences,
	getPreferencesState,
	initPreferences,
	subscribePreferences,
} from './preferences';
import { birdieStore } from './store';

let hudSession: HudSession | null = null;
let homeOrchestrator: HomeOrchestrator | null = null;
let analysisInFlight = false;
let lastHudStateType: string | null = null;
let hasLoggedFirstAudioPacket = false;
let lastAudioDiagnosticsAt = 0;
let captureSessionToken = 0;
let shouldKeepListening = false;
// The exit dialogue was requested with the mic already stopped. If the user cancels it, the
// listening state is reset on their next action (not before: a rebuild could cover the dialogue).
let exitRequested = false;

// Listening-mode loops & state.
const waveBuffer = new WaveformBuffer();
let animTick = 0;
let animTimer: ReturnType<typeof setInterval> | null = null;
let popupSpeciesKey: string | null = null;
let popupHeaderContent = '';
let popupBodyContent = '';
let popupFooterContent = '';
let imageContainerClear = true;
let homeImageSent = false;
// True while the "Stop this session?" overlay is shown on top of the listening page.
// The overlay is a container of that same page, so showing it is a text upgrade: the wave
// animation, the bird info and the photo behind it are never rebuilt or paused. Answering
// "No" rebuilds the page, because a blanked overlay would stay on top of the content.
let confirmingStop = false;
let stopChoiceYes = false; // default selection is "No": a stray tap never ends a session
const STOP_OVERLAY_INNER_W = CONFIRM_W - 8; // container width minus padding

function stopOverlayContent(): string {
	const choice = stopChoiceYes ? '[ Yes ]      No' : '  Yes      [ No ]';
	return [
		'',
		centerLine('Stop this session?', STOP_OVERLAY_INNER_W, 0),
		'',
		centerLine(choice, STOP_OVERLAY_INNER_W, 0),
	].join('\n');
}

function hideStopOverlay(): void {
	if (!confirmingStop) return;
	confirmingStop = false;
	blankStopOverlay();
}

function blankStopOverlay(): void {
	if (!isListeningLayoutActive()) return;
	hudSession?.upgradeText('stopConfirm', ' ');
	void generateBlackImageData(CONFIRM_W, CONFIRM_H).then((b) => {
		if (!confirmingStop && isListeningLayoutActive()) hudSession?.upgradeImage('stopFrame', b);
	});
}

/** Redraw the listening page with its current contents, removing the overlay containers' pixels. */
async function restoreListeningPage(): Promise<void> {
	if (!hudSession || !isListeningLayoutActive()) return;
	const rebuilt = await hudSession.rebuild({
		layout: LAYOUTS.listening,
		textContents: {
			...initialListeningContents(),
			wave: buildWaveContent(animTick, waveBuffer.toArrayTopToBottom()),
			birdHeader: popupHeaderContent || ' ',
			birdBody: popupBodyContent || ' ',
			birdFooter: popupFooterContent || ' ',
		},
	});
	if (!rebuilt) {
		// The overlay may have been reopened meanwhile: leave it alone then.
		if (!confirmingStop) blankStopOverlay();
		return;
	}

	// The rebuild emptied the image containers: send the current photo again.
	const key = popupSpeciesKey;
	const url = key === null ? undefined : birdieStore.getState().detectionsByKey[key]?.image_url;
	if (!url) {
		imageContainerClear = true;
		return;
	}
	const imageData = await loadBirdImageData(url);
	if (imageData && popupSpeciesKey === key && isListeningLayoutActive()) {
		hudSession.upgradeImage('birdImage', imageData);
		imageContainerClear = false;
	}
}

function handleCaptureIntent(intent: 'start' | 'stop' | 'toggle' = 'toggle') {
	// Starting or stopping from anywhere else always supersedes an open confirmation.
	hideStopOverlay();
	if (exitRequested) {
		exitRequested = false;
		shouldKeepListening = false;
		stateMachine.stopListening();
	}
	const currentType = stateMachine.getState().type;
	const wantsStart = intent === 'start' || (intent === 'toggle' && (currentType === 'IDLE' || currentType === 'ERROR'));

	if (wantsStart) {
		shouldKeepListening = true;
		stateMachine.startListening();
		return;
	}

	shouldKeepListening = false;
	captureSessionToken += 1;
	analysisInFlight = false;
	stateMachine.stopListening();
}

/** Glasses-side stop is guarded: ask first, keep capturing until the user answers. */
function requestStopConfirmation(): void {
	if (!hudSession || confirmingStop || !isListeningLayoutActive()) return;
	confirmingStop = true;
	stopChoiceYes = false;
	hudSession.upgradeText('stopConfirm', stopOverlayContent());
	void generateFrameImageData(CONFIRM_W, CONFIRM_H).then((b) => {
		if (confirmingStop && isListeningLayoutActive()) hudSession?.upgradeImage('stopFrame', b);
	});
}

function toggleStopChoice(): void {
	if (!confirmingStop || !isListeningLayoutActive()) return;
	stopChoiceYes = !stopChoiceYes;
	hudSession?.upgradeText('stopConfirm', stopOverlayContent());
}

function answerStopConfirmation(): void {
	if (!confirmingStop) return;
	if (stopChoiceYes) {
		handleCaptureIntent('stop');
		return;
	}
	confirmingStop = false;
	restoreListeningPage().catch((err) => console.error('[birdie] restoreListeningPage failed', err));
}

function closeApp(bridge: EvenAppBridge): void {
	// Stop capture first so the mic is never left hot, then ask the host to exit.
	confirmingStop = false;
	shouldKeepListening = false;
	captureSessionToken += 1;
	analysisInFlight = false;
	birdieStore.setCaptureActive(false);
	exitRequested = isListeningState(stateMachine.getState().type);
	void stopCapture();
	void bridge.shutDownPageContainer(1).catch((err) => console.error('[birdie] shutDownPageContainer failed', err));
}

function handleMenuSelection(itemID: number): void {
	switch (itemID) {
		case MENU_ID.startListening:
		case MENU_ID.retry:
			handleCaptureIntent('start');
			break;
		case MENU_ID.stopListening:
			requestStopConfirmation();
			break;
	}
}

function getAnalyzeErrorDetails(err: unknown) {
	if (err instanceof AnalyzeError) {
		return {
			message: err.message,
			status: err.status ?? null,
			phase: err.phase ?? 'unknown',
			endpoint: config.analyzeUrl,
		};
	}
	return {
		message: err instanceof Error ? err.message : String(err),
		status: null,
		phase: 'unknown',
		endpoint: config.analyzeUrl,
	};
}

function isListeningLayoutActive(): boolean {
	return hudSession?.getActiveLayoutKey() === LAYOUTS.listening.key;
}

function isHomeLayoutActive(): boolean {
	return hudSession?.getActiveLayoutKey() === LAYOUTS.home.key;
}

async function renderStateBackdrop(): Promise<void> {
	if (!hudSession) return;
	const state = stateMachine.getState();
	if (state.type === 'IDLE') {
		await renderHome();
		return;
	}
	homeImageSent = false;
	homeOrchestrator?.onExitHome();
	await hudSession.render(renderStaticHud(state));
}

async function renderHome(): Promise<void> {
	if (!hudSession || !homeOrchestrator) return;
	const wasHome = isHomeLayoutActive();
	await hudSession.render(homeOrchestrator.initialRender());
	homeOrchestrator.onEnterHome();
	if (!wasHome) homeImageSent = false;
	if (!homeImageSent && isHomeLayoutActive()) {
		const bytes = await generateHomeImageData();
		if (bytes && isHomeLayoutActive()) {
			hudSession.upgradeImage('homeImage', bytes);
			homeImageSent = true;
		}
	}
}

async function renderListeningInitial(): Promise<void> {
	if (!hudSession) return;
	homeOrchestrator?.onExitHome();
	await hudSession.render(renderInitialListeningHud());
	// Per SDK docs, image container starts as an invisible placeholder — no initial send needed.
	popupSpeciesKey = null;
	popupHeaderContent = '';
	popupBodyContent = '';
	popupFooterContent = '';
	imageContainerClear = true;
	homeImageSent = false;
}

function startAnimLoop(): void {
	if (animTimer) return;
	animTimer = setInterval(() => {
		if (!hudSession || !isListeningLayoutActive()) return;
		animTick += 1;
		const wave = buildWaveContent(animTick, waveBuffer.toArrayTopToBottom());
		hudSession.upgradeText('wave', wave);
	}, ANIM_FRAME_MS);
}

function stopAnimLoop(): void {
	if (animTimer) {
		clearInterval(animTimer);
		animTimer = null;
	}
}

function renderListeningIfCaptureIsActive(): void {
	if (isListeningLayoutActive()) {
		startAnimLoop();
		return;
	}
	if (!isListeningState(stateMachine.getState().type)) return;
	renderListeningInitial()
		.then(() => {
			if (isListeningState(stateMachine.getState().type)) {
				startAnimLoop();
			}
		})
		.catch((err) => console.error('[birdie] renderListeningInitial failed', err));
}

async function dismissPopup(): Promise<void> {
	popupSpeciesKey = null;
	popupHeaderContent = '';
	popupBodyContent = '';
	popupFooterContent = '';
	if (!hudSession || !isListeningLayoutActive()) return;
	hudSession.upgradeText('birdHeader', ' ');
	hudSession.upgradeText('birdBody', ' ');
	hudSession.upgradeText('birdFooter', ' ');
	if (!imageContainerClear) {
		const black = await generateBlackImageData(IMG_W, IMG_H);
		hudSession.upgradeImage('birdImage', black);
		imageContainerClear = true;
	}
}

function upgradePopupHeader(content: string): void {
	if (!hudSession || !isListeningLayoutActive()) return;
	if (popupHeaderContent === content) return;
	hudSession.upgradeText('birdHeader', content);
	popupHeaderContent = content;
}

function upgradePopupBody(content: string): void {
	if (!hudSession || !isListeningLayoutActive()) return;
	if (popupBodyContent === content) return;
	hudSession.upgradeText('birdBody', content);
	popupBodyContent = content;
}

function upgradePopupFooter(content: string): void {
	if (!hudSession || !isListeningLayoutActive()) return;
	if (popupFooterContent === content) return;
	hudSession.upgradeText('birdFooter', content);
	popupFooterContent = content;
}

async function showOrRefreshPopupForKey(key: string): Promise<void> {
	if (!hudSession || !isListeningLayoutActive()) return;
	const detection = birdieStore.getState().detectionsByKey[key];
	if (!detection) return;

	const lifeEntry = getJournalIndex().lifeList[detection.scientific_name];
	const isNew =
		birdieStore.getState().latestNewKeys.includes(detection.scientific_name) ||
		isNewToday(lifeEntry?.firstIdentifiedAt ?? detection.firstDetectedAt);

	const nextHeader = buildHeaderText(detection);
	const nextBody = buildBodyText(detection);
	const nextFooter = buildFooterText(detection, isNew);

	const isSameBird = popupSpeciesKey === key;
	popupSpeciesKey = key;
	// Text goes through the text serial queue; the body changes least often
	// (tagline is per-species) so we still push it on every refresh to catch
	// late-arriving Wikipedia summaries.
	upgradePopupHeader(nextHeader);
	upgradePopupBody(nextBody);
	upgradePopupFooter(nextFooter);

	if (!isSameBird && detection.image_url) {
		const imageData = await loadBirdImageData(detection.image_url);
		if (imageData && popupSpeciesKey === key && isListeningLayoutActive()) {
			hudSession.upgradeImage('birdImage', imageData);
			imageContainerClear = false;
		}
	}
}

async function onWavReady(wav: Blob) {
	if (analysisInFlight) {
		console.warn('[birdie] dropping audio flush while analysis is already in flight');
		return;
	}

	const requestToken = captureSessionToken;
	analysisInFlight = true;
	birdieStore.updateDiagnostics({
		lastAnalyzeStatus: `analyzing ${wav.size}B clip`,
		lastAnalyzeAt: Date.now(),
	});
	stateMachine.onAnalysisStart();

	try {
		console.log('[birdie] analyze start', { wavBytes: wav.size });
		const detections = await analyze(wav, getAnalyzeRequestPreferences());
		if (requestToken !== captureSessionToken || stateMachine.getState().type === 'IDLE') {
			console.log('[birdie] stale analyze result ignored');
			return;
		}
		console.log('[birdie] analyze success', { detections: detections.length });
		const threshold = birdieStore.getState().preferences.threshold;
		const filtered: EnrichedDetection[] = detections.filter((d) => d.confidence >= threshold);
		if (journalIsActive() && filtered.length > 0) {
			const result = journalRecordDetections(filtered);
			birdieStore.setLatestNewKeys(result.newSpeciesKeys);
		} else {
			birdieStore.setLatestNewKeys([]);
		}
		stateMachine.onDetections(detections, detections);
	} catch (err) {
		const details = getAnalyzeErrorDetails(err);
		if (requestToken !== captureSessionToken || stateMachine.getState().type === 'IDLE') {
			console.log('[birdie] stale analyze error ignored', details);
			return;
		}
		console.error('[birdie] analyze failed', details);
		stateMachine.onNetworkError(details.message);
	} finally {
		analysisInFlight = false;
	}
}

async function main() {
	console.log('[birdie] glasses layer starting');

	let bridge: EvenAppBridge;
	try {
		bridge = await waitForEvenAppBridge();
		console.log('[birdie] bridge acquired');
	} catch (err) {
		console.error('[birdie] bridge unavailable', err);
		return;
	}

	hudSession = new HudSession(bridge);
	await initPreferences(bridge);
	await initJournalRepository(bridge);
	// Species that leave the life list (deleted sessions) also leave the heard list.
	let lifeKeys = Object.keys(getJournalIndex().lifeList);
	subscribeJournal(() => {
		const { lifeList } = getJournalIndex();
		const gone = lifeKeys.filter((key) => !lifeList[key] && !isInSessionDraft(key));
		lifeKeys = Object.keys(lifeList);
		if (gone.length > 0) birdieStore.forgetSpecies(gone);
	});
	homeOrchestrator = createHomeOrchestrator(hudSession);
	birdieStore.setPreferences(getPreferencesState().values);
	subscribePreferences(() => {
		birdieStore.setPreferences(getPreferencesState().values);
	});
	registerCaptureControlHandler(handleCaptureIntent);
	birdieStore.setCaptureActive(false);
	initCapture(bridge, onWavReady, {
		onAudioChunk: (size) => {
			const now = Date.now();
			if (!hasLoggedFirstAudioPacket) {
				birdieStore.updateDiagnostics({ lastAudioPacketAt: now, lastCaptureError: null });
				console.log('[birdie] first audio packet received', { size });
				hasLoggedFirstAudioPacket = true;
				lastAudioDiagnosticsAt = now;
				return;
			}
			if (now - lastAudioDiagnosticsAt >= 3000) {
				birdieStore.updateDiagnostics({ lastAudioPacketAt: now });
				lastAudioDiagnosticsAt = now;
			}
		},
		onWaveformPeak: (peak) => {
			birdieStore.pushWaveformPeak(peak);
			waveBuffer.push(peak);
		},
		onCaptureState: (event, details) => {
			if (event === 'started') {
				hasLoggedFirstAudioPacket = false;
				lastAudioDiagnosticsAt = 0;
				birdieStore.setCaptureActive(true);
				birdieStore.resetWaveform();
				waveBuffer.reset();
				if (!journalIsActive()) journalBeginSession();
				renderListeningIfCaptureIsActive();
				birdieStore.updateDiagnostics({
					lastCaptureStartedAt: Date.now(),
					lastCaptureError: null,
					lastAnalyzeStatus: 'capture started',
				});
				return;
			}
			if (event === 'flushed') {
				const byteLength =
					typeof details === 'object' && details !== null && 'byteLength' in details
						? Number((details as { byteLength: unknown }).byteLength) || 0
						: 0;
				birdieStore.updateDiagnostics({
					lastFlushBytes: byteLength,
					lastAnalyzeStatus: `flushed ${byteLength}B clip`,
				});
				return;
			}
			if (event === 'stopped') {
				hasLoggedFirstAudioPacket = false;
				lastAudioDiagnosticsAt = 0;
				birdieStore.setCaptureActive(false);
				birdieStore.resetWaveform();
				waveBuffer.reset();
				if (journalIsActive()) {
					void journalEndSession().catch((err) =>
						console.error('[birdie] journal endSession failed', err),
					);
				}
				birdieStore.setLatestNewKeys([]);
				return;
			}
			if (event === 'capture-error') {
				const message = details instanceof Error ? details.message : String(details);
				birdieStore.setCaptureActive(false);
				if (journalIsActive()) {
					void journalEndSession().catch((err) =>
						console.error('[birdie] journal endSession failed (error path)', err),
					);
				}
				birdieStore.setLatestNewKeys([]);
				birdieStore.updateDiagnostics({
					lastCaptureError: message,
					lastAnalyzeStatus: `capture error: ${message}`,
				});
			}
		},
	});

	// Respond to HUD state changes.
	stateMachine.subscribe(() => {
		const s = stateMachine.getState();
		console.log('[birdie] state transition', { from: lastHudStateType, to: s.type });
		birdieStore.setHudState(s);

		const entersListeningLayout =
			s.type === 'LISTENING' || s.type === 'ANALYZING' || s.type === 'DETECTED' || s.type === 'NO_DETECTION';
		// Capture stopped or failed underneath an open confirmation: it no longer applies.
		if (confirmingStop && !entersListeningLayout) confirmingStop = false;

		if (entersListeningLayout && (!lastHudStateType || !isListeningState(lastHudStateType))) {
			// Draw listening UI only after capture reports that the microphone started.
			if (birdieStore.getState().isCaptureActive) {
				renderListeningIfCaptureIsActive();
			}
		} else if (!entersListeningLayout && lastHudStateType && isListeningState(lastHudStateType)) {
			stopAnimLoop();
			popupSpeciesKey = null;
			popupHeaderContent = '';
			popupBodyContent = '';
			popupFooterContent = '';
			imageContainerClear = true;
			renderStateBackdrop().catch((err) => console.error('[birdie] renderStateBackdrop failed', err));
		} else if (!entersListeningLayout) {
			renderStateBackdrop().catch((err) => console.error('[birdie] renderStateBackdrop failed', err));
		}

		// Start/stop audio capture based on state.
		if (s.type === 'LISTENING' && lastHudStateType !== 'LISTENING') {
			if (!shouldKeepListening) {
				console.log('[birdie] ignoring retry to LISTENING because capture was stopped by user');
				stateMachine.forceIdle();
				return;
			}
			captureSessionToken += 1;
			void startCapture().catch((err) => {
				const message = err instanceof Error ? err.message : String(err);
				birdieStore.setCaptureActive(false);
				console.error('[birdie] startCapture failed', message);
				birdieStore.updateDiagnostics({
					lastCaptureError: message,
					lastAnalyzeStatus: `capture failed: ${message}`,
				});
				stateMachine.onCaptureError(message);
			});
		} else if (s.type === 'IDLE' && lastHudStateType !== 'IDLE') {
			captureSessionToken += 1;
			birdieStore.setCaptureActive(false);
			void stopCapture();
		}

		// If DETECTED: surface popup for current top.
		if (s.type === 'DETECTED') {
			const key = s.top.scientific_name;
			showOrRefreshPopupForKey(key).catch((err) => console.error('[birdie] showOrRefreshPopupForKey failed', err));
		} else if (s.type === 'NO_DETECTION' && popupSpeciesKey !== null) {
			dismissPopup().catch((err) => console.error('[birdie] dismissPopup failed', err));
		}

		lastHudStateType = s.type;
	});

	bridge.onEvenHubEvent((event) => {
		// Ignore audio frames — capture.ts has its own listener for them.
		if ((event as { audioEvent?: unknown }).audioEvent !== undefined) return;

		// Per docs/input-events.md, clicks can arrive on textEvent, sysEvent
		// (simulator) or listEvent, so we coalesce across all three.
		const type =
			event.textEvent?.eventType ??
			event.sysEvent?.eventType ??
			event.listEvent?.eventType;
		const hasInteractionEvent =
			event.textEvent !== undefined ||
			event.sysEvent !== undefined ||
			event.listEvent !== undefined;

		if (type === OsEventTypeList.FOREGROUND_ENTER_EVENT) {
			console.log('[birdie] foreground enter');
			void resumeCaptureIfStalled();
			return;
		}

		if (type === OsEventTypeList.FOREGROUND_EXIT_EVENT) {
			console.log('[birdie] foreground exit');
			return;
		}

		// The host is closing the page (the menu's Close item, the exit dialogue, or a lost link):
		// release the mic and save the session.
		if (type === OsEventTypeList.SYSTEM_EXIT_EVENT || type === OsEventTypeList.ABNORMAL_EXIT_EVENT) {
			console.log('[birdie] exit', { type });
			handleCaptureIntent('stop');
			return;
		}

		// Menu selections carry no textEvent/sysEvent type: handle them before tap logic.
		const menuItemID = event.menuItemClickEvent?.itemID;
		if (menuItemID !== undefined) {
			handleMenuSelection(menuItemID);
			return;
		}

		// Even Hub submission requirement: root-page double-tap must invoke the
		// host's exit dialogue via shutDownPageContainer(1). closeApp stops capture
		// first so we don't leave the mic hot on exit.
		if (type === OsEventTypeList.DOUBLE_CLICK_EVENT) {
			closeApp(bridge);
			return;
		}

		// The exit dialogue was cancelled: this gesture only brings the HUD back in step.
		if (exitRequested && hasInteractionEvent) {
			handleCaptureIntent('stop');
			return;
		}

		// Stop confirmation overlay: scroll flips Yes/No, tap answers.
		if (confirmingStop) {
			if (type === OsEventTypeList.SCROLL_TOP_EVENT || type === OsEventTypeList.SCROLL_BOTTOM_EVENT) {
				toggleStopChoice();
			} else if (type === OsEventTypeList.CLICK_EVENT || (type === undefined && hasInteractionEvent)) {
				answerStopConfirmation();
			}
			return;
		}

		// CLICK_EVENT = 0 is normalized to undefined by the SDK's fromJson
		// (docs/input-events.md §"Event quirks"). Match both forms, but only
		// when an interaction event object is actually present so we don't
		// fire on unrelated payloads.
		if (type === OsEventTypeList.CLICK_EVENT || (type === undefined && hasInteractionEvent)) {
			if (isListeningState(stateMachine.getState().type)) {
				requestStopConfirmation();
			} else {
				handleCaptureIntent('start');
			}
			return;
		}
	});

	// onForegroundEnter() fires the state-machine subscriber synchronously,
	// which already kicks off the initial renderStateBackdrop(). Awaiting a
	// second render here would race the first one through createStartUpPage,
	// adding 100-300 ms of avoidable startup delay before the home image even
	// starts transferring over BLE.
	stateMachine.onForegroundEnter();

	console.log('[birdie] glasses layer ready');
}

function isListeningState(t: string): boolean {
	return t === 'LISTENING' || t === 'ANALYZING' || t === 'DETECTED' || t === 'NO_DETECTION';
}

main().catch((err) => console.error('[birdie] fatal error', err));

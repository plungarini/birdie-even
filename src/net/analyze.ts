import { config } from '../config';
import { attachRarity } from './inat';
import {
	AnalyzeError,
	type AnalyzeRequestPreferences,
	type AnalyzeResponse,
	type EnrichedDetection,
} from './types';

// Above the worker's worst case (15 s BirdNET + 5 s enrichment), plus the upload.
const TIMEOUT_MS = 25_000;

export async function analyze(wavBlob: Blob, preferences: AnalyzeRequestPreferences): Promise<EnrichedDetection[]> {
  const form = new FormData();
  form.append('file', wavBlob, 'audio.wav');
  form.append('settings', JSON.stringify(preferences));

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  let res: Response;
  try {
    res = await fetch(config.analyzeUrl, {
      method: 'POST',
      body: form,
      signal: controller.signal,
    });
  } catch (err) {
    console.warn('[birdie] analyze fetch failed', config.analyzeUrl, err);
    const msg =
      err instanceof DOMException && err.name === 'AbortError'
        ? 'Bird analysis timed out.'
        : navigator.onLine === false
          ? "You're offline."
          : "Can't reach the bird analysis server.";
    throw new AnalyzeError(msg, undefined, 'fetch');
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) {
    // The body is for the log; the screen and the HUD get a short message.
    console.warn('[birdie] analyze http', res.status, await res.text().catch(() => ''));
    const message =
      res.status === 429
        ? 'Too many requests. Try again in a minute.'
        : `Bird analysis is unavailable (HTTP ${res.status}).`;
    throw new AnalyzeError(message, res.status, 'http');
  }

  let body: AnalyzeResponse;
  try {
    body = (await res.json()) as AnalyzeResponse;
  } catch {
    throw new AnalyzeError('invalid JSON from worker', res.status, 'invalid-json');
  }

  if (body.error) throw new AnalyzeError(body.error, res.status, 'worker-error');

  const detections = Array.isArray(body.detections) ? body.detections : [];
  const { lat, lon } = preferences;
  if (typeof lat === 'number' && typeof lon === 'number') {
    await attachRarity(detections, { lat, lng: lon });
  }
  return detections.sort((a, b) => b.confidence - a.confidence);
}

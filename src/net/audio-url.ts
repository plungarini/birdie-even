import { config } from '../config';

// Built here from the recording id instead of trusting the payload's audioUrl:
// the Worker used to prefix it with the WebView's own Origin, which serves no audio.
export function recordingAudioUrl(id: string): string {
	const path = `/xc/audio/${encodeURIComponent(id)}`;
	return config.useLocalAnalyzeProxy ? path : `${config.workerUrl}${path}`;
}

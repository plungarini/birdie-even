// Opens a web page from a banner. The app runs inside the Even app's WebView, where a plain
// window.open is expected to hand the URL to the phone's browser (not verified in the real WebView).
export function openExternal(url: string): void {
	window.open(url, '_blank', 'noopener,noreferrer');
}

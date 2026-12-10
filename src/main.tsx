import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router';
import App from './App';
import './app.css';
import './webview/birds.css';
import './debug/logs';
import { birdOfTheDayProvider } from './banners/bird-of-the-day/day-cache';
import { startBirdOfTheDayUpdates } from './banners/bird-of-the-day/updates';
import { setBotdProvider } from './points';
// Side-effect import: bootstraps the raw-SDK glasses/HUD layer in the same bundle.
// The two layers never import each other; they share state via `./store` only.
import './glasses-main';
import { startWidgetMirror } from './widget/mirror';

// The journal recorder needs today's bird even if Home is never opened.
setBotdProvider(birdOfTheDayProvider);
startBirdOfTheDayUpdates();
startWidgetMirror();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HashRouter>
      <App />
    </HashRouter>
  </StrictMode>,
);

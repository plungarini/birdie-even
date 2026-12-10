import { Button, Card } from 'even-toolkit/web';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useSearchParams } from 'react-router';
import appManifest from '../../app.json';
import { config } from '../config';
import { clearJournal, getJournalState, requestCurrentLocation, subscribeJournal } from '../journal';
import { getLocaleLabel, resolveSupportedLocale } from '../locale';
import type { I18nLangsResponse } from '../net/types';
import {
  clearBirdieLocation,
  getPreferencesState,
  preferenceRanges,
  subscribePreferences,
  updateBirdiePreferences,
} from '../preferences';
import { WidgetSection } from '../widget/settings';

function usePreferencesState() {
  return useSyncExternalStore(subscribePreferences, getPreferencesState, getPreferencesState);
}

function useJournal() {
  return useSyncExternalStore(subscribeJournal, getJournalState, getJournalState);
}

function formatPercent(value: number): string {
  return `${Math.round(value * 100)}%`;
}

function formatSeconds(valueMs: number): string {
  return `${Math.round(valueMs / 1000)}s`;
}

function formatCoordinate(value: number | null): string {
  return value === null ? 'Unset' : value.toFixed(4);
}

function PreferenceSlider({
  label,
  description,
  value,
  min,
  max,
  step,
  displayValue,
  onChange,
}: {
  label: string;
  description: string;
  value: number;
  min: number;
  max: number;
  step: number;
  displayValue: string;
  onChange: (value: number) => void;
}) {
  return (
    <div className="birdie-setting-group">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="birdie-setting-label">{label}</p>
          <p className="birdie-setting-help">{description}</p>
        </div>
        <span className="birdie-setting-value">{displayValue}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.currentTarget.value))}
        className="birdie-slider"
      />
    </div>
  );
}

export function SettingsView() {
  const { values: preferences } = usePreferencesState();
  const journal = useJournal();
  const [journalStatus, setJournalStatus] = useState<string | null>(null);
  const [localeOptions, setLocaleOptions] = useState<string[]>(['en_us']);
  const [locationStatus, setLocationStatus] = useState<string | null>(null);
  const [latInput, setLatInput] = useState(preferences.locationLat?.toFixed(6) ?? '');
  const [lonInput, setLonInput] = useState(preferences.locationLon?.toFixed(6) ?? '');

  // Deep link from the Home banner: /settings?section=location
  const [searchParams] = useSearchParams();
  const locationRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (searchParams.get('section') === 'location') locationRef.current?.scrollIntoView({ block: 'start' });
  }, [searchParams]);

  useEffect(() => {
    setLatInput(preferences.locationLat?.toFixed(6) ?? '');
    setLonInput(preferences.locationLon?.toFixed(6) ?? '');
  }, [preferences.locationLat, preferences.locationLon]);

  useEffect(() => {
    let cancelled = false;

    async function loadLocaleOptions() {
      try {
        const response = await fetch(config.useLocalAnalyzeProxy ? '/i18n/langs' : `${config.workerUrl}/i18n/langs`);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const body = (await response.json()) as I18nLangsResponse;
        const langs = Array.isArray(body.langs) && body.langs.length > 0 ? body.langs : ['en_us'];
        if (!cancelled) {
          setLocaleOptions(Array.from(new Set(['en_us', ...langs])));
        }
      } catch {
        if (!cancelled) {
          setLocaleOptions(['en_us']);
        }
      }
    }

    void loadLocaleOptions();
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleRequestLocation() {
    setLocationStatus('Requesting current location…');
    const result = await requestCurrentLocation();
    if (result.location) {
      updateBirdiePreferences({
        locationLat: result.location.lat,
        locationLon: result.location.lon,
      });
      setLocationStatus('Saved current location for future BirdNET requests.');
    } else {
      setLocationStatus('Location permission was denied or unavailable.');
    }
  }

  function updateManualLatitude(raw: string) {
    setLatInput(raw);
    if (raw.trim() === '') {
      updateBirdiePreferences({ locationLat: null });
      return;
    }
    const value = Number(raw);
    if (Number.isFinite(value)) {
      updateBirdiePreferences({ locationLat: value });
    }
  }

  function updateManualLongitude(raw: string) {
    setLonInput(raw);
    if (raw.trim() === '') {
      updateBirdiePreferences({ locationLon: null });
      return;
    }
    const value = Number(raw);
    if (Number.isFinite(value)) {
      updateBirdiePreferences({ locationLon: value });
    }
  }

  return (
    <div className="birdie-scroll-panel">
      <div className="flex flex-col gap-5 pb-6">
        <section className="flex flex-col gap-3">
          <p className="birdie-section-title">Audio capture</p>
          <Card padding="none" className="birdie-surface-card">
            <div className="birdie-card-body flex flex-col gap-4">
              <label className="birdie-field">
                <span className="birdie-setting-label">Microphone source</span>
                <select
                  value={preferences.microphoneSource}
                  onChange={(event) =>
                    updateBirdiePreferences({
                      microphoneSource: event.currentTarget.value === 'phone' ? 'phone' : 'g2',
                    })}
                  className="birdie-input"
                >
                  <option value="g2">G2 glasses microphone</option>
                  <option value="phone">Phone microphone</option>
                </select>
                <span className="birdie-setting-help">
                  G2 uses the glasses mic through the Even bridge. Phone uses the phone's mic, also through the Even bridge.
                </span>
              </label>
              <PreferenceSlider
                label="Inference Interval"
                description="How often BirdNET analyzes audio. Lower values are more responsive but use more battery."
                value={preferences.inferenceIntervalMs}
                min={preferenceRanges.inferenceIntervalMs.min}
                max={preferenceRanges.inferenceIntervalMs.max}
                step={preferenceRanges.inferenceIntervalMs.step}
                displayValue={formatSeconds(preferences.inferenceIntervalMs)}
                onChange={(value) => updateBirdiePreferences({ inferenceIntervalMs: value })}
              />
              <PreferenceSlider
                label="Mic Gain"
                description="Digital volume boost before upload. Use it if the microphone sounds too quiet."
                value={preferences.micGain}
                min={preferenceRanges.micGain.min}
                max={preferenceRanges.micGain.max}
                step={preferenceRanges.micGain.step}
                displayValue={`${preferences.micGain.toFixed(1)}×`}
                onChange={(value) => updateBirdiePreferences({ micGain: value })}
              />
              <div className="grid grid-cols-3 gap-3 pt-1">
                <div className="birdie-setting-mini">
                  <p className="text-detail uppercase tracking-[0.18em] text-text-dim">Sample rate</p>
                  <p className="mt-2 text-normal-title text-text">{config.sampleRate / 1000}kHz</p>
                </div>
                <div className="birdie-setting-mini">
                  <p className="text-detail uppercase tracking-[0.18em] text-text-dim">Channels</p>
                  <p className="mt-2 text-normal-title text-text">{config.channels === 1 ? 'Mono' : String(config.channels)}</p>
                </div>
                <div className="birdie-setting-mini">
                  <p className="text-detail uppercase tracking-[0.18em] text-text-dim">Bit depth</p>
                  <p className="mt-2 text-normal-title text-text">{config.bitDepth}-bit</p>
                </div>
              </div>
            </div>
          </Card>
        </section>

        <section className="flex flex-col gap-3">
          <p className="birdie-section-title">Analysis thresholds</p>
          <Card padding="none" className="birdie-surface-card">
            <div className="birdie-card-body flex flex-col gap-4">
              <PreferenceSlider
                label="Threshold"
                description="Minimum confidence score required to show a detection."
                value={preferences.threshold}
                min={preferenceRanges.threshold.min}
                max={preferenceRanges.threshold.max}
                step={preferenceRanges.threshold.step}
                displayValue={formatPercent(preferences.threshold)}
                onChange={(value) => updateBirdiePreferences({ threshold: value })}
              />
              <PreferenceSlider
                label="Sensitivity"
                description="Higher sensitivity detects more birds but may increase false positives."
                value={preferences.sensitivity}
                min={preferenceRanges.sensitivity.min}
                max={preferenceRanges.sensitivity.max}
                step={preferenceRanges.sensitivity.step}
                displayValue={preferences.sensitivity.toFixed(2)}
                onChange={(value) => updateBirdiePreferences({ sensitivity: value })}
              />
            </div>
          </Card>
        </section>

        <section ref={locationRef} className="flex flex-col gap-3">
          <p className="birdie-section-title">Location</p>
          <Card padding="none" className="birdie-surface-card">
            <div className="birdie-card-body flex flex-col gap-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="birdie-setting-mini">
                  <p className="text-detail uppercase tracking-[0.18em] text-text-dim">Latitude</p>
                  <p className="mt-2 text-normal-title text-text">{formatCoordinate(preferences.locationLat)}</p>
                </div>
                <div className="birdie-setting-mini">
                  <p className="text-detail uppercase tracking-[0.18em] text-text-dim">Longitude</p>
                  <p className="mt-2 text-normal-title text-text">{formatCoordinate(preferences.locationLon)}</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-3">
                <Button variant="default" onClick={handleRequestLocation} className="birdie-quiet-button">
                  Use current location
                </Button>
                <Button
                  variant="default"
                  onClick={() => {
                    clearBirdieLocation();
                    setLocationStatus('Cleared saved coordinates.');
                  }}
                  className="birdie-quiet-button"
                >
                  Clear location
                </Button>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="birdie-field">
                  <span className="birdie-setting-label">Manual latitude</span>
                  <input
                    type="number"
                    step="0.000001"
                    min="-90"
                    max="90"
                    value={latInput}
                    onChange={(event) => updateManualLatitude(event.currentTarget.value)}
                    className="birdie-input"
                    placeholder="e.g. 44.4949"
                  />
                </label>
                <label className="birdie-field">
                  <span className="birdie-setting-label">Manual longitude</span>
                  <input
                    type="number"
                    step="0.000001"
                    min="-180"
                    max="180"
                    value={lonInput}
                    onChange={(event) => updateManualLongitude(event.currentTarget.value)}
                    className="birdie-input"
                    placeholder="e.g. 11.3426"
                  />
                </label>
              </div>
              {preferences.locationPromptDismissed ?
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-detail text-text-dim">Home location reminder is hidden</p>
                  <Button
                    variant="default"
                    onClick={() => updateBirdiePreferences({ locationPromptDismissed: false })}
                    className="birdie-quiet-button"
                  >
                    Show again
                  </Button>
                </div>
              : null}
              <p className="text-detail text-text-dim">
                {locationStatus ?? 'Location is optional. Birdie will still analyze clips when coordinates are unset.'}
              </p>
            </div>
          </Card>
        </section>

        <section className="flex flex-col gap-3">
          <p className="birdie-section-title">Bird name language</p>
          <Card padding="none" className="birdie-surface-card">
            <div className="birdie-card-body">
              <label className="birdie-field">
                <span className="birdie-setting-label">Language</span>
                <select
                  value={preferences.locale}
                  onChange={(event) => updateBirdiePreferences({ locale: resolveSupportedLocale(event.currentTarget.value) })}
                  className="birdie-input"
                >
                  {localeOptions.map((locale) => (
                    <option key={locale} value={locale}>
                      {getLocaleLabel(locale)} ({locale})
                    </option>
                  ))}
                </select>
                <span className="birdie-setting-help">
                  Birdie localizes common names from eBird taxonomy. Scientific names always stay unchanged.
                </span>
              </label>
            </div>
          </Card>
        </section>

        <WidgetSection />
        <section className="flex flex-col gap-3">
          <p className="birdie-section-title">Journal</p>
          <Card padding="none" className="birdie-surface-card">
            <div className="birdie-card-body flex flex-col gap-4">
              <label className="flex cursor-pointer items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="birdie-setting-label">Keep empty sessions</p>
                  <p className="birdie-setting-help">
                    By default, sessions with no detections are discarded on Stop. Turn this on to save them anyway.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={preferences.keepEmptySessions}
                  onChange={(event) =>
                    updateBirdiePreferences({ keepEmptySessions: event.currentTarget.checked })
                  }
                  className="mt-1 h-5 w-5 cursor-pointer"
                />
              </label>
              <label className="flex cursor-pointer items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="birdie-setting-label">Show city in sessions</p>
                  <p className="birdie-setting-help">
                    Resolve coordinates to a city name in session cards. Requires location to be set.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={preferences.sessionShowCity}
                  onChange={(event) =>
                    updateBirdiePreferences({ sessionShowCity: event.currentTarget.checked })
                  }
                  className="mt-1 h-5 w-5 cursor-pointer"
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <div className="birdie-setting-mini">
                  <p className="text-detail uppercase tracking-[0.18em] text-text-dim">Sessions saved</p>
                  <p className="mt-2 text-normal-title text-text">{journal.index.sessionIds.length}</p>
                </div>
                <div className="birdie-setting-mini">
                  <p className="text-detail uppercase tracking-[0.18em] text-text-dim">Life list size</p>
                  <p className="mt-2 text-normal-title text-text">{Object.keys(journal.index.lifeList).length}</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-3">
                <Button
                  variant="default"
                  onClick={() => {
                    const ok = window.confirm(
                      'Erase all saved sessions and your life list? This cannot be undone.',
                    );
                    if (!ok) return;
                    void clearJournal().then(() => setJournalStatus('Journal cleared.'));
                  }}
                  className="birdie-quiet-button"
                >
                  Clear journal
                </Button>
              </div>
              {journalStatus ? (
                <p className="text-detail text-text-dim">{journalStatus}</p>
              ) : null}
            </div>
          </Card>
        </section>

        <section className="flex flex-col gap-3">
          <p className="birdie-section-title">Troubleshooting</p>
          <Card padding="none" className="birdie-surface-card">
            <div className="birdie-card-body">
              <label className="flex cursor-pointer items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="birdie-setting-label">Debug mode</p>
                  <p className="birdie-setting-help">
                    Adds a Debug tab with diagnostics and the app's activity log. Only needed when something is not working.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={preferences.debugMode}
                  onChange={(event) => updateBirdiePreferences({ debugMode: event.currentTarget.checked })}
                  className="birdie-checkbox mt-1 cursor-pointer"
                />
              </label>
            </div>
          </Card>
        </section>

        <section className="flex flex-col gap-1.5">
          <p className="birdie-section-title">Data &amp; credits</p>
          <ul className="m-0 list-none p-0 text-detail leading-relaxed text-text/75">
            <li>Bird identification: BirdNET (K. Lisa Yang Center for Conservation Bioacoustics and Chemnitz University of Technology), CC BY-NC-SA 4.0</li>
            <li>Weather: Open-Meteo, CC BY 4.0</li>
            <li>Observations and photos, also in the Dashboard widget: iNaturalist; each photo keeps its author's licence</li>
            <li>Recordings: Xeno-canto and its recordists, Creative Commons licences</li>
            <li>Descriptions: Wikipedia, CC BY-SA 4.0</li>
            <li>Species keys: GBIF. Bird names: eBird, Cornell Lab of Ornithology</li>
            <li>Place names: © OpenStreetMap contributors, via Photon</li>
          </ul>
        </section>

        <p className="text-detail text-text-dim text-center pb-2">
          Birdie v{appManifest.version}
        </p>
      </div>
    </div>
  );
}

import assert from 'node:assert/strict';
import test from 'node:test';
import { SoundEngine } from '../audio.ts';
import { DEFAULT_SETTINGS, loadSettings, sanitizeSettings, saveSettings } from '../settings.ts';
import { MissionPhase } from '../types.ts';

test('sanitizeSettings clamps out-of-range numbers and rejects malformed enums/types', () => {
  const sanitized = sanitizeSettings({
    masterVolume: 99,
    sfxVolume: -5,
    cameraSensitivity: NaN,
    controlSensitivity: 100,
    graphicsQuality: 'ultra-fake',
    touchControls: 'gamepad-only',
    musicEnabled: 'yes',
    muted: 1,
    hudVisible: null,
    showDiagnostics: 'true',
  });

  assert.equal(sanitized.masterVolume, 1);
  assert.equal(sanitized.sfxVolume, 0);
  assert.equal(sanitized.cameraSensitivity, DEFAULT_SETTINGS.cameraSensitivity);
  assert.equal(sanitized.controlSensitivity, 2.0);
  assert.equal(sanitized.graphicsQuality, DEFAULT_SETTINGS.graphicsQuality);
  assert.equal(sanitized.touchControls, DEFAULT_SETTINGS.touchControls);
  assert.equal(sanitized.musicEnabled, DEFAULT_SETTINGS.musicEnabled);
  assert.equal(sanitized.muted, DEFAULT_SETTINGS.muted);
  assert.equal(sanitized.hudVisible, DEFAULT_SETTINGS.hudVisible);
  assert.equal(sanitized.showDiagnostics, DEFAULT_SETTINGS.showDiagnostics);
});

test('loadSettings and saveSettings survive missing or throwing localStorage without crashing', () => {
  const origWindow = globalThis.window;
  try {
    // Node environment with no window
    assert.deepEqual(loadSettings(), DEFAULT_SETTINGS);
    assert.doesNotThrow(() => saveSettings(DEFAULT_SETTINGS));

    // Mocked window with corrupted JSON and throwing storage
    (globalThis as unknown as { window: unknown }).window = {
      localStorage: {
        getItem: () => '{bad-json',
        setItem: () => {
          throw new Error('QuotaExceeded');
        },
      },
    };
    assert.deepEqual(loadSettings(), DEFAULT_SETTINGS);
    assert.doesNotThrow(() => saveSettings({ ...DEFAULT_SETTINGS, muted: true }));

    // Mocked window with valid persisted payload
    const store = new Map<string, string>();
    (globalThis as unknown as { window: unknown }).window = {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
      },
    };
    saveSettings({ ...DEFAULT_SETTINGS, graphicsQuality: 'balanced', showDiagnostics: true, masterVolume: 5 });
    const loaded = loadSettings();
    assert.equal(loaded.graphicsQuality, 'balanced');
    assert.equal(loaded.showDiagnostics, true);
    assert.equal(loaded.masterVolume, 1);
  } finally {
    (globalThis as unknown as { window: unknown }).window = origWindow;
  }
});

test('SoundEngine fails safely when Web Audio is unavailable and disposes cleanly', () => {
  const sound = new SoundEngine(DEFAULT_SETTINGS);
  assert.doesNotThrow(() => {
    sound.unlock();
    sound.playUiClick();
    sound.playCountdownBeep(true);
    sound.playIgnitionBurst();
    sound.playStageSeparation();
    sound.playParachuteDeploy();
    sound.playLandingConfirm(true);
    sound.updateContinuous(MissionPhase.ASCENT, 1, 12000, 500, 0, false);
    sound.updateSettings({ ...DEFAULT_SETTINGS, muted: true });
    sound.dispose();
    sound.dispose();
  });
  assert.equal(sound.isAvailable(), false);
});

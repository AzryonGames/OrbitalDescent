import { GameSettings, GraphicsQuality, TouchControlsMode } from './types';

const STORAGE_KEY = 'orbital_descent_settings_v1';

export const DEFAULT_SETTINGS: GameSettings = {
  masterVolume: 0.75,
  sfxVolume: 0.85,
  musicEnabled: true,
  muted: false,
  graphicsQuality: 'high',
  cameraSensitivity: 1.0,
  controlSensitivity: 1.0,
  hudVisible: true,
  touchControls: 'auto',
  showDiagnostics: false,
};

function clampFinite(value: unknown, fallback: number, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function normalizeQuality(value: unknown, fallback: GraphicsQuality): GraphicsQuality {
  return value === 'high' || value === 'balanced' || value === 'performance' ? value : fallback;
}

function normalizeTouchMode(value: unknown, fallback: TouchControlsMode): TouchControlsMode {
  return value === 'auto' || value === 'on' || value === 'off' ? value : fallback;
}

export function sanitizeSettings(raw: unknown): GameSettings {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Partial<GameSettings>;
  return {
    masterVolume: clampFinite(input.masterVolume, DEFAULT_SETTINGS.masterVolume, 0, 1),
    sfxVolume: clampFinite(input.sfxVolume, DEFAULT_SETTINGS.sfxVolume, 0, 1),
    musicEnabled:
      typeof input.musicEnabled === 'boolean' ? input.musicEnabled : DEFAULT_SETTINGS.musicEnabled,
    muted: typeof input.muted === 'boolean' ? input.muted : DEFAULT_SETTINGS.muted,
    graphicsQuality: normalizeQuality(input.graphicsQuality, DEFAULT_SETTINGS.graphicsQuality),
    cameraSensitivity: clampFinite(input.cameraSensitivity, DEFAULT_SETTINGS.cameraSensitivity, 0.4, 2.0),
    controlSensitivity: clampFinite(input.controlSensitivity, DEFAULT_SETTINGS.controlSensitivity, 0.5, 2.0),
    hudVisible: typeof input.hudVisible === 'boolean' ? input.hudVisible : DEFAULT_SETTINGS.hudVisible,
    touchControls: normalizeTouchMode(input.touchControls, DEFAULT_SETTINGS.touchControls),
    showDiagnostics:
      typeof input.showDiagnostics === 'boolean' ? input.showDiagnostics : DEFAULT_SETTINGS.showDiagnostics,
  };
}

export function loadSettings(): GameSettings {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { ...DEFAULT_SETTINGS };
    }
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed: unknown = JSON.parse(raw);
    return sanitizeSettings(parsed);
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitizeSettings(settings)));
  } catch {
    // Ignore storage errors in restricted iframes
  }
}

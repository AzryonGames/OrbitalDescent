import React from 'react';
import { X, Maximize2, Minimize2 } from 'lucide-react';
import { GameSettings, GraphicsQuality, TouchControlsMode } from '../game/types';

interface SettingsModalProps {
  settings: GameSettings;
  onUpdate: (next: GameSettings) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ settings, onUpdate, onClose }) => {
  const isFullscreen = Boolean(document.fullscreenElement);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      void document.exitFullscreen?.().catch(() => {});
    }
  };

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-[#030405]/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="System Settings"
    >
      <div className="va-modal-scroll max-h-[90vh] w-full max-w-lg overflow-y-auto rounded border border-[#252E36] bg-[#0B0F14] p-6 shadow-2xl">
        <div className="mb-5 flex items-center justify-between border-b border-[#252E36] pb-3">
          <h2 className="font-display text-lg font-semibold tracking-[0.16em] text-[#E9E7E1] uppercase">
            System Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Settings"
            className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded border border-[#252E36] p-1.5 text-[#66717C] hover:border-[#E9E7E1]/40 hover:text-[#E9E7E1]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 text-xs">
          {/* Master Volume */}
          <div>
            <div className="mb-1.5 flex justify-between font-mono-tech text-[#E9E7E1]">
              <label htmlFor="va-master-vol">MASTER VOLUME</label>
              <span className="text-[#C58F5C]">{Math.round(settings.masterVolume * 100)}%</span>
            </div>
            <input
              id="va-master-vol"
              type="range"
              min={0}
              max={100}
              value={Math.round(settings.masterVolume * 100)}
              onChange={(e) => onUpdate({ ...settings, masterVolume: Number(e.target.value) / 100 })}
              className="va-slider w-full"
            />
          </div>

          {/* SFX Volume */}
          <div>
            <div className="mb-1.5 flex justify-between font-mono-tech text-[#E9E7E1]">
              <label htmlFor="va-sfx-vol">SOUND EFFECTS VOLUME</label>
              <span className="text-[#C58F5C]">{Math.round(settings.sfxVolume * 100)}%</span>
            </div>
            <input
              id="va-sfx-vol"
              type="range"
              min={0}
              max={100}
              value={Math.round(settings.sfxVolume * 100)}
              onChange={(e) => onUpdate({ ...settings, sfxVolume: Number(e.target.value) / 100 })}
              className="va-slider w-full"
            />
          </div>

          {/* Camera Sensitivity */}
          <div>
            <div className="mb-1.5 flex justify-between font-mono-tech text-[#E9E7E1]">
              <label htmlFor="va-cam-sens">CAMERA SENSITIVITY</label>
              <span className="text-[#C58F5C]">{settings.cameraSensitivity.toFixed(1)}x</span>
            </div>
            <input
              id="va-cam-sens"
              type="range"
              min={4}
              max={20}
              value={Math.round(settings.cameraSensitivity * 10)}
              onChange={(e) => onUpdate({ ...settings, cameraSensitivity: Number(e.target.value) / 10 })}
              className="va-slider w-full"
            />
          </div>

          {/* Control Sensitivity */}
          <div>
            <div className="mb-1.5 flex justify-between font-mono-tech text-[#E9E7E1]">
              <label htmlFor="va-ctrl-sens">FLIGHT CONTROL SENSITIVITY</label>
              <span className="text-[#C58F5C]">{settings.controlSensitivity.toFixed(1)}x</span>
            </div>
            <input
              id="va-ctrl-sens"
              type="range"
              min={5}
              max={20}
              value={Math.round(settings.controlSensitivity * 10)}
              onChange={(e) => onUpdate({ ...settings, controlSensitivity: Number(e.target.value) / 10 })}
              className="va-slider w-full"
            />
          </div>

          {/* Graphics Quality */}
          <div>
            <div className="mb-2 font-mono-tech text-[#E9E7E1]">GRAPHICS QUALITY</div>
            <div className="grid grid-cols-3 gap-2">
              {(['high', 'balanced', 'performance'] as GraphicsQuality[]).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => onUpdate({ ...settings, graphicsQuality: q })}
                  className={`min-h-[40px] rounded border py-2 font-mono-tech uppercase transition-colors ${
                    settings.graphicsQuality === q
                      ? 'border-[#C58F5C] bg-[#C58F5C]/15 text-[#E9E7E1]'
                      : 'border-[#252E36] bg-[#11161C] text-[#66717C] hover:text-[#E9E7E1]'
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>

          {/* Touch Controls */}
          <div>
            <div className="mb-2 font-mono-tech text-[#E9E7E1]">ON-SCREEN TOUCH CONTROLS</div>
            <div className="grid grid-cols-3 gap-2">
              {(['auto', 'on', 'off'] as TouchControlsMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onUpdate({ ...settings, touchControls: mode })}
                  className={`min-h-[40px] rounded border py-2 font-mono-tech uppercase transition-colors ${
                    settings.touchControls === mode
                      ? 'border-[#C58F5C] bg-[#C58F5C]/15 text-[#E9E7E1]'
                      : 'border-[#252E36] bg-[#11161C] text-[#66717C] hover:text-[#E9E7E1]'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>

          {/* Toggles */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => onUpdate({ ...settings, musicEnabled: !settings.musicEnabled })}
              className="flex min-h-[42px] items-center justify-between rounded border border-[#252E36] bg-[#11161C] px-3.5 py-2.5 font-mono-tech text-[#E9E7E1]"
            >
              <span>SPACE AMBIENCE</span>
              <span className={settings.musicEnabled ? 'text-[#829187]' : 'text-[#66717C]'}>
                {settings.musicEnabled ? 'ON' : 'OFF'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onUpdate({ ...settings, hudVisible: !settings.hudVisible })}
              className="flex min-h-[42px] items-center justify-between rounded border border-[#252E36] bg-[#11161C] px-3.5 py-2.5 font-mono-tech text-[#E9E7E1]"
            >
              <span>TELEMETRY HUD</span>
              <span className={settings.hudVisible ? 'text-[#829187]' : 'text-[#66717C]'}>
                {settings.hudVisible ? 'VISIBLE' : 'HIDDEN'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onUpdate({ ...settings, muted: !settings.muted })}
              className="flex min-h-[42px] items-center justify-between rounded border border-[#252E36] bg-[#11161C] px-3.5 py-2.5 font-mono-tech text-[#E9E7E1]"
            >
              <span>MASTER AUDIO</span>
              <span className={settings.muted ? 'text-[#C58F5C]' : 'text-[#829187]'}>
                {settings.muted ? 'MUTED' : 'ACTIVE'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onUpdate({ ...settings, showDiagnostics: !settings.showDiagnostics })}
              className="flex min-h-[42px] items-center justify-between rounded border border-[#252E36] bg-[#11161C] px-3.5 py-2.5 font-mono-tech text-[#E9E7E1]"
            >
              <span>FPS OVERLAY (F)</span>
              <span className={settings.showDiagnostics ? 'text-[#829187]' : 'text-[#66717C]'}>
                {settings.showDiagnostics ? 'ON' : 'OFF'}
              </span>
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              className="flex min-h-[42px] items-center justify-between rounded border border-[#252E36] bg-[#11161C] px-3.5 py-2.5 font-mono-tech text-[#E9E7E1] sm:col-span-2"
            >
              <span>FULLSCREEN</span>
              {isFullscreen ? (
                <Minimize2 className="h-3.5 w-3.5 text-[#C58F5C]" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5 text-[#66717C]" />
              )}
            </button>
          </div>
        </div>

        <div className="mt-6 flex justify-end border-t border-[#252E36] pt-4">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] rounded border border-[#C58F5C]/80 bg-[#C58F5C]/15 px-5 py-2 text-xs font-display font-semibold tracking-widest text-[#E9E7E1] hover:bg-[#C58F5C] hover:text-[#030405]"
          >
            DONE
          </button>
        </div>
      </div>
    </div>
  );
};

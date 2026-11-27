import React, { useEffect, useState } from 'react';
import { Play, FileText, Gamepad2, Sliders, Info, X, Volume2, VolumeX } from 'lucide-react';
import { GameSettings } from '../game/types';

interface MainMenuProps {
  onStartMission: () => void;
  onOpenSettings: () => void;
  onToggleMute: () => void;
  onPlayClick: () => void;
  onModalOpenChange: (open: boolean) => void;
  settings: GameSettings;
  ready: boolean;
  initStageText: string;
}

type InfoModal = 'briefing' | 'controls' | 'about' | null;

export const MainMenu: React.FC<MainMenuProps> = ({
  onStartMission,
  onOpenSettings,
  onToggleMute,
  onPlayClick,
  onModalOpenChange,
  settings,
  ready,
  initStageText,
}) => {
  const [activeModal, setActiveModal] = useState<InfoModal>(null);

  const setModal = (m: InfoModal) => {
    onPlayClick();
    setActiveModal(m);
    onModalOpenChange(m !== null);
  };

  useEffect(() => {
    if (!activeModal) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        setActiveModal(null);
        onModalOpenChange(false);
      }
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [activeModal, onModalOpenChange]);

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-10 md:p-14">
      {/* Top utility bar */}
      <div className="flex items-center justify-between gap-3">
        <div className="pointer-events-auto flex items-center gap-3 text-xs tracking-[0.22em] text-[#66717C] uppercase font-mono-tech">
          <span>PAD-01 · ORBITAL LAUNCH COMPLEX</span>
        </div>
        <button
          type="button"
          onClick={onToggleMute}
          className="pointer-events-auto flex min-h-[40px] items-center gap-2 rounded border border-[#252E36] bg-[#11161C]/92 px-3 py-1.5 text-xs tracking-wider text-[#E9E7E1] transition-colors hover:border-[#C58F5C]/60"
          title="Toggle Audio (M)"
        >
          {settings.muted ? (
            <VolumeX className="h-3.5 w-3.5 text-[#C58F5C]" />
          ) : (
            <Volume2 className="h-3.5 w-3.5 text-[#829187]" />
          )}
          <span className="font-mono-tech">{settings.muted ? 'MUTED' : 'AUDIO ON'}</span>
        </button>
      </div>

      {/* Left-third hero lockup & menu */}
      <div className="my-auto max-w-md">
        <div className="mb-5 flex items-center gap-3.5">
          <svg
            width="44"
            height="44"
            viewBox="0 0 44 44"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-label="Orbital Descent Emblem"
            className="shrink-0"
          >
            <rect x="1" y="1" width="42" height="42" rx="4" stroke="#252E36" strokeWidth="1.5" fill="#070A0E" />
            <ellipse cx="22" cy="24" rx="14" ry="6" transform="rotate(-24 22 24)" stroke="#66717C" strokeWidth="1.2" />
            <path d="M22 7L29 29L22 25L15 29L22 7Z" stroke="#E9E7E1" strokeWidth="1.7" strokeLinejoin="round" />
            <path d="M22 14L25 23L22 21.3L19 23L22 14Z" fill="#C58F5C" />
            <circle cx="22" cy="35" r="2" fill="#829187" />
          </svg>
          <div>
            <div className="text-[10px] font-mono-tech tracking-[0.28em] text-[#C58F5C] uppercase">
              ROCKET LAUNCH & LANDING SIMULATOR
            </div>
            <h1 className="font-display text-4xl font-bold tracking-[0.13em] text-[#E9E7E1] sm:text-5xl">
              ORBITAL DESCENT
            </h1>
          </div>
        </div>

        <p className="mb-7 text-xs font-mono-tech tracking-[0.18em] text-[#E9E7E1]/80 uppercase">
          ONE LAUNCH · TWO RECOVERIES · ONE MISSION
        </p>

        <nav className="pointer-events-auto flex max-w-xs flex-col gap-2.5">
          <button
            type="button"
            disabled={!ready}
            onClick={onStartMission}
            className={`group flex min-h-[46px] items-center justify-between rounded border px-5 py-3 text-left text-sm font-display font-semibold tracking-[0.16em] transition-all ${
              ready
                ? 'border-[#C58F5C]/80 bg-[#11161C]/95 text-[#E9E7E1] hover:bg-[#C58F5C] hover:text-[#030405]'
                : 'cursor-wait border-[#252E36] bg-[#11161C]/75 text-[#66717C]'
            }`}
          >
            <span className="flex items-center gap-3">
              <Play className={`h-4 w-4 ${ready ? 'text-[#C58F5C] group-hover:text-[#030405]' : 'text-[#66717C]'}`} />
              {ready ? 'START MISSION' : 'PREPARING PAD...'}
            </span>
            <span className="font-mono-tech text-[10px] tracking-widest opacity-70">
              {ready ? '[SPACE]' : 'INIT'}
            </span>
          </button>

          {!ready && (
            <div className="px-1 font-mono-tech text-[11px] text-[#C58F5C]/90">
              {initStageText}
            </div>
          )}

          <button
            type="button"
            onClick={() => setModal('briefing')}
            className="flex min-h-[42px] items-center gap-3 rounded border border-[#252E36] bg-[#11161C]/88 px-5 py-2.5 text-left text-xs font-display font-medium tracking-[0.16em] text-[#E9E7E1]/90 transition-colors hover:border-[#66717C] hover:bg-[#192028]"
          >
            <FileText className="h-3.5 w-3.5 text-[#66717C]" />
            MISSION BRIEFING
          </button>

          <button
            type="button"
            onClick={() => setModal('controls')}
            className="flex min-h-[42px] items-center gap-3 rounded border border-[#252E36] bg-[#11161C]/88 px-5 py-2.5 text-left text-xs font-display font-medium tracking-[0.16em] text-[#E9E7E1]/90 transition-colors hover:border-[#66717C] hover:bg-[#192028]"
          >
            <Gamepad2 className="h-3.5 w-3.5 text-[#66717C]" />
            FLIGHT CONTROLS
          </button>

          <button
            type="button"
            onClick={() => {
              onPlayClick();
              onOpenSettings();
            }}
            className="flex min-h-[42px] items-center gap-3 rounded border border-[#252E36] bg-[#11161C]/88 px-5 py-2.5 text-left text-xs font-display font-medium tracking-[0.16em] text-[#E9E7E1]/90 transition-colors hover:border-[#66717C] hover:bg-[#192028]"
          >
            <Sliders className="h-3.5 w-3.5 text-[#66717C]" />
            SETTINGS
          </button>

          <button
            type="button"
            onClick={() => setModal('about')}
            className="flex min-h-[42px] items-center gap-3 rounded border border-[#252E36] bg-[#11161C]/88 px-5 py-2.5 text-left text-xs font-display font-medium tracking-[0.16em] text-[#E9E7E1]/90 transition-colors hover:border-[#66717C] hover:bg-[#192028]"
          >
            <Info className="h-3.5 w-3.5 text-[#66717C]" />
            ABOUT
          </button>
        </nav>
      </div>

      {/* Bottom flat control hint line */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#252E36]/70 pt-3 text-[11px] font-mono-tech tracking-[0.14em] text-[#66717C]">
        <span>W/S THROTTLE · A/D STEER · SPACE ACTION · C CAMERA · R RESTART · M MUTE</span>
        <span>DRAG VIEWPORT TO INSPECT PAD</span>
      </div>

      {/* Sub-Modals */}
      {activeModal && (
        <div
          className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-[#030405]/75 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="va-modal-scroll max-h-[88vh] w-full max-w-xl overflow-y-auto rounded border border-[#252E36] bg-[#0B0F14] p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-[#252E36] pb-3">
              <h2 className="font-display text-lg font-semibold tracking-[0.15em] text-[#E9E7E1] uppercase">
                {activeModal === 'briefing' && 'Mission Briefing'}
                {activeModal === 'controls' && 'Flight Controls'}
                {activeModal === 'about' && 'About Orbital Descent'}
              </h2>
              <button
                type="button"
                onClick={() => setModal(null)}
                aria-label="Close modal"
                className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded border border-[#252E36] p-1.5 text-[#66717C] hover:border-[#E9E7E1]/40 hover:text-[#E9E7E1]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {activeModal === 'briefing' && (
              <div className="space-y-3.5 text-sm leading-relaxed text-[#E9E7E1]/85">
                <p>
                  Pilot the <span className="font-medium text-[#C58F5C]">OD-01 Reusable Launch System</span> through a
                  complete 11-stage orbital flight and dual-recovery mission.
                </p>
                <div className="grid gap-2.5 rounded border border-[#252E36] bg-[#11161C] p-3.5 text-xs">
                  <div>
                    <span className="font-mono-tech text-[#C58F5C]">01 · ASCENT & SEPARATION:</span> Initiate terminal
                    countdown, follow the gravity turn, and trigger clean stage separation between 32 km and 46.5 km.
                  </div>
                  <div>
                    <span className="font-mono-tech text-[#C58F5C]">02 · BOOSTER LANDING:</span> Guide the returning
                    first-stage booster inside Landing Zone <span className="font-mono-tech">LZ-01 (+260m)</span> within
                    the 48m boundary, keeping vertical speed under 18 m/s and tilt under 16°.
                  </div>
                  <div>
                    <span className="font-mono-tech text-[#C58F5C]">03 · SPACE FLIGHT & RETURN:</span> Climb past 152 km
                    to separate the crew capsule, endure peak re-entry heating, deploy the 3-canopy main parachute, and
                    touch down safely inside <span className="font-mono-tech">RZ-01 (-240m)</span> within 58m under 15 m/s.
                  </div>
                </div>
              </div>
            )}

            {activeModal === 'controls' && (
              <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                {[
                  ['SPACE', 'Launch / Stage Sep / Chute / Action'],
                  ['W / S or ↑ / ↓', 'Increase / Decrease Engine Throttle'],
                  ['A / D or ← / →', 'Steer Attitude & Horizontal Trajectory'],
                  ['C', 'Cycle 10 Cinematic Camera Views'],
                  ['MOUSE DRAG / WHEEL', 'Orbit & Zoom Active Camera'],
                  ['H / F', 'Toggle HUD / FPS Performance Overlay'],
                  ['M', 'Toggle Audio Mute'],
                  ['R / ESC', 'Restart Mission / Pause Menu'],
                ].map(([key, desc]) => (
                  <div
                    key={key}
                    className="flex flex-col justify-between rounded border border-[#252E36] bg-[#11161C] px-3 py-2.5"
                  >
                    <span className="font-mono-tech font-semibold text-[#C58F5C]">{key}</span>
                    <span className="mt-1 text-[#E9E7E1]/80">{desc}</span>
                  </div>
                ))}
              </div>
            )}

            {activeModal === 'about' && (
              <div className="space-y-3 text-sm leading-relaxed text-[#E9E7E1]/85">
                <p>
                  <strong className="font-display tracking-wider text-[#E9E7E1]">ORBITAL DESCENT</strong> is a 3D
                  rocket launch, orbital spaceflight, and precision landing simulator featuring real-time PBR spacecraft
                  engineering, deep-space starfields, Earth horizon shaders, and procedural Web Audio acoustics.
                </p>
                <p className="font-mono-tech text-xs text-[#66717C]">
                  ONE LAUNCH · TWO RECOVERIES · ONE MISSION
                </p>
              </div>
            )}

            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => setModal(null)}
                className="min-h-[40px] rounded border border-[#252E36] bg-[#11161C] px-4 py-2 text-xs font-display tracking-widest text-[#E9E7E1] hover:border-[#C58F5C]"
              >
                CLOSE
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

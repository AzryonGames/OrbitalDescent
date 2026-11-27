import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Pause,
  Play,
  RotateCcw,
  Sliders,
  Volume2,
  VolumeX,
  Home,
} from 'lucide-react';
import { CAMERA_MODES_ORDERED } from '../game/cameraManager';
import {
  clamp,
  finiteOr,
  formatAltitude,
  formatFixedSafe,
  formatMissionTimer,
} from '../game/flightRules';
import {
  CAMERA_MODE_LABELS,
  CameraMode,
  GameSettings,
  InputState,
  MISSION_STAGE_ORDER,
  MissionPhase,
  TelemetrySnapshot,
} from '../game/types';

interface GameHUDProps {
  telemetry: TelemetrySnapshot;
  settings: GameSettings;
  onAction: () => void;
  onCycleCamera: () => void;
  onSelectCamera: (mode: CameraMode) => void;
  onToggleHud: () => void;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onRestart: () => void;
  onMainMenu: () => void;
  onOpenSettings: () => void;
  onHeldInput: (partial: Partial<InputState>) => void;
  onSetThrottle: (pct: number) => void;
  onRetryBooster: () => void;
  onSkipBooster: () => void;
}

export const GameHUD: React.FC<GameHUDProps> = ({
  telemetry,
  settings,
  onAction,
  onCycleCamera,
  onSelectCamera,
  onToggleHud,
  onToggleMute,
  onTogglePause,
  onRestart,
  onMainMenu,
  onOpenSettings,
  onHeldInput,
  onSetThrottle,
  onRetryBooster,
  onSkipBooster,
}) => {
  const [camMenuOpen, setCamMenuOpen] = useState(false);
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const camDropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const checkTouch = () => {
      const hasTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth < 860;
      setIsTouchDevice(hasTouch);
    };
    checkTouch();
    window.addEventListener('resize', checkTouch);
    return () => window.removeEventListener('resize', checkTouch);
  }, []);

  useEffect(() => {
    if (!camMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (camDropdownRef.current && !camDropdownRef.current.contains(e.target as Node)) {
        setCamMenuOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [camMenuOpen]);

  const showTouchControls =
    settings.touchControls === 'on' || (settings.touchControls === 'auto' && isTouchDevice);

  const stageIndex = MISSION_STAGE_ORDER.findIndex((s) => s.phase === telemetry.phase);
  const activeStageIdx = stageIndex >= 0 ? stageIndex : 0;

  const isGuidancePhase =
    telemetry.phase === MissionPhase.BOOSTER_RECOVERY ||
    telemetry.phase === MissionPhase.REENTRY ||
    telemetry.phase === MissionPhase.PARACHUTE ||
    telemetry.phase === MissionPhase.LANDING;

  const showThrottleControls =
    telemetry.phase === MissionPhase.ASCENT ||
    telemetry.phase === MissionPhase.BOOSTER_RECOVERY ||
    telemetry.phase === MissionPhase.UPPER_STAGE_FLIGHT;

  const safeFuel = clamp(telemetry.fuelPct, 0, 100);
  const safeThrottle = Math.round(clamp(telemetry.throttlePct, 0, 100));
  const safeVelocity = Math.round(Math.max(0, finiteOr(telemetry.velocityMs, 0)));
  const safeVerticalVel = Math.round(finiteOr(telemetry.verticalSpeedMs, 0));
  const safeHorizontalVel = Math.round(Math.max(0, finiteOr(telemetry.horizontalSpeedMs, 0)));
  const safePitch = finiteOr(telemetry.pitchDeg, 0);
  const safeStability = Math.round(clamp(telemetry.stabilityPct, 0, 100));
  const safeDist = Math.round(Math.max(0, finiteOr(telemetry.distanceToTargetM, 0)));
  const safeAccuracy = Math.round(clamp(telemetry.landingAccuracyPct, 0, 100));
  const safeHeat = Math.round(clamp(telemetry.heatIntensity * 100, 0, 100));

  const alignDelta = finiteOr(telemetry.horizontalOffsetM, 0) - finiteOr(telemetry.targetOffsetM, 0);
  const alignNormalized = Math.max(-1, Math.min(1, alignDelta / 180));

  const landingBadgeColor =
    telemetry.landingStatus === 'IN ZONE' || telemetry.landingStatus === 'SAFE TOUCHDOWN'
      ? 'text-[#829187]'
      : telemetry.landingStatus === 'OUT OF ZONE' || telemetry.landingStatus === 'CRASH'
        ? 'text-[#C58F5C]'
        : 'text-[#E9E7E1]/85';

  const handleTouchSteerStart = (side: 'left' | 'right', e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without active pointerId
    }
    onHeldInput(side === 'left' ? { steerLeft: true } : { steerRight: true });
  };

  const handleTouchSteerEnd = (side: 'left' | 'right') => {
    onHeldInput(side === 'left' ? { steerLeft: false } : { steerRight: false });
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-5">
      {/* TOP PERIMETER BAR */}
      <div className="flex items-start justify-between gap-2.5">
        <div className="pointer-events-auto flex flex-col gap-1.5 rounded border border-[#252E36] bg-[#0B0F14]/92 px-3 py-2 sm:px-3.5 sm:py-2.5">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <span className="font-mono-tech text-[11px] font-semibold tracking-widest text-[#C58F5C]">
              STAGE {telemetry.stageCode}
            </span>
            <span className="h-3 w-px bg-[#252E36]" />
            <span className="font-display text-xs font-semibold tracking-[0.14em] text-[#E9E7E1] uppercase">
              {telemetry.stageLabel}
            </span>
            <span className="h-3 w-px bg-[#252E36]" />
            <span className="font-mono-tech text-xs text-[#E9E7E1]/85">
              T+ {formatMissionTimer(telemetry.missionTimeSec)}
            </span>
            {settings.showDiagnostics && (
              <>
                <span className="h-3 w-px bg-[#252E36]" />
                <span
                  className="font-mono-tech text-[11px] text-[#829187]"
                  title="Measured Render FPS & Frame Time"
                >
                  {telemetry.diagnostics.fps} FPS · {formatFixedSafe(telemetry.diagnostics.frameTimeMs, 1)} ms
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-1" title="Mission Progress">
            {MISSION_STAGE_ORDER.map((s, idx) => (
              <div
                key={s.code}
                className={`h-1 flex-1 rounded-xs transition-colors ${
                  idx < activeStageIdx
                    ? 'bg-[#829187]'
                    : idx === activeStageIdx
                      ? 'bg-[#C58F5C]'
                      : 'bg-[#252E36]'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Top-Right Utility Controls */}
        <div className="pointer-events-auto relative flex flex-wrap items-center justify-end gap-1.5">
          <div className="relative" ref={camDropdownRef}>
            <div className="flex items-center overflow-hidden rounded border border-[#252E36] bg-[#0B0F14]/92">
              <button
                type="button"
                onClick={onCycleCamera}
                className="flex min-h-[36px] items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-mono-tech text-[#E9E7E1] hover:bg-[#192028]"
                title="Cycle Camera (C)"
              >
                <Camera className="h-3.5 w-3.5 text-[#C58F5C]" />
                <span className="hidden sm:inline">{CAMERA_MODE_LABELS[telemetry.cameraMode]}</span>
                <span className="sm:hidden">CAM</span>
              </button>
              <button
                type="button"
                onClick={() => setCamMenuOpen((v) => !v)}
                aria-expanded={camMenuOpen}
                aria-label="Select Camera Perspective"
                className="min-h-[36px] border-l border-[#252E36] px-2 py-1.5 text-[#66717C] hover:bg-[#192028] hover:text-[#E9E7E1]"
                title="Select Camera Perspective"
              >
                <ChevronDown className="h-3.5 w-3.5" />
              </button>
            </div>

            {camMenuOpen && (
              <div className="absolute right-0 mt-1.5 w-52 rounded border border-[#252E36] bg-[#0B0F14]/98 py-1 shadow-xl">
                {CAMERA_MODES_ORDERED.map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => {
                      onSelectCamera(mode);
                      setCamMenuOpen(false);
                    }}
                    className={`flex w-full items-center justify-between px-3 py-1.5 text-left font-mono-tech text-[11px] transition-colors ${
                      telemetry.cameraMode === mode
                        ? 'bg-[#C58F5C]/15 text-[#C58F5C]'
                        : 'text-[#E9E7E1]/80 hover:bg-[#192028]'
                    }`}
                  >
                    <span>{CAMERA_MODE_LABELS[mode]}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onToggleHud}
            aria-label="Toggle Telemetry HUD"
            className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded border border-[#252E36] bg-[#0B0F14]/92 p-1.5 text-[#E9E7E1]/85 hover:border-[#66717C]"
            title="Toggle Telemetry HUD (H)"
          >
            {settings.hudVisible ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4 text-[#66717C]" />}
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label="Toggle Sound"
            className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded border border-[#252E36] bg-[#0B0F14]/92 p-1.5 text-[#E9E7E1]/85 hover:border-[#66717C]"
            title="Toggle Sound (M)"
          >
            {settings.muted ? (
              <VolumeX className="h-4 w-4 text-[#C58F5C]" />
            ) : (
              <Volume2 className="h-4 w-4 text-[#829187]" />
            )}
          </button>

          <button
            type="button"
            onClick={onRestart}
            aria-label="Restart Mission"
            className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded border border-[#252E36] bg-[#0B0F14]/92 p-1.5 text-[#E9E7E1]/85 hover:border-[#66717C]"
            title="Restart Mission (R)"
          >
            <RotateCcw className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onTogglePause}
            aria-label="Pause Mission"
            className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded border border-[#252E36] bg-[#0B0F14]/92 p-1.5 text-[#E9E7E1]/85 hover:border-[#C58F5C]"
            title="Pause Mission (ESC)"
          >
            <Pause className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* TOP-CENTER ALERT & GUIDANCE STRIP */}
      <div className="pointer-events-none mx-auto mt-2 flex max-w-xl flex-col items-center gap-1.5 text-center">
        {telemetry.alertBanner && (
          <div className="rounded border border-[#C58F5C]/70 bg-[#11161C]/95 px-4 py-1.5 font-mono-tech text-[11px] font-semibold tracking-[0.14em] text-[#C58F5C] uppercase">
            {telemetry.alertBanner}
          </div>
        )}
        {settings.hudVisible && !telemetry.alertBanner && (
          <div className="rounded border border-[#252E36]/80 bg-[#070A0E]/85 px-3.5 py-1 font-mono-tech text-[11px] text-[#E9E7E1]/85">
            {telemetry.guidanceHint}
          </div>
        )}
      </div>

      <div className="flex-1" />

      {/* PRE-LAUNCH CHECKLIST & T-10 COUNTDOWN */}
      {(telemetry.phase === MissionPhase.PRE_LAUNCH || telemetry.phase === MissionPhase.COUNTDOWN) && (
        <div className="mb-3 flex flex-col items-center justify-between gap-4 sm:flex-row sm:items-end">
          <div className="pointer-events-auto w-full max-w-xs rounded border border-[#252E36] bg-[#0B0F14]/92 p-4 text-xs">
            <div className="mb-2.5 border-b border-[#252E36] pb-1.5 font-display text-xs font-semibold tracking-[0.16em] text-[#C58F5C] uppercase">
              Pre-Launch Readiness
            </div>
            <div className="space-y-1.5 font-mono-tech text-[11px]">
              <div className="flex justify-between">
                <span className="text-[#66717C]">VEHICLE</span>
                <span className="text-[#E9E7E1]">OD-01 REUSABLE</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#66717C]">ROCKET CONDITION</span>
                <span className="text-[#829187]">NOMINAL · 100%</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#66717C]">PROPELLANT LOAD</span>
                <span className="text-[#E9E7E1]">100% LOX / CH4</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#66717C]">WEATHER</span>
                <span className="text-[#E9E7E1]">CLEAR · WIND 4 KT</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#66717C]">LAUNCH STATUS</span>
                <span className="text-[#C58F5C]">
                  {telemetry.phase === MissionPhase.COUNTDOWN
                    ? `T-${Math.max(0, Math.ceil(finiteOr(telemetry.countdownSec, 0))).toString().padStart(2, '0')}`
                    : 'GO FOR LAUNCH'}
                </span>
              </div>
            </div>
          </div>

          {telemetry.phase === MissionPhase.COUNTDOWN && (
            <div className="rounded border border-[#C58F5C]/60 bg-[#070A0E]/92 px-8 py-3 text-center">
              <div className="font-mono-tech text-[10px] tracking-[0.25em] text-[#66717C] uppercase">
                LAUNCH SEQUENCE
              </div>
              <div className="font-mono-tech text-4xl font-semibold tracking-wider text-[#E9E7E1]">
                T-{formatFixedSafe(Math.max(0, finiteOr(telemetry.countdownSec, 0)), 1)}
              </div>
            </div>
          )}
        </div>
      )}

      {/* BOOSTER RECOVERY FAILED PROMPT */}
      {telemetry.boosterFailedCanRetry && (
        <div className="pointer-events-auto mx-auto mb-4 w-full max-w-md rounded border border-[#C58F5C]/80 bg-[#0B0F14]/95 p-5 text-center shadow-2xl">
          <div className="font-display text-base font-semibold tracking-[0.15em] text-[#C58F5C] uppercase">
            Booster Touchdown Failed
          </div>
          <p className="mt-1.5 font-mono-tech text-xs text-[#E9E7E1]/80">
            Vertical Speed: {formatFixedSafe(telemetry.metrics.boosterTouchdownSpeedMs, 1)} m/s · Pad Offset:{' '}
            {formatFixedSafe(telemetry.metrics.boosterDistanceM, 1)} m
          </p>
          <p className="mt-1 text-xs text-[#E9E7E1]/70">
            Land inside LZ-01 (48m radius) with vertical speed &le; 18 m/s and tilt &le; 16°.
          </p>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={onRetryBooster}
              className="min-h-[44px] rounded border border-[#C58F5C] bg-[#C58F5C] px-4 py-2 font-display text-xs font-semibold tracking-widest text-[#030405] hover:bg-[#d8a06b]"
            >
              RETRY BOOSTER LANDING
            </button>
            <button
              type="button"
              onClick={onSkipBooster}
              className="min-h-[44px] rounded border border-[#252E36] bg-[#11161C] px-4 py-2 font-display text-xs font-medium tracking-widest text-[#E9E7E1] hover:border-[#66717C]"
            >
              CONTINUE TO ORBITAL STAGE
            </button>
          </div>
        </div>
      )}

      {/* CONTEXT-SENSITIVE ACTION BUTTON */}
      {telemetry.actionPrompt && !telemetry.boosterFailedCanRetry && (
        <div className="mb-3 flex justify-center">
          <button
            type="button"
            onClick={onAction}
            className="pointer-events-auto flex min-h-[46px] items-center gap-3 rounded border border-[#C58F5C] bg-[#11161C]/95 px-6 py-3 font-display text-xs font-semibold tracking-[0.18em] text-[#E9E7E1] transition-colors hover:bg-[#C58F5C] hover:text-[#030405]"
          >
            <span>{telemetry.actionPrompt.label}</span>
            <span className="rounded border border-current/40 px-1.5 py-0.5 font-mono-tech text-[10px]">
              {telemetry.actionPrompt.keyHint}
            </span>
          </button>
        </div>
      )}

      {/* BOTTOM TELEMETRY BAR & MOBILE CONTROLS */}
      {settings.hudVisible && (
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-end lg:justify-between">
          {/* Primary Flight Telemetry Cluster */}
          <div className="pointer-events-auto grid grid-cols-3 gap-x-3 gap-y-2 rounded border border-[#252E36] bg-[#0B0F14]/92 px-3.5 py-2.5 sm:grid-cols-7 sm:gap-x-4 sm:px-4">
            <div>
              <div className="font-mono-tech text-[9px] tracking-widest text-[#66717C]">ALTITUDE</div>
              <div className="font-mono-tech text-sm font-semibold text-[#E9E7E1]">
                {formatAltitude(telemetry.altitudeM)}
              </div>
            </div>

            <div>
              <div className="font-mono-tech text-[9px] tracking-widest text-[#66717C]">SPEED</div>
              <div className="font-mono-tech text-sm font-semibold text-[#E9E7E1]">
                {safeVelocity} m/s
              </div>
            </div>

            <div>
              <div className="font-mono-tech text-[9px] tracking-widest text-[#66717C]">VERT VEL</div>
              <div
                className={`font-mono-tech text-sm font-semibold ${
                  (telemetry.phase === MissionPhase.BOOSTER_RECOVERY || telemetry.phase === MissionPhase.LANDING) &&
                  safeVerticalVel < -18
                    ? 'text-[#C58F5C]'
                    : 'text-[#E9E7E1]'
                }`}
              >
                {safeVerticalVel >= 0 ? '+' : ''}
                {safeVerticalVel} m/s
              </div>
            </div>

            <div>
              <div className="font-mono-tech text-[9px] tracking-widest text-[#66717C]">FUEL</div>
              <div className="mt-1 flex items-center gap-1.5">
                <div className="h-1.5 w-10 overflow-hidden rounded-xs bg-[#252E36] sm:w-12">
                  <div className="h-full bg-[#829187]" style={{ width: `${safeFuel}%` }} />
                </div>
                <span className="font-mono-tech text-xs text-[#E9E7E1]">{Math.round(safeFuel)}%</span>
              </div>
            </div>

            <div>
              <div className="font-mono-tech text-[9px] tracking-widest text-[#66717C]">THRUST</div>
              <div className="mt-1 flex items-center gap-1.5">
                <div className="h-1.5 w-10 overflow-hidden rounded-xs bg-[#252E36] sm:w-12">
                  <div className="h-full bg-[#C58F5C]" style={{ width: `${safeThrottle}%` }} />
                </div>
                <span className="font-mono-tech text-xs text-[#E9E7E1]">{safeThrottle}%</span>
              </div>
            </div>

            <div>
              <div className="font-mono-tech text-[9px] tracking-widest text-[#66717C]">STABILITY</div>
              <div
                className={`font-mono-tech text-xs font-semibold ${
                  safeStability >= 75 ? 'text-[#829187]' : 'text-[#C58F5C]'
                }`}
              >
                {safeStability}%
              </div>
            </div>

            <div>
              <div className="font-mono-tech text-[9px] tracking-widest text-[#66717C]">ENGINE</div>
              <div className="font-mono-tech text-xs font-semibold text-[#C58F5C]">{telemetry.engineStatus}</div>
            </div>
          </div>

          {/* Attitude & Landing Status Rail */}
          <div className="pointer-events-auto flex items-center gap-4 rounded border border-[#252E36] bg-[#0B0F14]/92 px-4 py-2.5">
            <div className="flex items-center gap-2.5">
              <svg width="34" height="34" viewBox="0 0 36 36" className="shrink-0">
                <circle cx="18" cy="18" r="16" stroke="#252E36" strokeWidth="1.2" fill="#070A0E" />
                <line x1="5" y1="18" x2="31" y2="18" stroke="#252E36" strokeWidth="1" />
                <g transform={`rotate(${safePitch} 18 18)`}>
                  <line x1="18" y1="6" x2="18" y2="28" stroke="#C58F5C" strokeWidth="2" />
                  <polygon points="18,4 15,10 21,10" fill="#E9E7E1" />
                </g>
              </svg>
              <div>
                <div className="font-mono-tech text-[9px] tracking-widest text-[#66717C]">PITCH</div>
                <div className="font-mono-tech text-xs font-semibold text-[#E9E7E1]">
                  {Math.round(safePitch)}°
                </div>
              </div>
            </div>

            <span className="h-7 w-px bg-[#252E36]" />

            <div className="min-w-[150px] flex-1">
              <div className="flex justify-between font-mono-tech text-[9px] tracking-widest text-[#66717C]">
                <span>
                  {isGuidancePhase
                    ? telemetry.phase === MissionPhase.BOOSTER_RECOVERY
                      ? 'TARGET LZ-01'
                      : 'TARGET RZ-01'
                    : 'LANDING STATUS'}
                </span>
                <span className={landingBadgeColor}>{telemetry.landingStatus}</span>
              </div>

              {isGuidancePhase ? (
                <>
                  <div className="relative mt-1.5 h-2 w-full rounded-xs bg-[#252E36]">
                    <div className="absolute top-0 left-1/2 h-full w-0.5 -translate-x-1/2 bg-[#829187]" />
                    <div
                      className="absolute top-0 h-full w-2.5 -translate-x-1/2 rounded-xs bg-[#C58F5C]"
                      style={{ left: `${50 + alignNormalized * 46}%` }}
                    />
                  </div>
                  <div className="mt-1 flex justify-between font-mono-tech text-[9px] text-[#66717C]">
                    <span>DIST {safeDist} m</span>
                    {telemetry.phase === MissionPhase.PARACHUTE || telemetry.phase === MissionPhase.LANDING ? (
                      <span className="text-[#829187]">CHUTE: {telemetry.parachuteState}</span>
                    ) : telemetry.phase === MissionPhase.BOOSTER_RECOVERY ? (
                      <span className="text-[#829187]">
                        LEGS: {telemetry.legsDeployed ? 'DEPLOYED' : 'STOWED'}
                      </span>
                    ) : (
                      <span className="text-[#C58F5C]">HEAT: {safeHeat}%</span>
                    )}
                  </div>
                </>
              ) : (
                <div className="mt-1.5 font-mono-tech text-[10px] text-[#66717C]">
                  H-SPD {safeHorizontalVel} m/s · ACC {safeAccuracy}%
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TOUCH / MOBILE CONTROLS OVERLAY */}
      {showTouchControls &&
        telemetry.phase !== MissionPhase.PRE_LAUNCH &&
        telemetry.phase !== MissionPhase.COUNTDOWN &&
        telemetry.phase !== MissionPhase.MISSION_COMPLETE &&
        telemetry.phase !== MissionPhase.MISSION_FAILED && (
          <div className="pointer-events-none mt-2 flex items-end justify-between gap-3">
            <div className="pointer-events-auto flex items-center gap-2.5">
              <button
                type="button"
                onPointerDown={(e) => handleTouchSteerStart('left', e)}
                onPointerUp={() => handleTouchSteerEnd('left')}
                onPointerLeave={() => handleTouchSteerEnd('left')}
                onPointerCancel={() => handleTouchSteerEnd('left')}
                onLostPointerCapture={() => handleTouchSteerEnd('left')}
                className="va-touch-control flex h-12 w-12 min-h-[44px] min-w-[44px] items-center justify-center rounded border border-[#252E36] bg-[#11161C]/94 text-[#E9E7E1] active:border-[#C58F5C] active:bg-[#C58F5C]/25"
                aria-label="Steer Left"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                onPointerDown={(e) => handleTouchSteerStart('right', e)}
                onPointerUp={() => handleTouchSteerEnd('right')}
                onPointerLeave={() => handleTouchSteerEnd('right')}
                onPointerCancel={() => handleTouchSteerEnd('right')}
                onLostPointerCapture={() => handleTouchSteerEnd('right')}
                className="va-touch-control flex h-12 w-12 min-h-[44px] min-w-[44px] items-center justify-center rounded border border-[#252E36] bg-[#11161C]/94 text-[#E9E7E1] active:border-[#C58F5C] active:bg-[#C58F5C]/25"
                aria-label="Steer Right"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>

            {showThrottleControls && (
              <div className="va-touch-control pointer-events-auto flex min-h-[48px] items-center gap-2.5 rounded border border-[#252E36] bg-[#11161C]/94 px-3.5 py-2">
                <span className="font-mono-tech text-[10px] text-[#66717C]">THR</span>
                <input
                  type="range"
                  aria-label="Engine Throttle"
                  min={0}
                  max={100}
                  value={safeThrottle}
                  onChange={(e) => onSetThrottle(Number(e.target.value))}
                  className="va-slider w-24 sm:w-32"
                />
                <span className="w-9 text-right font-mono-tech text-[11px] text-[#C58F5C]">{safeThrottle}%</span>
              </div>
            )}
          </div>
        )}

      {/* PAUSE OVERLAY */}
      {telemetry.paused && (
        <div
          className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-[#030405]/80 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-xs rounded border border-[#252E36] bg-[#0B0F14] p-6 shadow-2xl">
            <div className="mb-5 border-b border-[#252E36] pb-3 text-center">
              <div className="font-mono-tech text-[10px] tracking-[0.25em] text-[#C58F5C]">ORBITAL DESCENT</div>
              <h2 className="mt-1 font-display text-xl font-bold tracking-[0.18em] text-[#E9E7E1]">PAUSED</h2>
            </div>

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onTogglePause}
                className="flex min-h-[44px] items-center justify-center gap-2 rounded border border-[#C58F5C] bg-[#C58F5C] py-2.5 font-display text-xs font-semibold tracking-widest text-[#030405] hover:bg-[#d69f6c]"
              >
                <Play className="h-3.5 w-3.5" />
                RESUME MISSION
              </button>
              <button
                type="button"
                onClick={onRestart}
                className="flex min-h-[44px] items-center justify-center gap-2 rounded border border-[#252E36] bg-[#11161C] py-2.5 font-display text-xs font-medium tracking-widest text-[#E9E7E1] hover:border-[#66717C]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                RESTART MISSION
              </button>
              <button
                type="button"
                onClick={onOpenSettings}
                className="flex min-h-[44px] items-center justify-center gap-2 rounded border border-[#252E36] bg-[#11161C] py-2.5 font-display text-xs font-medium tracking-widest text-[#E9E7E1] hover:border-[#66717C]"
              >
                <Sliders className="h-3.5 w-3.5" />
                SETTINGS
              </button>
              <button
                type="button"
                onClick={onMainMenu}
                className="flex min-h-[44px] items-center justify-center gap-2 rounded border border-[#252E36] bg-[#11161C] py-2.5 font-display text-xs font-medium tracking-widest text-[#66717C] hover:border-[#66717C] hover:text-[#E9E7E1]"
              >
                <Home className="h-3.5 w-3.5" />
                MAIN MENU
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

import React from 'react';
import { Camera, Home, RotateCcw, AlertTriangle } from 'lucide-react';
import { clamp, finiteOr, formatFixedSafe } from '../game/flightRules';
import { BoosterRecoveryOutcome, CapsuleLandingOutcome, MissionMetrics } from '../game/types';

interface MissionCompleteModalProps {
  failed?: boolean;
  metrics: MissionMetrics;
  cameraReplayActive: boolean;
  onReplayMission: () => void;
  onRetryDescent?: () => void;
  onMainMenu: () => void;
  onToggleCameraReplay: () => void;
}

function formatOutcome(o: BoosterRecoveryOutcome | CapsuleLandingOutcome): { text: string; color: string } {
  switch (o) {
    case 'PRECISION':
      return { text: 'PRECISION TOUCHDOWN', color: 'text-[#829187]' };
    case 'NOMINAL':
      return { text: 'NOMINAL RECOVERY', color: 'text-[#E9E7E1]' };
    case 'HARD_LANDING':
      return { text: 'HARD LANDING', color: 'text-[#C58F5C]' };
    default:
      return { text: 'UNRECOVERED', color: 'text-[#C58F5C]' };
  }
}

function formatDuration(sec: number): string {
  const safe = Math.max(0, finiteOr(sec, 0));
  const m = Math.floor(safe / 60);
  const s = Math.floor(safe % 60);
  return `${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
}

export const MissionCompleteModal: React.FC<MissionCompleteModalProps> = ({
  failed = false,
  metrics,
  cameraReplayActive,
  onReplayMission,
  onRetryDescent,
  onMainMenu,
  onToggleCameraReplay,
}) => {
  if (cameraReplayActive) {
    return (
      <div className="pointer-events-none fixed inset-x-0 bottom-6 z-30 flex justify-center px-4">
        <div className="pointer-events-auto flex items-center gap-4 rounded border border-[#252E36] bg-[#0B0F14]/92 px-5 py-2.5 shadow-xl">
          <span className="font-mono-tech text-xs tracking-wider text-[#C58F5C]">
            CAMERA REPLAY ACTIVE · DRAG TO ORBIT · SCROLL TO ZOOM
          </span>
          <button
            type="button"
            onClick={onToggleCameraReplay}
            className="min-h-[38px] rounded border border-[#C58F5C] bg-[#C58F5C] px-3.5 py-1 font-display text-xs font-semibold tracking-widest text-[#030405]"
          >
            EXIT REPLAY
          </button>
        </div>
      </div>
    );
  }

  const boosterFmt = formatOutcome(metrics.boosterOutcome);
  const capsuleFmt = formatOutcome(metrics.capsuleOutcome);
  const fuelEfficiency = Math.round(
    clamp((finiteOr(metrics.boosterFuelRemainingPct, 0) + finiteOr(metrics.upperStageFuelRemainingPct, 0)) * 0.85, 0, 100),
  );
  const safeTotalScore = Math.round(Math.max(0, finiteOr(metrics.totalScore, 0)));

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-[#030405]/72 p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="va-modal-scroll max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded border border-[#252E36] bg-[#0B0F14]/96 p-6 shadow-2xl sm:p-8">
        <div className="flex flex-col items-start justify-between gap-4 border-b border-[#252E36] pb-5 sm:flex-row sm:items-center">
          <div>
            <div className="font-mono-tech text-[11px] tracking-[0.28em] text-[#C58F5C] uppercase">
              {failed ? 'STAGE 11 · MISSION FAILURE REPORT' : 'STAGE 11 · ORBITAL DESCENT DEBRIEF'}
            </div>
            <h2 className="mt-1 flex items-center gap-2.5 font-display text-3xl font-bold tracking-[0.14em] text-[#E9E7E1]">
              {failed && <AlertTriangle className="h-7 w-7 text-[#C58F5C]" />}
              {failed ? 'MISSION FAILED' : 'MISSION COMPLETED'}
            </h2>
          </div>

          <div className="flex items-center gap-4 rounded border border-[#252E36] bg-[#11161C] px-5 py-3">
            <div className="text-right">
              <div className="font-mono-tech text-[10px] tracking-widest text-[#66717C]">TOTAL SCORE</div>
              <div className="font-mono-tech text-2xl font-bold text-[#E9E7E1]">
                {safeTotalScore.toLocaleString()}
              </div>
            </div>
            <div className="flex h-12 w-12 items-center justify-center rounded border border-[#C58F5C]/70 bg-[#C58F5C]/15 font-display text-2xl font-bold text-[#C58F5C]">
              {metrics.rating}
            </div>
          </div>
        </div>

        {failed && metrics.failureReason && (
          <div className="mt-4 rounded border border-[#C58F5C]/60 bg-[#C58F5C]/10 px-4 py-3 font-mono-tech text-xs text-[#E9E7E1]">
            <span className="font-semibold text-[#C58F5C]">FAILURE CAUSE: </span>
            {metrics.failureReason}
          </div>
        )}

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded border border-[#252E36] bg-[#11161C] p-4">
            <div className="font-mono-tech text-[10px] tracking-widest text-[#66717C]">
              BOOSTER RECOVERY (LZ-01)
            </div>
            <div className={`mt-1 font-display text-sm font-semibold tracking-wider ${boosterFmt.color}`}>
              {boosterFmt.text}
            </div>
            <div className="mt-2 font-mono-tech text-[11px] text-[#E9E7E1]/75">
              Offset: {formatFixedSafe(metrics.boosterDistanceM, 1)} m · Speed:{' '}
              {formatFixedSafe(metrics.boosterTouchdownSpeedMs, 1)} m/s
            </div>
          </div>

          <div className="rounded border border-[#252E36] bg-[#11161C] p-4">
            <div className="font-mono-tech text-[10px] tracking-widest text-[#66717C]">
              CAPSULE LANDING (RZ-01)
            </div>
            <div className={`mt-1 font-display text-sm font-semibold tracking-wider ${capsuleFmt.color}`}>
              {capsuleFmt.text}
            </div>
            <div className="mt-2 font-mono-tech text-[11px] text-[#E9E7E1]/75">
              Offset: {formatFixedSafe(metrics.capsuleDistanceM, 1)} m · V-Spd:{' '}
              {formatFixedSafe(metrics.capsuleTouchdownSpeedMs, 1)} m/s · Tilt:{' '}
              {formatFixedSafe(metrics.capsuleTiltDeg, 1)}°
            </div>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded border border-[#252E36] bg-[#11161C]/70 px-3.5 py-2.5">
            <div className="font-mono-tech text-[9px] tracking-widest text-[#66717C]">MAX ALTITUDE</div>
            <div className="mt-0.5 font-mono-tech text-sm font-semibold text-[#E9E7E1]">
              {formatFixedSafe(metrics.maxAltitudeKm, 1)} km
            </div>
          </div>
          <div className="rounded border border-[#252E36] bg-[#11161C]/70 px-3.5 py-2.5">
            <div className="font-mono-tech text-[9px] tracking-widest text-[#66717C]">MAX VELOCITY</div>
            <div className="mt-0.5 font-mono-tech text-sm font-semibold text-[#E9E7E1]">
              {Math.round(Math.max(0, finiteOr(metrics.maxVelocityMs, 0)))} m/s
            </div>
          </div>
          <div className="rounded border border-[#252E36] bg-[#11161C]/70 px-3.5 py-2.5">
            <div className="font-mono-tech text-[9px] tracking-widest text-[#66717C]">FLIGHT DURATION</div>
            <div className="mt-0.5 font-mono-tech text-sm font-semibold text-[#E9E7E1]">
              {formatDuration(metrics.flightDurationSec)}
            </div>
          </div>
          <div className="rounded border border-[#252E36] bg-[#11161C]/70 px-3.5 py-2.5">
            <div className="font-mono-tech text-[9px] tracking-widest text-[#66717C]">FUEL EFFICIENCY</div>
            <div className="mt-0.5 font-mono-tech text-sm font-semibold text-[#829187]">{fuelEfficiency}%</div>
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onToggleCameraReplay}
            className="flex min-h-[42px] items-center justify-center gap-2 rounded border border-[#252E36] bg-[#11161C] px-4 py-2.5 font-display text-xs font-medium tracking-widest text-[#E9E7E1] hover:border-[#C58F5C]"
          >
            <Camera className="h-3.5 w-3.5 text-[#C58F5C]" />
            CAMERA REPLAY
          </button>

          <button
            type="button"
            onClick={onMainMenu}
            className="flex min-h-[42px] items-center justify-center gap-2 rounded border border-[#252E36] bg-[#11161C] px-4 py-2.5 font-display text-xs font-medium tracking-widest text-[#E9E7E1] hover:border-[#66717C]"
          >
            <Home className="h-3.5 w-3.5" />
            MAIN MENU
          </button>

          {failed && onRetryDescent && (
            <button
              type="button"
              onClick={onRetryDescent}
              className="flex min-h-[42px] items-center justify-center gap-2 rounded border border-[#252E36] bg-[#11161C] px-4 py-2.5 font-display text-xs font-medium tracking-widest text-[#C58F5C] hover:border-[#C58F5C]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              RETRY LANDING
            </button>
          )}

          <button
            type="button"
            onClick={onReplayMission}
            className="flex min-h-[42px] items-center justify-center gap-2 rounded border border-[#C58F5C] bg-[#C58F5C] px-5 py-2.5 font-display text-xs font-semibold tracking-widest text-[#030405] hover:bg-[#d69f6c]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            REPLAY MISSION
          </button>
        </div>
      </div>
    </div>
  );
};

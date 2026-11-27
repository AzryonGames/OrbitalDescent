import {
  BoosterRecoveryOutcome,
  CapsuleLandingOutcome,
  MissionMetrics,
  MissionPhase,
} from './types';

export const PAD_X = 0;
export const LZ01_X = 260;
export const LZ01_BOUNDARY_M = 48;
export const RZ01_X = -240;
export const RZ01_BOUNDARY_M = 58;

export const ASCENT_SEP_MIN_ALT_M = 32000;
export const ASCENT_SEP_IDEAL_ALT_M = 37500;
export const ASCENT_SEP_MAX_MANUAL_ALT_M = 46500;
export const ASCENT_BOOSTER_RESERVE_PCT = 23.2;

export const UPPER_STAGE_SEP_ALT_M = 152000;

export const BOOSTER_MAX_VSPEED_MS = 18;
export const BOOSTER_MAX_HSPEED_MS = 12;
export const BOOSTER_MAX_TILT_DEG = 16;

export const CAPSULE_MAX_VSPEED_MS = 15;
export const CAPSULE_MAX_HSPEED_MS = 14;
export const CAPSULE_MAX_TILT_DEG = 18;

export function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.min(max, Math.max(min, val));
}

export function finiteOr(val: number, fallback = 0): number {
  return Number.isFinite(val) ? val : fallback;
}

export function altToVisualY(altM: number): number {
  const safeAlt = finiteOr(altM, 0);
  if (safeAlt <= 1500) return safeAlt;
  return 1500 + (safeAlt - 1500) * 0.08;
}

export function computeSeparationTimingScore(altM: number, manual: boolean): number {
  if (!manual) return 55;
  const distFromIdeal = Math.abs(finiteOr(altM, ASCENT_SEP_IDEAL_ALT_M) - ASCENT_SEP_IDEAL_ALT_M);
  return Math.round(clamp(100 - (distFromIdeal / 6500) * 40, 60, 100));
}

export function evaluateStageSeparationTrigger(
  altM: number,
  fuelPct: number,
  actionPressed: boolean,
): { shouldSeparate: boolean; score: number; manual: boolean } {
  const safeAlt = finiteOr(altM, 0);
  const safeFuel = finiteOr(fuelPct, 0);

  if (safeAlt >= ASCENT_SEP_MIN_ALT_M && safeAlt <= ASCENT_SEP_MAX_MANUAL_ALT_M && actionPressed) {
    return {
      shouldSeparate: true,
      score: computeSeparationTimingScore(safeAlt, true),
      manual: true,
    };
  }
  if (safeAlt > ASCENT_SEP_MAX_MANUAL_ALT_M || safeFuel <= ASCENT_BOOSTER_RESERVE_PCT) {
    return {
      shouldSeparate: true,
      score: computeSeparationTimingScore(safeAlt, false),
      manual: false,
    };
  }
  return { shouldSeparate: false, score: 0, manual: false };
}

export interface BoosterLandingEvaluation {
  outcome: BoosterRecoveryOutcome;
  safe: boolean;
  distanceM: number;
  verticalSpeedMs: number;
  horizontalSpeedMs: number;
  tiltDeg: number;
  alertMessage: string;
  failureReason: string | null;
}

export function evaluateBoosterTouchdown(
  posX: number,
  vy: number,
  vx: number,
  pitchDeg: number,
): BoosterLandingEvaluation {
  const vSpeed = Math.abs(finiteOr(vy, 0));
  const hSpeed = Math.abs(finiteOr(vx, 0));
  const dist = Math.abs(finiteOr(posX, 0) - LZ01_X);
  const tilt = Math.abs(finiteOr(pitchDeg, 0));

  const withinZone = dist <= LZ01_BOUNDARY_M;
  const safeSpeed = vSpeed <= BOOSTER_MAX_VSPEED_MS && hSpeed <= BOOSTER_MAX_HSPEED_MS;
  const safeOrientation = tilt <= BOOSTER_MAX_TILT_DEG;

  if (withinZone && safeSpeed && safeOrientation) {
    let outcome: BoosterRecoveryOutcome;
    let alertMessage: string;
    if (vSpeed <= 9.5 && hSpeed <= 5 && dist <= 16 && tilt <= 10) {
      outcome = 'PRECISION';
      alertMessage = `LZ-01 BULLSEYE TOUCHDOWN (${dist.toFixed(1)}m · ${vSpeed.toFixed(1)} m/s)`;
    } else if (vSpeed <= 15 && dist <= 34 && tilt <= 14) {
      outcome = 'NOMINAL';
      alertMessage = `LZ-01 NOMINAL LANDING (${dist.toFixed(1)}m · ${vSpeed.toFixed(1)} m/s)`;
    } else {
      outcome = 'HARD_LANDING';
      alertMessage = `HARD LANDING ON LZ-01 (${dist.toFixed(1)}m · ${vSpeed.toFixed(1)} m/s)`;
    }
    return {
      outcome,
      safe: true,
      distanceM: dist,
      verticalSpeedMs: vSpeed,
      horizontalSpeedMs: hSpeed,
      tiltDeg: tilt,
      alertMessage,
      failureReason: null,
    };
  }

  const failureReason = !withinZone
    ? `Touchdown outside LZ-01 boundary (${dist.toFixed(1)} m off-center)`
    : !safeOrientation
      ? `Excessive tilt angle at contact (${tilt.toFixed(1)}°)`
      : `Excessive impact velocity (${vSpeed.toFixed(1)} m/s V / ${hSpeed.toFixed(1)} m/s H)`;

  return {
    outcome: 'FAILED',
    safe: false,
    distanceM: dist,
    verticalSpeedMs: vSpeed,
    horizontalSpeedMs: hSpeed,
    tiltDeg: tilt,
    alertMessage: `BOOSTER CRASH: ${failureReason.toUpperCase()}`,
    failureReason,
  };
}

export function computeParachuteTimingScore(altM: number, lateDeploy: boolean): number {
  if (lateDeploy) return 45;
  const distFromIdeal = Math.abs(finiteOr(altM, 3400) - 3400);
  return Math.round(clamp(100 - (distFromIdeal / 2800) * 35, 65, 100));
}

export interface CapsuleLandingEvaluation {
  outcome: CapsuleLandingOutcome;
  safe: boolean;
  distanceM: number;
  verticalSpeedMs: number;
  horizontalSpeedMs: number;
  tiltDeg: number;
  alertMessage: string;
  failureReason: string | null;
}

export function evaluateCapsuleTouchdown(
  posX: number,
  vy: number,
  vx: number,
  pitchDeg: number,
  chuteDeployed: boolean,
): CapsuleLandingEvaluation {
  const vSpeed = Math.abs(finiteOr(vy, 0));
  const hSpeed = Math.abs(finiteOr(vx, 0));
  const dist = Math.abs(finiteOr(posX, 0) - RZ01_X);
  const tilt = Math.abs(finiteOr(pitchDeg, 0));

  const withinZone = dist <= RZ01_BOUNDARY_M;
  const safeVertical = vSpeed <= CAPSULE_MAX_VSPEED_MS;
  const safeHorizontal = hSpeed <= CAPSULE_MAX_HSPEED_MS;
  const safeTilt = tilt <= CAPSULE_MAX_TILT_DEG;

  if (withinZone && safeVertical && safeHorizontal && safeTilt) {
    let outcome: CapsuleLandingOutcome;
    if (dist <= 18 && vSpeed <= 10) outcome = 'PRECISION';
    else if (dist <= 40 && vSpeed <= 12.5) outcome = 'NOMINAL';
    else outcome = 'HARD_LANDING';

    return {
      outcome,
      safe: true,
      distanceM: dist,
      verticalSpeedMs: vSpeed,
      horizontalSpeedMs: hSpeed,
      tiltDeg: tilt,
      alertMessage: `SAFE TOUCHDOWN CONFIRMED AT RZ-01 (${dist.toFixed(1)}m)`,
      failureReason: null,
    };
  }

  let failureReason: string;
  if (!chuteDeployed || !safeVertical) {
    failureReason = `Excessive vertical touchdown speed (${vSpeed.toFixed(1)} m/s — limit ${CAPSULE_MAX_VSPEED_MS.toFixed(1)} m/s)`;
  } else if (!withinZone) {
    failureReason = `Landed outside RZ-01 recovery boundary (${dist.toFixed(1)} m off-target — limit ${RZ01_BOUNDARY_M} m)`;
  } else if (!safeHorizontal) {
    failureReason = `Excessive lateral drift speed (${hSpeed.toFixed(1)} m/s — limit ${CAPSULE_MAX_HSPEED_MS.toFixed(1)} m/s)`;
  } else {
    failureReason = `Unsafe capsule orientation at touchdown (${tilt.toFixed(1)}° — limit ${CAPSULE_MAX_TILT_DEG}°)`;
  }

  return {
    outcome: 'FAILED',
    safe: false,
    distanceM: dist,
    verticalSpeedMs: vSpeed,
    horizontalSpeedMs: hSpeed,
    tiltDeg: tilt,
    alertMessage: 'TOUCHDOWN FAILURE — RECOVERY CRITERIA NOT MET',
    failureReason,
  };
}

export interface ScoreInputs {
  phase: MissionPhase;
  maxAltitudeKm: number;
  maxVelocityMs: number;
  flightDurationSec: number;
  separationTimingScore: number;
  boosterOutcome: BoosterRecoveryOutcome;
  boosterDistanceM: number;
  boosterTouchdownSpeedMs: number;
  boosterFuelRemainingPct: number;
  upperStageFuelRemainingPct: number;
  parachuteTimingScore: number;
  capsuleOutcome: CapsuleLandingOutcome;
  capsuleDistanceM: number;
  capsuleTouchdownSpeedMs: number;
  capsuleHorizontalSpeedMs: number;
  capsuleTiltDeg: number;
  failureReason: string | null;
}

export function computeMissionMetrics(input: ScoreInputs): MissionMetrics {
  const boosterPts =
    input.boosterOutcome === 'PRECISION'
      ? 3000
      : input.boosterOutcome === 'NOMINAL'
        ? 2400
        : input.boosterOutcome === 'HARD_LANDING'
          ? 1500
          : 0;

  const capsulePts =
    input.capsuleOutcome === 'PRECISION'
      ? 3000
      : input.capsuleOutcome === 'NOMINAL'
        ? 2400
        : input.capsuleOutcome === 'HARD_LANDING'
          ? 1500
          : 0;

  const sepScore = clamp(finiteOr(input.separationTimingScore, 0), 0, 100);
  const chuteScore = clamp(finiteOr(input.parachuteTimingScore, 0), 0, 100);
  const timingPts = Math.round((sepScore + chuteScore) * 10);

  const boosterFuel = clamp(finiteOr(input.boosterFuelRemainingPct, 0), 0, 100);
  const upperFuel = clamp(finiteOr(input.upperStageFuelRemainingPct, 0), 0, 100);
  const fuelPts = Math.round(((boosterFuel + upperFuel) / 140) * 2000);

  const failed = input.phase === MissionPhase.MISSION_FAILED;
  const totalScore = failed
    ? Math.min(4500, boosterPts + Math.round(timingPts * 0.5))
    : Math.min(10000, boosterPts + capsulePts + timingPts + Math.min(2000, fuelPts));

  const rating: 'S' | 'A' | 'B' | 'C' | 'F' = failed
    ? 'F'
    : totalScore >= 8500
      ? 'S'
      : totalScore >= 6800
        ? 'A'
        : totalScore >= 4800
          ? 'B'
          : 'C';

  return {
    maxAltitudeKm: Math.max(0, finiteOr(input.maxAltitudeKm, 0)),
    maxVelocityMs: Math.max(0, finiteOr(input.maxVelocityMs, 0)),
    flightDurationSec: Math.max(0, finiteOr(input.flightDurationSec, 0)),
    separationTimingScore: sepScore,
    boosterOutcome: input.boosterOutcome,
    boosterDistanceM: Math.max(0, finiteOr(input.boosterDistanceM, 0)),
    boosterTouchdownSpeedMs: Math.max(0, finiteOr(input.boosterTouchdownSpeedMs, 0)),
    boosterFuelRemainingPct: boosterFuel,
    upperStageFuelRemainingPct: upperFuel,
    parachuteTimingScore: chuteScore,
    capsuleOutcome: input.capsuleOutcome,
    capsuleDistanceM: Math.max(0, finiteOr(input.capsuleDistanceM, 0)),
    capsuleTouchdownSpeedMs: Math.max(0, finiteOr(input.capsuleTouchdownSpeedMs, 0)),
    capsuleHorizontalSpeedMs: Math.max(0, finiteOr(input.capsuleHorizontalSpeedMs, 0)),
    capsuleTiltDeg: Math.max(0, finiteOr(input.capsuleTiltDeg, 0)),
    failureReason: input.failureReason,
    totalScore,
    rating,
  };
}

export const ALLOWED_PHASE_TRANSITIONS: Record<MissionPhase, readonly MissionPhase[]> = {
  [MissionPhase.MENU]: [MissionPhase.PRE_LAUNCH],
  [MissionPhase.PRE_LAUNCH]: [MissionPhase.COUNTDOWN, MissionPhase.MENU],
  [MissionPhase.COUNTDOWN]: [MissionPhase.IGNITION, MissionPhase.PRE_LAUNCH, MissionPhase.MENU],
  [MissionPhase.IGNITION]: [MissionPhase.ASCENT, MissionPhase.PRE_LAUNCH, MissionPhase.MENU],
  [MissionPhase.ASCENT]: [MissionPhase.STAGE_SEPARATION, MissionPhase.PRE_LAUNCH, MissionPhase.MENU],
  [MissionPhase.STAGE_SEPARATION]: [MissionPhase.BOOSTER_RECOVERY, MissionPhase.PRE_LAUNCH, MissionPhase.MENU],
  [MissionPhase.BOOSTER_RECOVERY]: [
    MissionPhase.UPPER_STAGE_FLIGHT,
    MissionPhase.BOOSTER_RECOVERY,
    MissionPhase.PRE_LAUNCH,
    MissionPhase.MENU,
  ],
  [MissionPhase.UPPER_STAGE_FLIGHT]: [
    MissionPhase.CAPSULE_SEPARATION,
    MissionPhase.MISSION_FAILED,
    MissionPhase.PRE_LAUNCH,
    MissionPhase.MENU,
  ],
  [MissionPhase.CAPSULE_SEPARATION]: [MissionPhase.REENTRY, MissionPhase.PRE_LAUNCH, MissionPhase.MENU],
  [MissionPhase.REENTRY]: [MissionPhase.PARACHUTE, MissionPhase.PRE_LAUNCH, MissionPhase.MENU],
  [MissionPhase.PARACHUTE]: [MissionPhase.LANDING, MissionPhase.PRE_LAUNCH, MissionPhase.MENU],
  [MissionPhase.LANDING]: [
    MissionPhase.MISSION_COMPLETE,
    MissionPhase.MISSION_FAILED,
    MissionPhase.PRE_LAUNCH,
    MissionPhase.MENU,
  ],
  [MissionPhase.MISSION_COMPLETE]: [MissionPhase.PRE_LAUNCH, MissionPhase.MENU],
  [MissionPhase.MISSION_FAILED]: [MissionPhase.PARACHUTE, MissionPhase.PRE_LAUNCH, MissionPhase.MENU],
};

export function isValidPhaseTransition(from: MissionPhase, to: MissionPhase): boolean {
  return ALLOWED_PHASE_TRANSITIONS[from].includes(to);
}

export function formatMissionTimer(sec: number): string {
  const safe = Math.max(0, finiteOr(sec, 0));
  const m = Math.floor(safe / 60);
  const s = Math.floor(safe % 60);
  const tenths = Math.floor((safe * 10) % 10);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${tenths}`;
}

export function formatAltitude(altM: number): string {
  const safe = Math.max(0, finiteOr(altM, 0));
  if (safe >= 1000) return `${(safe / 1000).toFixed(2)} km`;
  return `${Math.round(safe)} m`;
}

export function formatFixedSafe(val: number, digits = 1, fallback = '0.0'): string {
  return Number.isFinite(val) ? val.toFixed(digits) : fallback;
}

export function isTextInputTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false;
  const el = target as { tagName?: string; isContentEditable?: boolean };
  if (el.isContentEditable) return true;
  const tag = el.tagName?.toUpperCase();
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

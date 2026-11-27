import assert from 'node:assert/strict';
import test from 'node:test';
import {
  altToVisualY,
  BOOSTER_MAX_HSPEED_MS,
  BOOSTER_MAX_TILT_DEG,
  BOOSTER_MAX_VSPEED_MS,
  CAPSULE_MAX_HSPEED_MS,
  CAPSULE_MAX_TILT_DEG,
  CAPSULE_MAX_VSPEED_MS,
  computeMissionMetrics,
  computeParachuteTimingScore,
  evaluateBoosterTouchdown,
  evaluateCapsuleTouchdown,
  evaluateStageSeparationTrigger,
  formatAltitude,
  formatFixedSafe,
  formatMissionTimer,
  isTextInputTarget,
  isValidPhaseTransition,
  LZ01_BOUNDARY_M,
  LZ01_X,
  RZ01_BOUNDARY_M,
  RZ01_X,
} from '../flightRules.ts';
import { MISSION_STAGE_ORDER, MissionPhase } from '../types.ts';

test('mission stage order covers the full 11-stage path in valid sequence', () => {
  const orderedPhases: MissionPhase[] = [
    MissionPhase.MENU,
    MissionPhase.PRE_LAUNCH,
    MissionPhase.COUNTDOWN,
    MissionPhase.IGNITION,
    MissionPhase.ASCENT,
    MissionPhase.STAGE_SEPARATION,
    MissionPhase.BOOSTER_RECOVERY,
    MissionPhase.UPPER_STAGE_FLIGHT,
    MissionPhase.CAPSULE_SEPARATION,
    MissionPhase.REENTRY,
    MissionPhase.PARACHUTE,
    MissionPhase.LANDING,
    MissionPhase.MISSION_COMPLETE,
  ];

  for (let i = 0; i < orderedPhases.length - 1; i++) {
    assert.equal(
      isValidPhaseTransition(orderedPhases[i], orderedPhases[i + 1]),
      true,
      `Expected valid transition ${orderedPhases[i]} -> ${orderedPhases[i + 1]}`,
    );
  }

  assert.equal(isValidPhaseTransition(MissionPhase.MENU, MissionPhase.ASCENT), false);
  assert.equal(isValidPhaseTransition(MissionPhase.PRE_LAUNCH, MissionPhase.LANDING), false);
  assert.equal(isValidPhaseTransition(MissionPhase.MISSION_FAILED, MissionPhase.PARACHUTE), true);
  assert.equal(MISSION_STAGE_ORDER.length, 11);
});

test('stage separation window handles manual trigger, boundaries, and auto-cutoff', () => {
  // Below 32km: manual press does not separate
  assert.deepEqual(evaluateStageSeparationTrigger(31999, 80, true), {
    shouldSeparate: false,
    score: 0,
    manual: false,
  });

  // Ideal altitude 37.5km manual trigger yields 100
  assert.deepEqual(evaluateStageSeparationTrigger(37500, 60, true), {
    shouldSeparate: true,
    score: 100,
    manual: true,
  });

  // Boundary inside 45..46.5km previously had a gap; now works cleanly
  const edgeManual = evaluateStageSeparationTrigger(45500, 45, true);
  assert.equal(edgeManual.shouldSeparate, true);
  assert.equal(edgeManual.manual, true);
  assert.ok(edgeManual.score >= 60 && edgeManual.score <= 100);

  // Above 46.5km or depleted booster propellant triggers auto separation (score 55)
  assert.deepEqual(evaluateStageSeparationTrigger(46501, 50, false), {
    shouldSeparate: true,
    score: 55,
    manual: false,
  });
  assert.deepEqual(evaluateStageSeparationTrigger(28000, 23.2, false), {
    shouldSeparate: true,
    score: 55,
    manual: false,
  });
});

test('booster touchdown evaluation classifies PRECISION, NOMINAL, HARD_LANDING, and FAILED consistently', () => {
  const precision = evaluateBoosterTouchdown(LZ01_X + 5, -6, 2, 3);
  assert.equal(precision.safe, true);
  assert.equal(precision.outcome, 'PRECISION');
  assert.equal(precision.failureReason, null);

  const nominal = evaluateBoosterTouchdown(LZ01_X - 24, -12, 4, 8);
  assert.equal(nominal.safe, true);
  assert.equal(nominal.outcome, 'NOMINAL');

  const hard = evaluateBoosterTouchdown(LZ01_X + LZ01_BOUNDARY_M, -BOOSTER_MAX_VSPEED_MS, BOOSTER_MAX_HSPEED_MS, BOOSTER_MAX_TILT_DEG);
  assert.equal(hard.safe, true);
  assert.equal(hard.outcome, 'HARD_LANDING');

  const outsideZone = evaluateBoosterTouchdown(LZ01_X + LZ01_BOUNDARY_M + 1, -5, 1, 0);
  assert.equal(outsideZone.safe, false);
  assert.equal(outsideZone.outcome, 'FAILED');
  assert.match(outsideZone.failureReason ?? '', /outside LZ-01/i);

  const tooFast = evaluateBoosterTouchdown(LZ01_X, -(BOOSTER_MAX_VSPEED_MS + 0.5), 1, 0);
  assert.equal(tooFast.safe, false);
  assert.equal(tooFast.outcome, 'FAILED');
  assert.match(tooFast.failureReason ?? '', /velocity/i);

  const badTilt = evaluateBoosterTouchdown(LZ01_X, -5, 1, BOOSTER_MAX_TILT_DEG + 1);
  assert.equal(badTilt.safe, false);
  assert.equal(badTilt.outcome, 'FAILED');
  assert.match(badTilt.failureReason ?? '', /tilt/i);
});

test('capsule parachute scoring and touchdown evaluation validate zone, speeds, tilt, and late chute failure', () => {
  assert.equal(computeParachuteTimingScore(3400, false), 100);
  assert.equal(computeParachuteTimingScore(200, true), 45);

  const precision = evaluateCapsuleTouchdown(RZ01_X - 8, -8.5, 2, 4, true);
  assert.equal(precision.safe, true);
  assert.equal(precision.outcome, 'PRECISION');

  const nominal = evaluateCapsuleTouchdown(RZ01_X + 30, -11.5, 4, 8, true);
  assert.equal(nominal.safe, true);
  assert.equal(nominal.outcome, 'NOMINAL');

  const hard = evaluateCapsuleTouchdown(RZ01_X + RZ01_BOUNDARY_M, -CAPSULE_MAX_VSPEED_MS, CAPSULE_MAX_HSPEED_MS, CAPSULE_MAX_TILT_DEG, true);
  assert.equal(hard.safe, true);
  assert.equal(hard.outcome, 'HARD_LANDING');

  const noChuteImpact = evaluateCapsuleTouchdown(RZ01_X, -65, 2, 5, false);
  assert.equal(noChuteImpact.safe, false);
  assert.equal(noChuteImpact.outcome, 'FAILED');
  assert.match(noChuteImpact.failureReason ?? '', /vertical touchdown speed/i);

  const driftFail = evaluateCapsuleTouchdown(RZ01_X, -8, CAPSULE_MAX_HSPEED_MS + 2, 4, true);
  assert.equal(driftFail.safe, false);
  assert.match(driftFail.failureReason ?? '', /lateral drift/i);

  const tiltFail = evaluateCapsuleTouchdown(RZ01_X, -8, 2, CAPSULE_MAX_TILT_DEG + 2, true);
  assert.equal(tiltFail.safe, false);
  assert.match(tiltFail.failureReason ?? '', /orientation/i);
});

test('mission scoring rewards dual precision recovery with S rank and handles retry metric resets cleanly', () => {
  const perfect = computeMissionMetrics({
    phase: MissionPhase.MISSION_COMPLETE,
    maxAltitudeKm: 162,
    maxVelocityMs: 2800,
    flightDurationSec: 185,
    separationTimingScore: 98,
    boosterOutcome: 'PRECISION',
    boosterDistanceM: 4,
    boosterTouchdownSpeedMs: 6.2,
    boosterFuelRemainingPct: 55,
    upperStageFuelRemainingPct: 70,
    parachuteTimingScore: 96,
    capsuleOutcome: 'PRECISION',
    capsuleDistanceM: 6,
    capsuleTouchdownSpeedMs: 8.2,
    capsuleHorizontalSpeedMs: 1.5,
    capsuleTiltDeg: 0,
    failureReason: null,
  });
  assert.ok(perfect.totalScore >= 8500 && perfect.totalScore <= 10000);
  assert.equal(perfect.rating, 'S');

  const failedAfterRetryReset = computeMissionMetrics({
    phase: MissionPhase.MISSION_FAILED,
    maxAltitudeKm: 158,
    maxVelocityMs: 2700,
    flightDurationSec: 170,
    separationTimingScore: 80,
    boosterOutcome: 'NOMINAL',
    boosterDistanceM: 22,
    boosterTouchdownSpeedMs: 11,
    boosterFuelRemainingPct: 40,
    upperStageFuelRemainingPct: 60,
    parachuteTimingScore: 0,
    capsuleOutcome: 'PENDING',
    capsuleDistanceM: 0,
    capsuleTouchdownSpeedMs: 0,
    capsuleHorizontalSpeedMs: 0,
    capsuleTiltDeg: 0,
    failureReason: 'Late chute',
  });
  assert.equal(failedAfterRetryReset.rating, 'F');
  assert.equal(failedAfterRetryReset.capsuleDistanceM, 0);
  assert.equal(failedAfterRetryReset.parachuteTimingScore, 0);
});

test('formatting and input target helpers guard NaN/Infinity and form fields safely', () => {
  assert.equal(formatMissionTimer(NaN), '00:00.0');
  assert.equal(formatMissionTimer(125.4), '02:05.4');
  assert.equal(formatAltitude(Infinity), '0 m');
  assert.equal(formatAltitude(1540), '1.54 km');
  assert.equal(formatFixedSafe(NaN, 1), '0.0');
  assert.equal(altToVisualY(NaN), 0);
  assert.equal(altToVisualY(1500), 1500);
  assert.equal(altToVisualY(2500), 1580);

  assert.equal(isTextInputTarget({ tagName: 'INPUT' } as unknown as EventTarget), true);
  assert.equal(isTextInputTarget({ tagName: 'textarea' } as unknown as EventTarget), true);
  assert.equal(isTextInputTarget({ tagName: 'BUTTON' } as unknown as EventTarget), false);
  assert.equal(isTextInputTarget({ isContentEditable: true } as unknown as EventTarget), true);
  assert.equal(isTextInputTarget(null), false);
});

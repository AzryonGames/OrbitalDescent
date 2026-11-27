export enum MissionPhase {
  MENU = 'MENU',
  PRE_LAUNCH = 'PRE_LAUNCH',
  COUNTDOWN = 'COUNTDOWN',
  IGNITION = 'IGNITION',
  ASCENT = 'ASCENT',
  STAGE_SEPARATION = 'STAGE_SEPARATION',
  BOOSTER_RECOVERY = 'BOOSTER_RECOVERY',
  UPPER_STAGE_FLIGHT = 'UPPER_STAGE_FLIGHT',
  CAPSULE_SEPARATION = 'CAPSULE_SEPARATION',
  REENTRY = 'REENTRY',
  PARACHUTE = 'PARACHUTE',
  LANDING = 'LANDING',
  MISSION_COMPLETE = 'MISSION_COMPLETE',
  MISSION_FAILED = 'MISSION_FAILED',
}

export const MISSION_STAGE_ORDER: { phase: MissionPhase; code: string; label: string }[] = [
  { phase: MissionPhase.PRE_LAUNCH, code: '01', label: 'Pre-Launch' },
  { phase: MissionPhase.IGNITION, code: '02', label: 'Ignition' },
  { phase: MissionPhase.ASCENT, code: '03', label: 'Ascent' },
  { phase: MissionPhase.STAGE_SEPARATION, code: '04', label: 'Separation' },
  { phase: MissionPhase.BOOSTER_RECOVERY, code: '05', label: 'Booster Landing' },
  { phase: MissionPhase.UPPER_STAGE_FLIGHT, code: '06', label: 'Space Flight' },
  { phase: MissionPhase.CAPSULE_SEPARATION, code: '07', label: 'Earth Approach' },
  { phase: MissionPhase.REENTRY, code: '08', label: 'Re-Entry' },
  { phase: MissionPhase.PARACHUTE, code: '09', label: 'Descent Prep' },
  { phase: MissionPhase.LANDING, code: '10', label: 'Final Landing' },
  { phase: MissionPhase.MISSION_COMPLETE, code: '11', label: 'Mission Result' },
];

export enum CameraMode {
  MAIN_LAUNCH = 'MAIN_LAUNCH',
  ROCKET_FOLLOW = 'ROCKET_FOLLOW',
  ROCKET_SIDE = 'ROCKET_SIDE',
  BOOSTER_RECOVERY = 'BOOSTER_RECOVERY',
  BOOSTER_LANDING = 'BOOSTER_LANDING',
  ORBITAL_EARTH = 'ORBITAL_EARTH',
  CAPSULE_FOLLOW = 'CAPSULE_FOLLOW',
  REENTRY = 'REENTRY',
  CAPSULE_LANDING = 'CAPSULE_LANDING',
  FREE_CAMERA = 'FREE_CAMERA',
}

export const CAMERA_MODE_LABELS: Record<CameraMode, string> = {
  [CameraMode.MAIN_LAUNCH]: '01 · Launch Complex',
  [CameraMode.ROCKET_FOLLOW]: '02 · Rocket Chase',
  [CameraMode.ROCKET_SIDE]: '03 · Ascent Profile',
  [CameraMode.BOOSTER_RECOVERY]: '04 · Booster Descent',
  [CameraMode.BOOSTER_LANDING]: '05 · LZ-01 Pad Approach',
  [CameraMode.ORBITAL_EARTH]: '06 · Orbital Horizon',
  [CameraMode.CAPSULE_FOLLOW]: '07 · Capsule Descent',
  [CameraMode.REENTRY]: '08 · Plasma Re-Entry',
  [CameraMode.CAPSULE_LANDING]: '09 · RZ-01 Ground View',
  [CameraMode.FREE_CAMERA]: '10 · Free Orbit',
};

export type GraphicsQuality = 'high' | 'balanced' | 'performance';
export type TouchControlsMode = 'auto' | 'on' | 'off';

export interface GameSettings {
  masterVolume: number;
  sfxVolume: number;
  musicEnabled: boolean;
  muted: boolean;
  graphicsQuality: GraphicsQuality;
  cameraSensitivity: number;
  controlSensitivity: number;
  hudVisible: boolean;
  touchControls: TouchControlsMode;
  showDiagnostics: boolean;
}

export type EngineStatus =
  | 'OFFLINE'
  | 'SPOOLING'
  | 'ACTIVE'
  | 'MECO'
  | 'LANDING BURN'
  | 'VACUUM BURN'
  | 'RCS ONLY'
  | 'SHUTDOWN';

export type BoosterRecoveryOutcome = 'PENDING' | 'PRECISION' | 'NOMINAL' | 'HARD_LANDING' | 'FAILED';
export type CapsuleLandingOutcome = 'PENDING' | 'PRECISION' | 'NOMINAL' | 'HARD_LANDING' | 'FAILED';
export type LandingZoneStatus = 'STANDBY' | 'APPROACHING' | 'IN ZONE' | 'OUT OF ZONE' | 'SAFE TOUCHDOWN' | 'CRASH';

export interface MissionMetrics {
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
  totalScore: number;
  rating: 'S' | 'A' | 'B' | 'C' | 'F';
}

export interface ActionPrompt {
  label: string;
  keyHint: string;
  tone: 'neutral' | 'amber' | 'sage' | 'alert';
  urgent?: boolean;
}

export interface FrameDiagnostics {
  fps: number;
  frameTimeMs: number;
  isSoftwareGl: boolean;
  dpr: number;
  quality: GraphicsQuality;
}

export interface TelemetrySnapshot {
  phase: MissionPhase;
  stageCode: string;
  stageLabel: string;
  countdownSec: number;
  missionTimeSec: number;
  altitudeM: number;
  velocityMs: number;
  verticalSpeedMs: number;
  horizontalSpeedMs: number;
  horizontalOffsetM: number;
  targetOffsetM: number;
  distanceToTargetM: number;
  fuelPct: number;
  throttlePct: number;
  pitchDeg: number;
  targetPitchDeg: number;
  stabilityPct: number;
  engineStatus: EngineStatus;
  landingStatus: LandingZoneStatus;
  heatIntensity: number;
  parachuteState: 'STOWED' | 'ARMED' | 'DEPLOYING' | 'DEPLOYED' | 'LANDED';
  legsDeployed: boolean;
  cameraMode: CameraMode;
  actionPrompt: ActionPrompt | null;
  alertBanner: string | null;
  guidanceHint: string;
  landingAccuracyPct: number;
  boosterOutcome: BoosterRecoveryOutcome;
  boosterFailedCanRetry: boolean;
  canRetryCapsuleLanding: boolean;
  paused: boolean;
  cameraReplayActive: boolean;
  diagnostics: FrameDiagnostics;
  metrics: MissionMetrics;
}

export interface InputState {
  throttleUp: boolean;
  throttleDown: boolean;
  steerLeft: boolean;
  steerRight: boolean;
  actionJustPressed: boolean;
}

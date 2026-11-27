import * as THREE from 'three';
import { SoundEngine } from './audio';
import { CameraManager } from './cameraManager';
import { buildSpaceEnvironment, SpaceEnvironment } from './environment';
import {
  altToVisualY,
  BOOSTER_MAX_VSPEED_MS,
  computeMissionMetrics,
  computeParachuteTimingScore,
  evaluateBoosterTouchdown,
  evaluateCapsuleTouchdown,
  evaluateStageSeparationTrigger,
  LZ01_BOUNDARY_M,
  LZ01_X,
  PAD_X,
  RZ01_BOUNDARY_M,
  RZ01_X,
  UPPER_STAGE_SEP_ALT_M,
} from './flightRules';
import { ParticleSystem } from './particles';
import { buildOrbitalDescentRocket, RocketAssemblies } from './rocketBuilder';
import { createProceduralTextures, ProceduralTextures } from './textures';
import {
  ActionPrompt,
  BoosterRecoveryOutcome,
  CameraMode,
  CapsuleLandingOutcome,
  EngineStatus,
  FrameDiagnostics,
  GameSettings,
  InputState,
  LandingZoneStatus,
  MISSION_STAGE_ORDER,
  MissionMetrics,
  MissionPhase,
  TelemetrySnapshot,
} from './types';

export { PAD_X, LZ01_X, LZ01_BOUNDARY_M, RZ01_X, RZ01_BOUNDARY_M };

const MAX_FRAME_DT = 0.35;
const MAX_PHYSICS_STEP = 0.025;

function nextAnimationFrame(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => resolve());
  });
}

export interface SimulationCallbacks {
  onTelemetry: (snapshot: TelemetrySnapshot) => void;
  onStatusChange?: (status: { ready: boolean; stageText: string; contextLost: boolean }) => void;
  onWebGLError?: (msg: string) => void;
}

export class OrbitalDescentSimulation {
  private readonly mountEl: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly isSoftwareGl: boolean;
  private textures: ProceduralTextures | null = null;
  private env: SpaceEnvironment | null = null;
  private rocket: RocketAssemblies | null = null;
  private particles: ParticleSystem | null = null;
  public readonly cameraManager: CameraManager;
  public readonly sound: SoundEngine;

  private settings: GameSettings;
  private callbacks: SimulationCallbacks;

  private frameId = 0;
  private lastNow = 0;
  private simTime = 0;
  private telemetryTimer = 0;
  private idleDiagTimer = 0;
  private disposed = false;
  private initialized = false;
  private contextLost = false;
  private resizeObserver: ResizeObserver | null = null;
  private lastKnownDpr = 1;

  // Measured frame rate & frame time tracking (rolling 0.5s window)
  private fpsAccumTime = 0;
  private fpsAccumFrames = 0;
  private measuredFps = 0;
  private measuredFrameTimeMs = 16.7;

  // Mission & vehicle simulation state
  private phase: MissionPhase = MissionPhase.MENU;
  private paused = false;
  private cameraReplayActive = false;
  private countdownSec = 10;
  private lastCountdownInt = 10;
  private missionTimeSec = 0;
  private phaseTimer = 0;
  private boosterPostTouchdownTimer = -1;
  private armRetract = 0;

  // Vehicle kinematics
  private posX = 0;
  private altM = 0;
  private vx = 0;
  private vy = 0;
  private pitchDeg = 0;
  private prevPitchDeg = 0;
  private throttle = 0;
  private fuelPct = 100;
  private legsDeployedFactor = 0;
  private legsCommanded = false;
  private gridFinFactor = 0;
  private steerCmd = 0;

  // Separated stage kinematics
  private detachedUpperPos = new THREE.Vector3();
  private detachedUpperVel = new THREE.Vector3();
  private detachedUpperPitch = 0;

  // Parachute & re-entry
  private parachuteState: 'STOWED' | 'ARMED' | 'DEPLOYING' | 'DEPLOYED' | 'LANDED' = 'STOWED';
  private parachuteOpenFactor = 0;
  private heatIntensity = 0;

  // Metrics & scoring
  private maxAltitudeKm = 0;
  private maxVelocityMs = 0;
  private separationTimingScore = 0;
  private boosterOutcome: BoosterRecoveryOutcome = 'PENDING';
  private boosterDistanceM = 0;
  private boosterTouchdownSpeedMs = 0;
  private boosterFuelRemainingPct = 0;
  private boosterFailedCanRetry = false;
  private upperStageFuelRemainingPct = 0;
  private parachuteTimingScore = 0;
  private capsuleOutcome: CapsuleLandingOutcome = 'PENDING';
  private capsuleDistanceM = 0;
  private capsuleTouchdownSpeedMs = 0;
  private capsuleHorizontalSpeedMs = 0;
  private capsuleTiltDeg = 0;
  private failureReason: string | null = null;
  private alertBanner: string | null = null;
  private alertTimer = 0;

  // Pooled math helpers (zero GC in render loop)
  private readonly activeCraftPos = new THREE.Vector3(0, 0, 0);
  private readonly input: InputState = {
    throttleUp: false,
    throttleDown: false,
    steerLeft: false,
    steerRight: false,
    actionJustPressed: false,
  };

  private pmremEnvTex: THREE.Texture | null = null;

  constructor(
    mountEl: HTMLElement,
    settings: GameSettings,
    callbacks: SimulationCallbacks,
  ) {
    this.mountEl = mountEl;
    this.settings = { ...settings };
    this.callbacks = callbacks;
    this.sound = new SoundEngine(this.settings);

    this.isSoftwareGl = (() => {
      try {
        const gl = document.createElement('canvas').getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !this.isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'WebGL graphics initialization is unavailable in this browser.';
      this.callbacks.onWebGLError?.(msg);
      throw err;
    }

    this.renderer = renderer;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && this.settings.graphicsQuality !== 'performance';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.applyGraphicsQuality(this.settings.graphicsQuality);

    const w = Math.max(1, mountEl.clientWidth || window.innerWidth);
    const h = Math.max(1, mountEl.clientHeight || window.innerHeight);
    this.renderer.setSize(w, h);
    mountEl.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x030405);
    this.cameraManager = new CameraManager(w / h);
    this.cameraManager.setSensitivity(this.settings.cameraSensitivity);

    this.bindEvents();
    void this.initializeSceneAsync();
  }

  private async initializeSceneAsync(): Promise<void> {
    try {
      this.callbacks.onStatusChange?.({
        ready: false,
        stageText: 'Generating procedural aerospace surfaces...',
        contextLost: false,
      });
      await nextAnimationFrame();
      if (this.disposed) return;

      const maxAniso = this.isSoftwareGl
        ? 1
        : Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
      this.textures = createProceduralTextures(maxAniso);

      this.callbacks.onStatusChange?.({
        ready: false,
        stageText: 'Building orbital environment & launch complex...',
        contextLost: false,
      });
      await nextAnimationFrame();
      if (this.disposed) return;

      this.env = buildSpaceEnvironment(this.scene, this.textures, this.isSoftwareGl);
      this.env.setQuality(this.settings.graphicsQuality);

      this.rocket = buildOrbitalDescentRocket(this.textures, this.isSoftwareGl);
      this.scene.add(this.rocket.boosterGroup);
      this.scene.add(this.rocket.upperStageGroup);
      this.scene.add(this.rocket.capsuleGroup);

      this.particles = new ParticleSystem(this.textures.particleSoftMap, this.isSoftwareGl ? 180 : 340);
      this.scene.add(this.particles.mesh);

      if (!this.isSoftwareGl) {
        this.initRoomEnvironment();
      }

      this.resetMissionVariables();
      this.phase = MissionPhase.MENU;
      this.cameraManager.selectDefaultForPhase(MissionPhase.MENU);
      this.syncMeshes(0);

      if (!this.isSoftwareGl) {
        this.renderer.compile(this.scene, this.cameraManager.camera);
      }

      this.initialized = true;
      this.lastNow = performance.now();
      this.callbacks.onStatusChange?.({
        ready: true,
        stageText: 'Systems nominal',
        contextLost: false,
      });
      this.emitTelemetry();
      this.scheduleNextTick();
    } catch (err) {
      if (this.disposed) return;
      this.callbacks.onWebGLError?.(
        err instanceof Error ? err.message : 'Failed to initialize 3D spaceflight scene.',
      );
    }
  }

  private initRoomEnvironment(): void {
    void import('three/addons/environments/RoomEnvironment.js')
      .then(({ RoomEnvironment }) => {
        if (this.disposed || this.contextLost) return;
        const pmrem = new THREE.PMREMGenerator(this.renderer);
        const room = new RoomEnvironment();
        const rt = pmrem.fromScene(room, 0.04);
        this.pmremEnvTex = rt.texture;
        this.scene.environment = this.pmremEnvTex;
        room.dispose();
        pmrem.dispose();
      })
      .catch(() => {
        // Non-fatal fallback: scene lights remain active even without PMREM env
      });
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('blur', this.handleWindowBlur);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.mountEl);
    }

    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', this.handlePointerDown);
    canvas.addEventListener('pointercancel', this.handlePointerUp);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    canvas.addEventListener('wheel', this.handleWheel, { passive: true });
    canvas.addEventListener('webglcontextlost', this.handleContextLost);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored);
  }

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
    this.stopLoop();
    this.clearInputs();
    if (
      this.phase !== MissionPhase.MENU &&
      this.phase !== MissionPhase.MISSION_COMPLETE &&
      this.phase !== MissionPhase.MISSION_FAILED
    ) {
      this.paused = true;
    }
    this.sound.updateContinuous(this.phase, 0, this.altM, 0, 0, true);
    this.callbacks.onStatusChange?.({
      ready: this.initialized,
      stageText: 'WebGL graphics context interrupted — waiting for restoration...',
      contextLost: true,
    });
    this.emitTelemetry();
  };

  private handleContextRestored = (): void => {
    if (this.disposed) return;
    this.contextLost = false;
    this.applyGraphicsQuality(this.settings.graphicsQuality);
    this.handleResize();
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.cameraManager.camera);
    }
    this.lastNow = performance.now();
    this.callbacks.onStatusChange?.({
      ready: this.initialized,
      stageText: 'Graphics context restored',
      contextLost: false,
    });
    this.emitTelemetry();
    if (this.initialized && !document.hidden) {
      this.scheduleNextTick();
    }
  };

  private handleWindowBlur = (): void => {
    this.clearInputs();
    this.cameraManager.onPointerUp();
  };

  private handleVisibilityChange = (): void => {
    if (document.hidden) {
      this.stopLoop();
      this.clearInputs();
      this.cameraManager.onPointerUp();
      if (
        this.phase !== MissionPhase.MENU &&
        this.phase !== MissionPhase.MISSION_COMPLETE &&
        this.phase !== MissionPhase.MISSION_FAILED
      ) {
        this.paused = true;
      }
      this.sound.updateContinuous(this.phase, 0, this.altM, 0, 0, true);
      this.emitTelemetry();
    } else if (!this.disposed && !this.contextLost && this.initialized) {
      this.lastNow = performance.now();
      this.scheduleNextTick();
    }
  };

  private handleResize = (): void => {
    if (this.disposed) return;
    const w = Math.max(1, this.mountEl.clientWidth || window.innerWidth);
    const h = Math.max(1, this.mountEl.clientHeight || window.innerHeight);
    this.applyGraphicsQuality(this.settings.graphicsQuality);
    this.cameraManager.setAspect(w / h);
    this.renderer.setSize(w, h);
  };

  private handlePointerDown = (e: PointerEvent): void => {
    this.sound.unlock();
    this.cameraManager.onPointerDown(e.clientX, e.clientY);
  };

  private handlePointerMove = (e: PointerEvent): void => {
    this.cameraManager.onPointerMove(e.clientX, e.clientY);
  };

  private handlePointerUp = (): void => {
    this.cameraManager.onPointerUp();
  };

  private handleWheel = (e: WheelEvent): void => {
    this.cameraManager.onWheel(e.deltaY);
  };

  public clearInputs(): void {
    this.input.throttleUp = false;
    this.input.throttleDown = false;
    this.input.steerLeft = false;
    this.input.steerRight = false;
    this.input.actionJustPressed = false;
  }

  public applySettings(settings: GameSettings): void {
    const diagChanged = this.settings.showDiagnostics !== settings.showDiagnostics;
    this.settings = { ...settings };
    this.sound.updateSettings(this.settings);
    this.cameraManager.setSensitivity(this.settings.cameraSensitivity);
    this.applyGraphicsQuality(this.settings.graphicsQuality);
    this.env?.setQuality(this.settings.graphicsQuality);
    if (diagChanged) {
      this.emitTelemetry();
    }
  }

  private applyGraphicsQuality(quality: GameSettings['graphicsQuality']): void {
    const rawDpr = window.devicePixelRatio || 1;
    let targetDpr = 1;
    if (this.isSoftwareGl) {
      targetDpr = quality === 'high' ? 0.75 : quality === 'balanced' ? 0.65 : 0.55;
    } else {
      const maxDpr = quality === 'high' ? 2 : quality === 'balanced' ? 1.5 : 1;
      targetDpr = Math.min(rawDpr, maxDpr);
    }
    this.lastKnownDpr = targetDpr;
    this.renderer.setPixelRatio(targetDpr);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && quality !== 'performance';
  }

  public setHeldInput(partial: Partial<InputState>): void {
    Object.assign(this.input, partial);
  }

  public triggerContextAction(): void {
    if (!this.initialized || this.paused) return;
    this.sound.unlock();
    this.input.actionJustPressed = true;
  }

  public setThrottleDirect(pct: number): void {
    if (!Number.isFinite(pct)) return;
    this.throttle = THREE.MathUtils.clamp(pct / 100, 0, 1);
  }

  public cycleCamera(): CameraMode {
    this.sound.playUiClick();
    const mode = this.cameraManager.cycleMode();
    this.emitTelemetry();
    return mode;
  }

  public setCameraMode(mode: CameraMode): void {
    this.sound.playUiClick();
    this.cameraManager.setMode(mode, true);
    this.emitTelemetry();
  }

  public togglePause(): void {
    if (
      !this.initialized ||
      this.phase === MissionPhase.MENU ||
      this.phase === MissionPhase.MISSION_COMPLETE ||
      this.phase === MissionPhase.MISSION_FAILED
    ) {
      return;
    }
    this.paused = !this.paused;
    this.clearInputs();
    this.sound.playUiClick();
    this.emitTelemetry();
  }

  public setPaused(val: boolean): void {
    this.paused = val;
    if (val) this.clearInputs();
    this.emitTelemetry();
  }

  public toggleCameraReplay(): void {
    this.sound.playUiClick();
    this.cameraReplayActive = !this.cameraReplayActive;
    this.emitTelemetry();
  }

  public resetToMenu(): void {
    if (!this.initialized) return;
    this.phase = MissionPhase.MENU;
    this.paused = false;
    this.cameraReplayActive = false;
    this.clearInputs();
    this.resetMissionVariables();
    this.cameraManager.selectDefaultForPhase(MissionPhase.MENU);
    this.syncMeshes(0);
    this.emitTelemetry();
  }

  public startMission(): void {
    if (!this.initialized) return;
    this.sound.unlock();
    this.sound.playUiClick();
    this.clearInputs();
    this.resetMissionVariables();
    this.phase = MissionPhase.PRE_LAUNCH;
    this.paused = false;
    this.cameraReplayActive = false;
    this.cameraManager.selectDefaultForPhase(MissionPhase.PRE_LAUNCH);
    this.syncMeshes(0);
    this.emitTelemetry();
  }

  public retryBoosterRecovery(): void {
    if (!this.initialized) return;
    this.sound.playUiClick();
    this.clearInputs();
    this.paused = false;
    this.cameraReplayActive = false;
    this.particles?.clear();
    this.setupBoosterRecoveryState();
    this.phase = MissionPhase.BOOSTER_RECOVERY;
    this.cameraManager.selectDefaultForPhase(MissionPhase.BOOSTER_RECOVERY);
    this.syncMeshes(0);
    this.setAlert('BOOSTER RECOVERY RE-INITIALIZED — GUIDE TO LZ-01', 3.5);
    this.emitTelemetry();
  }

  public skipFailedBoosterToOrbit(): void {
    if (!this.initialized) return;
    this.sound.playUiClick();
    this.clearInputs();
    this.boosterFailedCanRetry = false;
    this.boosterPostTouchdownTimer = -1;
    this.enterUpperStageFlight();
    this.syncMeshes(0);
    this.emitTelemetry();
  }

  public retryCapsuleDescent(): void {
    if (!this.initialized) return;
    this.sound.playUiClick();
    this.clearInputs();
    this.paused = false;
    this.cameraReplayActive = false;
    this.particles?.clear();

    // Reset all attempt-specific capsule metrics and flight state
    this.failureReason = null;
    this.capsuleOutcome = 'PENDING';
    this.capsuleDistanceM = 0;
    this.capsuleTouchdownSpeedMs = 0;
    this.capsuleHorizontalSpeedMs = 0;
    this.capsuleTiltDeg = 0;
    this.parachuteTimingScore = 0;
    this.parachuteState = 'ARMED';
    this.parachuteOpenFactor = 0;
    this.heatIntensity = 0;
    this.steerCmd = 0;
    this.prevPitchDeg = 0;

    this.posX = -190;
    this.altM = 5200;
    this.vx = -10;
    this.vy = -105;
    this.pitchDeg = 0;
    this.phase = MissionPhase.PARACHUTE;
    this.phaseTimer = 0;

    if (this.rocket) {
      this.rocket.boosterGroup.visible = false;
      this.rocket.upperStageGroup.visible = false;
      this.rocket.capsuleGroup.visible = true;
      this.rocket.setParachuteOpen(0, this.simTime);
      this.rocket.setReentryHeat(0, this.simTime);
    }

    this.cameraManager.selectDefaultForPhase(MissionPhase.PARACHUTE);
    this.syncMeshes(0);
    this.setAlert('DESCENT APPROACH RE-INITIALIZED — DEPLOY PARACHUTE [SPACE]', 4.0);
    this.emitTelemetry();
  }

  private resetMissionVariables(): void {
    this.countdownSec = 10.0;
    this.lastCountdownInt = 10;
    this.missionTimeSec = 0;
    this.phaseTimer = 0;
    this.boosterPostTouchdownTimer = -1;
    this.armRetract = 0;

    this.posX = PAD_X;
    this.altM = 0;
    this.vx = 0;
    this.vy = 0;
    this.pitchDeg = 0;
    this.prevPitchDeg = 0;
    this.throttle = 0;
    this.fuelPct = 100;
    this.legsDeployedFactor = 0;
    this.legsCommanded = false;
    this.gridFinFactor = 0;
    this.steerCmd = 0;

    this.parachuteState = 'STOWED';
    this.parachuteOpenFactor = 0;
    this.heatIntensity = 0;

    this.maxAltitudeKm = 0;
    this.maxVelocityMs = 0;
    this.separationTimingScore = 0;
    this.boosterOutcome = 'PENDING';
    this.boosterDistanceM = 0;
    this.boosterTouchdownSpeedMs = 0;
    this.boosterFuelRemainingPct = 0;
    this.boosterFailedCanRetry = false;
    this.upperStageFuelRemainingPct = 0;
    this.parachuteTimingScore = 0;
    this.capsuleOutcome = 'PENDING';
    this.capsuleDistanceM = 0;
    this.capsuleTouchdownSpeedMs = 0;
    this.capsuleHorizontalSpeedMs = 0;
    this.capsuleTiltDeg = 0;
    this.failureReason = null;
    this.alertBanner = null;
    this.alertTimer = 0;

    if (this.rocket) {
      this.rocket.boosterGroup.visible = true;
      this.rocket.upperStageGroup.visible = true;
      this.rocket.capsuleGroup.visible = true;
      this.rocket.setLegsDeployed(0);
      this.rocket.setGridFinSteer(0, 0);
      this.rocket.setBoosterThrust(0, 0);
      this.rocket.setUpperThrust(0, 0);
      this.rocket.setRcsSteer(0, false, 0);
      this.rocket.setReentryHeat(0, 0);
      this.rocket.setParachuteOpen(0, 0);
    }
    this.particles?.clear();
  }

  private setAlert(msg: string, duration = 3.2): void {
    this.alertBanner = msg;
    this.alertTimer = duration;
  }

  private stopLoop(): void {
    if (this.frameId !== 0) {
      cancelAnimationFrame(this.frameId);
      this.frameId = 0;
    }
  }

  private scheduleNextTick(): void {
    if (this.disposed || this.contextLost || !this.initialized || document.hidden || this.frameId !== 0) {
      return;
    }
    this.frameId = requestAnimationFrame(this.tick);
  }

  private tick = (now: number): void => {
    this.frameId = 0;
    if (this.disposed || this.contextLost || !this.initialized || document.hidden) return;

    const currentNow = Number.isFinite(now) ? now : performance.now();
    const rawDt = this.lastNow > 0 ? (currentNow - this.lastNow) / 1000 : 1 / 60;
    this.lastNow = currentNow;
    const frameDt = Math.min(Math.max(rawDt, 0.001), MAX_FRAME_DT);

    // Update rolling measured FPS & frame-time
    this.fpsAccumTime += Math.max(rawDt, 0.0001);
    this.fpsAccumFrames += 1;
    if (this.fpsAccumTime >= 0.5) {
      this.measuredFps = Math.round(this.fpsAccumFrames / this.fpsAccumTime);
      this.measuredFrameTimeMs = Number(((this.fpsAccumTime * 1000) / this.fpsAccumFrames).toFixed(1));
      this.fpsAccumTime = 0;
      this.fpsAccumFrames = 0;
    }

    // Check runtime DPR changes without polling resize excessively
    if (!this.isSoftwareGl) {
      const targetMax =
        this.settings.graphicsQuality === 'high'
          ? 2
          : this.settings.graphicsQuality === 'balanced'
            ? 1.5
            : 1;
      const expectedDpr = Math.min(window.devicePixelRatio || 1, targetMax);
      if (Math.abs(expectedDpr - this.lastKnownDpr) > 0.05) {
        this.handleResize();
      }
    }

    if (!this.paused) {
      // Sub-step physics so 20 FPS, 60 FPS, and 144 FPS stay wall-clock synchronized & numerically stable
      let remaining = frameDt;
      while (remaining > 1e-5) {
        const subDt = Math.min(remaining, MAX_PHYSICS_STEP);
        this.simTime += subDt;
        this.stepSimulation(subDt);
        remaining -= subDt;
      }
      this.syncMeshes(frameDt);
    } else {
      this.syncMeshes(0);
    }

    this.sound.updateContinuous(
      this.phase,
      this.throttle,
      this.altM,
      Math.hypot(this.vx, this.vy),
      this.heatIntensity,
      this.paused,
    );

    this.cameraManager.update(
      frameDt,
      this.simTime,
      this.phase,
      this.activeCraftPos,
      this.altM,
      LZ01_X,
      RZ01_X,
      this.cameraReplayActive,
      this.paused,
    );

    if (this.particles && !this.paused) {
      this.particles.update(frameDt, this.cameraManager.camera.quaternion);
    }

    this.renderer.render(this.scene, this.cameraManager.camera);

    const isActiveFlight =
      !this.paused &&
      this.phase !== MissionPhase.MENU &&
      this.phase !== MissionPhase.MISSION_COMPLETE &&
      this.phase !== MissionPhase.MISSION_FAILED;

    if (isActiveFlight) {
      this.telemetryTimer += frameDt;
      if (this.telemetryTimer >= 0.065) {
        this.telemetryTimer = 0;
        this.emitTelemetry();
      }
    } else if (this.settings.showDiagnostics) {
      this.idleDiagTimer += frameDt;
      if (this.idleDiagTimer >= 0.5) {
        this.idleDiagTimer = 0;
        this.emitTelemetry();
      }
    }

    this.scheduleNextTick();
  };

  private stepSimulation(dt: number): void {
    const action = this.input.actionJustPressed;
    this.input.actionJustPressed = false;
    this.prevPitchDeg = this.pitchDeg;

    if (this.alertTimer > 0) {
      this.alertTimer -= dt;
      if (this.alertTimer <= 0) {
        this.alertBanner = null;
      }
    }

    const ctrlSens = this.settings.controlSensitivity;
    const steerInput = (this.input.steerRight ? 1 : 0) - (this.input.steerLeft ? 1 : 0);
    this.steerCmd = THREE.MathUtils.damp(this.steerCmd, steerInput, 10, dt);

    if (this.input.throttleUp) {
      this.throttle = THREE.MathUtils.clamp(this.throttle + dt * 0.75, 0, 1);
    }
    if (this.input.throttleDown) {
      this.throttle = THREE.MathUtils.clamp(this.throttle - dt * 0.75, 0, 1);
    }

    switch (this.phase) {
      case MissionPhase.MENU: {
        if (this.particles && Math.random() < dt * 4) {
          this.particles.spawn(
            (Math.random() - 0.5) * 1.4,
            10 + Math.random() * 6,
            (Math.random() - 0.5) * 1.4,
            1.4 + Math.random() * 1.5,
            0.5 + Math.random() * 0.8,
            (Math.random() - 0.5) * 0.8,
            0.9,
            3.2,
            2.4,
            0x9fb0c2,
          );
        }
        break;
      }

      case MissionPhase.PRE_LAUNCH: {
        if (action) {
          this.phase = MissionPhase.COUNTDOWN;
          this.countdownSec = 10.0;
          this.lastCountdownInt = 10;
          this.sound.playCountdownBeep(false);
          this.setAlert('TERMINAL COUNTDOWN INITIATED', 3.0);
          this.emitTelemetry();
        }
        break;
      }

      case MissionPhase.COUNTDOWN: {
        this.countdownSec -= dt;
        const ceilSec = Math.ceil(this.countdownSec);
        if (ceilSec < this.lastCountdownInt && ceilSec > 0) {
          this.lastCountdownInt = ceilSec;
          this.sound.playCountdownBeep(false);
        }

        if (this.countdownSec < 3.5) {
          this.armRetract = THREE.MathUtils.clamp((3.5 - this.countdownSec) / 2.6, 0, 1);
        }

        if (this.countdownSec < 1.6) {
          this.throttle = THREE.MathUtils.clamp(((1.6 - this.countdownSec) / 1.6) * 0.45, 0, 0.45);
          this.spawnPadDelugeSmoke(dt, 18);
        }

        if (this.countdownSec <= 0) {
          this.countdownSec = 0;
          this.phase = MissionPhase.IGNITION;
          this.phaseTimer = 0;
          this.throttle = 1.0;
          this.sound.playCountdownBeep(true);
          this.sound.playIgnitionBurst();
          this.setAlert('MAIN ENGINE IGNITION — ALL ENGINES NOMINAL', 3.0);
          this.cameraManager.selectDefaultForPhase(MissionPhase.IGNITION);
          this.emitTelemetry();
        }
        break;
      }

      case MissionPhase.IGNITION: {
        this.phaseTimer += dt;
        this.armRetract = 1;
        this.throttle = 1.0;
        this.cameraManager.addShake(0.45);
        this.spawnPadDelugeSmoke(dt, 38);

        if (this.phaseTimer >= 1.55) {
          this.phase = MissionPhase.ASCENT;
          this.phaseTimer = 0;
          this.vy = 12;
          this.cameraManager.selectDefaultForPhase(MissionPhase.ASCENT);
          this.setAlert('LIFTOFF — CLEARING LAUNCH TOWER', 3.2);
          this.emitTelemetry();
        }
        break;
      }

      case MissionPhase.ASCENT: {
        this.missionTimeSec += dt;
        this.phaseTimer += dt;

        this.pitchDeg = THREE.MathUtils.clamp(
          this.pitchDeg + this.steerCmd * 26 * ctrlSens * dt,
          -25,
          48,
        );

        if (this.fuelPct > 23) {
          const burnRate = this.throttle * 2.0;
          this.fuelPct = Math.max(23, this.fuelPct - burnRate * dt);
        } else {
          this.throttle = 0;
        }

        const pitchRad = THREE.MathUtils.degToRad(this.pitchDeg);
        const thrustAccel = this.fuelPct > 23 ? this.throttle * 44.0 : 0;
        const speed = Math.hypot(this.vx, this.vy);
        const airDensity = Math.exp(-this.altM / 22000);
        const drag = 0.00009 * airDensity * speed;

        const ax = Math.sin(pitchRad) * thrustAccel - this.vx * drag;
        const ay = Math.cos(pitchRad) * thrustAccel - 9.81 - this.vy * drag;

        this.vx = THREE.MathUtils.clamp(this.vx + ax * dt, -800, 1200);
        this.vy = THREE.MathUtils.clamp(this.vy + ay * dt, -250, 1800);

        const climbScale = 1 + THREE.MathUtils.smoothstep(this.altM, 1200, 12000) * 2.5;
        this.posX += this.vx * dt * 0.28;
        this.altM = Math.max(0, this.altM + this.vy * dt * climbScale);

        if (this.altM < 300) {
          this.cameraManager.addShake(0.28 * this.throttle);
          this.spawnPadDelugeSmoke(dt, 24);
        } else if (this.altM < 22000 && this.throttle > 0.1) {
          this.spawnExhaustTrail(this.posX, altToVisualY(this.altM), this.pitchDeg, dt, 18);
        }

        const sepCheck = evaluateStageSeparationTrigger(this.altM, this.fuelPct, action);
        if (sepCheck.shouldSeparate) {
          this.separationTimingScore = sepCheck.score;
          this.triggerStageSeparation();
        }
        break;
      }

      case MissionPhase.STAGE_SEPARATION: {
        this.missionTimeSec += dt;
        this.phaseTimer += dt;

        this.detachedUpperVel.y += 28 * dt;
        this.detachedUpperPos.addScaledVector(this.detachedUpperVel, dt);

        this.altM += this.vy * dt;
        this.posX += this.vx * dt * 0.25;
        this.pitchDeg = THREE.MathUtils.damp(this.pitchDeg, 0, 3.5, dt);

        if (this.phaseTimer >= 2.3) {
          this.setupBoosterRecoveryState();
          this.phase = MissionPhase.BOOSTER_RECOVERY;
          this.cameraManager.selectDefaultForPhase(MissionPhase.BOOSTER_RECOVERY);
          this.setAlert('BOOSTER DESCENT ACTIVE — STEER TO LZ-01 & MANAGE THROTTLE', 4.5);
          this.emitTelemetry();
        }
        break;
      }

      case MissionPhase.BOOSTER_RECOVERY: {
        this.missionTimeSec += dt;
        this.phaseTimer += dt;

        if (this.boosterFailedCanRetry) {
          break;
        }

        if (this.boosterPostTouchdownTimer >= 0) {
          this.boosterPostTouchdownTimer += dt;
          if (this.boosterPostTouchdownTimer >= 2.4) {
            this.boosterPostTouchdownTimer = -1;
            this.enterUpperStageFlight();
            this.emitTelemetry();
          }
          break;
        }

        if (action && !this.legsCommanded) {
          this.legsCommanded = true;
          this.sound.playUiClick();
          this.setAlert('LANDING LEGS DEPLOYED', 2.0);
        }

        const wantLegs = this.legsCommanded || this.altM < 600;
        this.legsDeployedFactor = THREE.MathUtils.damp(
          this.legsDeployedFactor,
          wantLegs ? 1 : 0,
          3.4,
          dt,
        );
        this.gridFinFactor = THREE.MathUtils.damp(this.gridFinFactor, 1, 4.0, dt);

        const targetTilt = this.steerCmd * 28 * ctrlSens;
        this.pitchDeg = THREE.MathUtils.damp(this.pitchDeg, targetTilt, 5.2, dt);

        if (this.fuelPct > 0.2 && this.throttle > 0.01) {
          this.fuelPct = Math.max(0, this.fuelPct - this.throttle * 1.65 * dt);
        } else if (this.fuelPct <= 0.2) {
          this.throttle = 0;
        }

        const pitchRad = THREE.MathUtils.degToRad(this.pitchDeg);
        const engineAccel = this.fuelPct > 0.2 ? this.throttle * 31.0 : 0;

        const airDensity = THREE.MathUtils.clamp(1 - this.altM / 18000, 0.15, 1);
        const aeroGlideAx = Math.sin(pitchRad) * 28 * airDensity;
        const thrustAx = Math.sin(pitchRad) * engineAccel;
        const thrustAy = Math.cos(pitchRad) * engineAccel;

        const dragY = -this.vy * Math.abs(this.vy) * 0.0012 * airDensity;
        const dragX = -this.vx * (0.45 + 0.35 * airDensity);

        this.vx = THREE.MathUtils.clamp(this.vx + (aeroGlideAx + thrustAx + dragX) * dt, -140, 140);
        this.vy = THREE.MathUtils.clamp(this.vy + (thrustAy - 9.81 + dragY) * dt, -260, 120);

        const descentStepScale = this.altM > 1200 ? 3.2 : 1.0;
        this.posX += this.vx * dt;
        this.altM += this.vy * dt * descentStepScale;

        if (this.throttle > 0.05) {
          this.spawnExhaustTrail(this.posX, altToVisualY(this.altM), this.pitchDeg, dt, 16);
          if (this.altM < 55) {
            this.spawnGroundDust(this.posX, dt, 24);
          }
        }

        if (this.altM <= 0) {
          this.altM = 0;
          const evalResult = evaluateBoosterTouchdown(this.posX, this.vy, this.vx, this.pitchDeg);
          this.boosterTouchdownSpeedMs = evalResult.verticalSpeedMs;
          this.boosterDistanceM = evalResult.distanceM;
          this.boosterFuelRemainingPct = this.fuelPct;
          this.boosterOutcome = evalResult.outcome;
          this.throttle = 0;
          this.vx = 0;
          this.vy = 0;

          if (evalResult.safe) {
            this.sound.playLandingConfirm(true);
            this.pitchDeg = 0;
            this.boosterPostTouchdownTimer = 0;
          } else {
            this.boosterFailedCanRetry = true;
            this.sound.playLandingConfirm(false);
            this.cameraManager.addShake(1.3);
            this.spawnGroundDust(this.posX, 0.35, 75);
          }
          this.setAlert(evalResult.alertMessage, evalResult.safe ? 3.0 : 5.0);
          this.emitTelemetry();
        }
        break;
      }

      case MissionPhase.UPPER_STAGE_FLIGHT: {
        this.missionTimeSec += dt;
        this.phaseTimer += dt;

        this.pitchDeg = THREE.MathUtils.clamp(
          this.pitchDeg + this.steerCmd * 24 * ctrlSens * dt,
          10,
          82,
        );

        if (this.fuelPct > 0.5) {
          this.fuelPct = Math.max(0, this.fuelPct - this.throttle * 2.4 * dt);
        } else {
          this.throttle = 0;
        }

        const pitchRad = THREE.MathUtils.degToRad(this.pitchDeg);
        const vacAccel = this.fuelPct > 0.5 ? this.throttle * 280 : 0;

        this.vx += Math.sin(pitchRad) * vacAccel * dt;
        this.vy += (Math.cos(pitchRad) * vacAccel - 4.2) * dt;

        this.posX += this.vx * dt * 0.012;
        this.altM = Math.max(0, this.altM + this.vy * dt * 2.3);

        if (this.altM >= UPPER_STAGE_SEP_ALT_M && action) {
          this.upperStageFuelRemainingPct = this.fuelPct;
          this.triggerCapsuleSeparation();
        } else if (this.fuelPct <= 0.5 && this.vy < -20) {
          if (this.altM >= 120000) {
            this.upperStageFuelRemainingPct = 0;
            this.triggerCapsuleSeparation();
          } else if (this.altM < 65000) {
            this.failureReason = 'Upper stage propellant exhausted prior to capsule separation altitude';
            this.phase = MissionPhase.MISSION_FAILED;
            this.phaseTimer = 0;
            this.sound.playLandingConfirm(false);
            this.cameraManager.selectDefaultForPhase(MissionPhase.MISSION_FAILED);
            this.setAlert('ORBITAL INSERTION FAILED — PROPELLANT DEPLETED', 5.0);
            this.emitTelemetry();
          }
        }
        break;
      }

      case MissionPhase.CAPSULE_SEPARATION: {
        this.missionTimeSec += dt;
        this.phaseTimer += dt;

        this.detachedUpperPos.addScaledVector(this.detachedUpperVel, dt);
        this.altM += this.vy * dt * 0.5;
        this.pitchDeg = THREE.MathUtils.damp(this.pitchDeg, 180, 2.8, dt);

        if (this.phaseTimer >= 2.6) {
          this.enterReentryPhase();
        }
        break;
      }

      case MissionPhase.REENTRY: {
        this.missionTimeSec += dt;
        this.phaseTimer += dt;

        const targetBank = 180 + this.steerCmd * 24 * ctrlSens;
        this.pitchDeg = THREE.MathUtils.damp(this.pitchDeg, targetBank, 4.5, dt);

        const airDensity = THREE.MathUtils.clamp(1 - this.altM / 105000, 0.04, 1);
        const dragDecel = Math.abs(this.vy) * 0.16 * airDensity;
        this.vy = Math.min(-115, this.vy + (dragDecel - 9.81) * dt);

        const bankOffset = this.pitchDeg - 180;
        this.vx = THREE.MathUtils.damp(this.vx, bankOffset * 3.8, 3.0, dt);

        const descentRateScale = this.altM > 14000 ? 6.0 : 1.8;
        this.posX += this.vx * dt;
        this.altM += this.vy * dt * descentRateScale;

        const heatCurve =
          THREE.MathUtils.smoothstep(this.altM, 14000, 32000) *
          (1 - THREE.MathUtils.smoothstep(this.altM, 75000, 110000));
        this.heatIntensity = THREE.MathUtils.damp(this.heatIntensity, heatCurve, 4.0, dt);
        if (this.heatIntensity > 0.2) {
          this.cameraManager.addShake(this.heatIntensity * 0.24);
        }

        if (this.altM <= 6500) {
          this.parachuteState = 'ARMED';
          this.phase = MissionPhase.PARACHUTE;
          this.phaseTimer = 0;
          this.heatIntensity = 0;
          this.cameraManager.selectDefaultForPhase(MissionPhase.PARACHUTE);
          this.setAlert('DESCENT PREP — DEPLOY MAIN PARACHUTE [SPACE]', 4.0);
          this.emitTelemetry();
        }
        break;
      }

      case MissionPhase.PARACHUTE: {
        this.missionTimeSec += dt;
        this.phaseTimer += dt;

        const targetSway = this.steerCmd * 15 * ctrlSens;
        this.pitchDeg = THREE.MathUtils.damp(this.pitchDeg, targetSway, 3.2, dt);

        if (this.parachuteState === 'ARMED' && action) {
          this.parachuteTimingScore = computeParachuteTimingScore(this.altM, false);
          this.parachuteState = 'DEPLOYING';
          this.sound.playParachuteDeploy();
          this.cameraManager.addShake(0.32);
          this.setAlert('MAIN 3-CANOPY PARACHUTE DEPLOYING', 3.0);
          this.emitTelemetry();
        }

        if (this.parachuteState === 'ARMED' && this.altM < 2200) {
          this.setAlert('CRITICAL ALTITUDE — DEPLOY PARACHUTE NOW [SPACE]!', 1.0);
        }

        if (this.parachuteState === 'DEPLOYING') {
          this.parachuteOpenFactor = THREE.MathUtils.damp(this.parachuteOpenFactor, 1, 2.6, dt);
          if (this.parachuteOpenFactor > 0.94) {
            this.parachuteOpenFactor = 1;
            this.parachuteState = 'DEPLOYED';
          }
        }

        const targetVy = this.parachuteState === 'ARMED' ? -92 : -8.5;
        this.vy = THREE.MathUtils.damp(this.vy, targetVy, this.parachuteState === 'ARMED' ? 0.6 : 2.3, dt);
        this.vx = THREE.MathUtils.damp(this.vx, this.steerCmd * 28 * ctrlSens, 3.4, dt);

        const descentScale = this.altM > 1400 ? 1.85 : 1.0;
        this.posX += this.vx * dt;
        this.altM += this.vy * dt * descentScale;

        if (this.altM <= 180) {
          this.phase = MissionPhase.LANDING;
          this.cameraManager.selectDefaultForPhase(MissionPhase.LANDING);
          this.emitTelemetry();
        }
        break;
      }

      case MissionPhase.LANDING: {
        this.missionTimeSec += dt;
        this.phaseTimer += dt;

        if (this.parachuteState === 'ARMED' && action) {
          this.parachuteTimingScore = computeParachuteTimingScore(this.altM, true);
          this.parachuteState = 'DEPLOYING';
          this.sound.playParachuteDeploy();
          this.cameraManager.addShake(0.28);
        }

        if (this.parachuteState === 'DEPLOYING') {
          this.parachuteOpenFactor = THREE.MathUtils.damp(this.parachuteOpenFactor, 1, 3.0, dt);
          if (this.parachuteOpenFactor > 0.94) {
            this.parachuteOpenFactor = 1;
            this.parachuteState = 'DEPLOYED';
          }
        }

        const chuteDeployed = this.parachuteState === 'DEPLOYING' || this.parachuteState === 'DEPLOYED';
        const targetVy = chuteDeployed ? -8.2 : -68;
        const targetPitch = chuteDeployed ? this.steerCmd * 10 * ctrlSens : this.steerCmd * 26 * ctrlSens;

        this.pitchDeg = THREE.MathUtils.damp(this.pitchDeg, targetPitch, 4.0, dt);
        this.vy = THREE.MathUtils.damp(this.vy, targetVy, chuteDeployed ? 3.5 : 0.7, dt);
        this.vx = THREE.MathUtils.damp(this.vx, this.steerCmd * 22 * ctrlSens, 3.5, dt);

        this.posX += this.vx * dt;
        this.altM += this.vy * dt;

        if (this.altM < 34) {
          this.spawnGroundDust(this.posX, dt, 18);
        }

        if (this.altM <= 0) {
          this.altM = 0;
          const evalResult = evaluateCapsuleTouchdown(
            this.posX,
            this.vy,
            this.vx,
            this.pitchDeg,
            chuteDeployed,
          );

          this.capsuleTouchdownSpeedMs = evalResult.verticalSpeedMs;
          this.capsuleHorizontalSpeedMs = evalResult.horizontalSpeedMs;
          this.capsuleDistanceM = evalResult.distanceM;
          this.capsuleTiltDeg = evalResult.tiltDeg;
          this.capsuleOutcome = evalResult.outcome;
          this.vx = 0;
          this.vy = 0;
          this.parachuteState = 'LANDED';
          this.phaseTimer = 0;

          if (evalResult.safe) {
            this.pitchDeg = 0;
            this.failureReason = null;
            this.sound.playLandingConfirm(true);
            this.phase = MissionPhase.MISSION_COMPLETE;
            this.cameraManager.selectDefaultForPhase(MissionPhase.MISSION_COMPLETE);
          } else {
            this.failureReason = evalResult.failureReason;
            this.sound.playLandingConfirm(false);
            this.cameraManager.addShake(1.4);
            this.spawnGroundDust(this.posX, 0.4, 80);
            this.phase = MissionPhase.MISSION_FAILED;
            this.cameraManager.selectDefaultForPhase(MissionPhase.MISSION_FAILED);
          }

          this.setAlert(evalResult.alertMessage, evalResult.safe ? 4.0 : 5.0);
          this.emitTelemetry();
        }
        break;
      }

      case MissionPhase.MISSION_COMPLETE:
      case MissionPhase.MISSION_FAILED: {
        this.parachuteOpenFactor = THREE.MathUtils.damp(this.parachuteOpenFactor, 0.08, 1.8, dt);
        break;
      }
    }

    this.maxAltitudeKm = Math.max(this.maxAltitudeKm, this.altM / 1000);
    this.maxVelocityMs = Math.max(this.maxVelocityMs, Math.hypot(this.vx, this.vy));
  }

  private triggerStageSeparation(): void {
    this.sound.playStageSeparation();
    this.cameraManager.addShake(0.5);
    this.phase = MissionPhase.STAGE_SEPARATION;
    this.phaseTimer = 0;
    this.throttle = 0;
    this.rocket?.setBoosterThrust(0, this.simTime);

    const vyVis = altToVisualY(this.altM);
    const rad = THREE.MathUtils.degToRad(this.pitchDeg);
    const sepX = this.posX + Math.sin(rad) * 14.0;
    const sepY = vyVis + Math.cos(rad) * 14.0;

    this.detachedUpperPos.set(sepX, sepY, 0);
    this.detachedUpperVel.set(Math.sin(rad) * 32, Math.cos(rad) * 38, 0);
    this.detachedUpperPitch = this.pitchDeg;

    this.cameraManager.selectDefaultForPhase(MissionPhase.STAGE_SEPARATION);
    this.setAlert(`MECO & STAGE SEPARATION — TIMING SCORE ${this.separationTimingScore}%`, 3.2);
    this.emitTelemetry();
  }

  private setupBoosterRecoveryState(): void {
    this.boosterFailedCanRetry = false;
    this.boosterPostTouchdownTimer = -1;
    this.boosterOutcome = 'PENDING';
    this.boosterDistanceM = 0;
    this.boosterTouchdownSpeedMs = 0;
    this.posX = 115;
    this.altM = 11500;
    this.vx = 22;
    this.vy = -125;
    this.pitchDeg = 0;
    this.prevPitchDeg = 0;
    this.steerCmd = 0;
    this.throttle = 0.0;
    this.fuelPct = Math.max(30, this.fuelPct);
    this.legsDeployedFactor = 0;
    this.legsCommanded = false;
    this.gridFinFactor = 1;
    if (this.rocket) {
      this.rocket.boosterGroup.visible = true;
      this.rocket.upperStageGroup.visible = false;
      this.rocket.capsuleGroup.visible = false;
    }
  }

  private enterUpperStageFlight(): void {
    this.phase = MissionPhase.UPPER_STAGE_FLIGHT;
    this.phaseTimer = 0;
    this.posX = 120;
    this.altM = 86000;
    this.vx = 1850;
    this.vy = 1150;
    this.pitchDeg = 58;
    this.prevPitchDeg = 58;
    this.steerCmd = 0;
    this.throttle = 0.8;
    this.fuelPct = 100;
    if (this.rocket) {
      this.rocket.boosterGroup.visible = false;
      this.rocket.upperStageGroup.visible = true;
      this.rocket.capsuleGroup.visible = true;
    }
    this.cameraManager.selectDefaultForPhase(MissionPhase.UPPER_STAGE_FLIGHT);
    this.setAlert('SPACE FLIGHT — REACH 155 KM FOR CAPSULE SEPARATION', 4.2);
  }

  private triggerCapsuleSeparation(): void {
    this.sound.playStageSeparation();
    this.phase = MissionPhase.CAPSULE_SEPARATION;
    this.phaseTimer = 0;
    this.throttle = 0;
    this.rocket?.setUpperThrust(0, this.simTime);

    const vyVis = altToVisualY(this.altM);
    const rad = THREE.MathUtils.degToRad(this.pitchDeg);
    this.detachedUpperPos.set(this.posX, vyVis, 0);
    this.detachedUpperVel.set(-Math.sin(rad) * 14, -Math.cos(rad) * 14, -4);
    this.detachedUpperPitch = this.pitchDeg;

    this.posX += Math.sin(rad) * 4.8;
    this.cameraManager.selectDefaultForPhase(MissionPhase.CAPSULE_SEPARATION);
    this.setAlert('EARTH APPROACH — ORIENTING HEATSHIELD FOR RE-ENTRY', 3.5);
    this.emitTelemetry();
  }

  private enterReentryPhase(): void {
    this.phase = MissionPhase.REENTRY;
    this.phaseTimer = 0;
    if (this.rocket) {
      this.rocket.upperStageGroup.visible = false;
      this.rocket.capsuleGroup.visible = true;
    }
    this.posX = -130;
    this.altM = 118000;
    this.vx = -22;
    this.vy = -1420;
    this.pitchDeg = 180;
    this.prevPitchDeg = 180;
    this.steerCmd = 0;
    this.cameraManager.selectDefaultForPhase(MissionPhase.REENTRY);
    this.setAlert('ATMOSPHERIC RE-ENTRY — STEER TOWARD RZ-01 (-240M)', 4.2);
    this.emitTelemetry();
  }

  private syncMeshes(envDt: number): void {
    if (!this.rocket || !this.env) return;

    const vyVis = altToVisualY(this.altM);
    const pitchRad = THREE.MathUtils.degToRad(this.pitchDeg);

    const stackAttached =
      this.phase === MissionPhase.MENU ||
      this.phase === MissionPhase.PRE_LAUNCH ||
      this.phase === MissionPhase.COUNTDOWN ||
      this.phase === MissionPhase.IGNITION ||
      this.phase === MissionPhase.ASCENT;

    if (stackAttached) {
      this.rocket.boosterGroup.visible = true;
      this.rocket.upperStageGroup.visible = true;
      this.rocket.capsuleGroup.visible = true;

      const vibX = this.phase === MissionPhase.IGNITION && !this.paused ? (Math.random() - 0.5) * 0.08 : 0;
      const vibZ = this.phase === MissionPhase.IGNITION && !this.paused ? (Math.random() - 0.5) * 0.08 : 0;

      this.rocket.boosterGroup.position.set(this.posX + vibX, vyVis, vibZ);
      this.rocket.boosterGroup.rotation.set(0, 0, -pitchRad);

      const sinP = Math.sin(pitchRad);
      const cosP = Math.cos(pitchRad);

      this.rocket.upperStageGroup.position.set(
        this.posX + vibX + sinP * 14.0,
        vyVis + cosP * 14.0,
        vibZ,
      );
      this.rocket.upperStageGroup.rotation.set(0, 0, -pitchRad);

      this.rocket.capsuleGroup.position.set(
        this.posX + vibX + sinP * 18.88,
        vyVis + cosP * 18.88,
        vibZ,
      );
      this.rocket.capsuleGroup.rotation.set(0, 0, -pitchRad);

      this.rocket.setBoosterThrust(this.throttle, this.simTime);
      this.rocket.setUpperThrust(0, this.simTime);
      this.rocket.setRcsSteer(0, false, this.simTime);
      this.activeCraftPos.set(this.posX, vyVis, 0);
    } else if (this.phase === MissionPhase.STAGE_SEPARATION) {
      this.rocket.boosterGroup.visible = true;
      this.rocket.upperStageGroup.visible = true;
      this.rocket.capsuleGroup.visible = true;

      this.rocket.boosterGroup.position.set(this.posX, vyVis, 0);
      this.rocket.boosterGroup.rotation.set(0, 0, -pitchRad);

      const uRad = THREE.MathUtils.degToRad(this.detachedUpperPitch);
      this.rocket.upperStageGroup.position.copy(this.detachedUpperPos);
      this.rocket.upperStageGroup.rotation.set(0, 0, -uRad);

      this.rocket.capsuleGroup.position.set(
        this.detachedUpperPos.x + Math.sin(uRad) * 4.88,
        this.detachedUpperPos.y + Math.cos(uRad) * 4.88,
        0,
      );
      this.rocket.capsuleGroup.rotation.set(0, 0, -uRad);

      this.rocket.setBoosterThrust(0, this.simTime);
      this.rocket.setUpperThrust(0.85, this.simTime);
      this.rocket.setRcsSteer(0, false, this.simTime);
      this.activeCraftPos.copy(this.detachedUpperPos);
    } else if (this.phase === MissionPhase.BOOSTER_RECOVERY) {
      this.rocket.boosterGroup.visible = true;
      this.rocket.upperStageGroup.visible = false;
      this.rocket.capsuleGroup.visible = false;

      const legGroundOffset = this.legsDeployedFactor * 1.15;
      this.rocket.boosterGroup.position.set(this.posX, vyVis + legGroundOffset, 0);
      this.rocket.boosterGroup.rotation.set(0, 0, -pitchRad);
      this.rocket.setLegsDeployed(this.legsDeployedFactor);
      this.rocket.setGridFinSteer(this.steerCmd, this.gridFinFactor);
      this.rocket.setBoosterThrust(this.throttle, this.simTime);
      this.rocket.setRcsSteer(this.steerCmd, this.altM > 5 && !this.boosterFailedCanRetry, this.simTime);
      this.activeCraftPos.set(this.posX, vyVis + legGroundOffset, 0);
    } else if (this.phase === MissionPhase.UPPER_STAGE_FLIGHT) {
      this.rocket.boosterGroup.visible = false;
      this.rocket.upperStageGroup.visible = true;
      this.rocket.capsuleGroup.visible = true;

      this.rocket.upperStageGroup.position.set(this.posX, vyVis, 0);
      this.rocket.upperStageGroup.rotation.set(0, 0, -pitchRad);

      this.rocket.capsuleGroup.position.set(
        this.posX + Math.sin(pitchRad) * 4.88,
        vyVis + Math.cos(pitchRad) * 4.88,
        0,
      );
      this.rocket.capsuleGroup.rotation.set(0, 0, -pitchRad);

      this.rocket.setUpperThrust(this.fuelPct > 0.5 ? this.throttle : 0, this.simTime);
      this.rocket.setRcsSteer(0, false, this.simTime);
      this.activeCraftPos.set(this.posX, vyVis, 0);
    } else if (this.phase === MissionPhase.CAPSULE_SEPARATION) {
      this.rocket.boosterGroup.visible = false;
      this.rocket.upperStageGroup.visible = true;
      this.rocket.capsuleGroup.visible = true;

      this.rocket.upperStageGroup.position.copy(this.detachedUpperPos);
      this.rocket.upperStageGroup.rotation.set(0, 0, -THREE.MathUtils.degToRad(this.detachedUpperPitch));
      this.rocket.setUpperThrust(0, this.simTime);

      this.rocket.capsuleGroup.position.set(this.posX, vyVis, 0);
      this.rocket.capsuleGroup.rotation.set(0, 0, -pitchRad);
      this.rocket.setRcsSteer(0, false, this.simTime);
      this.activeCraftPos.set(this.posX, vyVis, 0);
    } else {
      this.rocket.boosterGroup.visible = false;
      this.rocket.upperStageGroup.visible = false;
      this.rocket.capsuleGroup.visible = true;

      this.rocket.capsuleGroup.position.set(this.posX, vyVis + 0.14, 0);
      this.rocket.capsuleGroup.rotation.set(0, 0, -pitchRad);
      this.rocket.setReentryHeat(this.heatIntensity, this.simTime);
      this.rocket.setParachuteOpen(this.parachuteOpenFactor, this.simTime);
      this.rocket.setRcsSteer(
        this.steerCmd,
        this.phase === MissionPhase.REENTRY || this.phase === MissionPhase.PARACHUTE,
        this.simTime,
      );
      this.activeCraftPos.set(this.posX, vyVis, 0);
    }

    this.env.updateEnvironment(
      this.simTime,
      envDt,
      this.altM,
      this.activeCraftPos.y,
      this.activeCraftPos.x,
      this.armRetract,
      this.phase === MissionPhase.BOOSTER_RECOVERY,
      this.phase === MissionPhase.REENTRY ||
        this.phase === MissionPhase.PARACHUTE ||
        this.phase === MissionPhase.LANDING,
    );
  }

  private spawnPadDelugeSmoke(dt: number, rate: number): void {
    if (!this.particles) return;
    const count = Math.max(1, Math.floor(rate * dt * 2.2));
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = 7 + Math.random() * 14;
      this.particles.spawn(
        this.posX + (Math.random() - 0.5) * 1.5,
        0.5 + Math.random() * 1.2,
        (Math.random() - 0.5) * 1.5,
        Math.cos(angle) * spd,
        2.5 + Math.random() * 4.5,
        Math.sin(angle) * spd,
        2.2,
        8.5,
        1.8 + Math.random() * 1.2,
        Math.random() < 0.28 ? 0xd99b5e : 0xc6cbd1,
      );
    }
  }

  private spawnExhaustTrail(x: number, y: number, pitchDeg: number, dt: number, rate: number): void {
    if (!this.particles || Math.random() > dt * rate * 1.5) return;
    const rad = THREE.MathUtils.degToRad(pitchDeg);
    this.particles.spawn(
      x - Math.sin(rad) * 3.5 + (Math.random() - 0.5) * 0.6,
      y - Math.cos(rad) * 3.5,
      (Math.random() - 0.5) * 0.6,
      -Math.sin(rad) * 14 + (Math.random() - 0.5) * 4,
      -Math.cos(rad) * 14,
      (Math.random() - 0.5) * 4,
      1.6,
      6.4,
      1.2,
      0xadb6bf,
    );
  }

  private spawnGroundDust(x: number, dt: number, rate: number): void {
    if (!this.particles) return;
    const count = Math.max(1, Math.floor(rate * dt * 1.8));
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 5 + Math.random() * 11;
      this.particles.spawn(
        x + (Math.random() - 0.5) * 2,
        0.4,
        (Math.random() - 0.5) * 2,
        Math.cos(a) * spd,
        1.5 + Math.random() * 3,
        Math.sin(a) * spd,
        1.8,
        6.2,
        1.4,
        0x7b756c,
      );
    }
  }

  private computeMetrics(): MissionMetrics {
    return computeMissionMetrics({
      phase: this.phase,
      maxAltitudeKm: this.maxAltitudeKm,
      maxVelocityMs: this.maxVelocityMs,
      flightDurationSec: this.missionTimeSec,
      separationTimingScore: this.separationTimingScore,
      boosterOutcome: this.boosterOutcome,
      boosterDistanceM: this.boosterDistanceM,
      boosterTouchdownSpeedMs: this.boosterTouchdownSpeedMs,
      boosterFuelRemainingPct: this.boosterFuelRemainingPct,
      upperStageFuelRemainingPct: this.upperStageFuelRemainingPct,
      parachuteTimingScore: this.parachuteTimingScore,
      capsuleOutcome: this.capsuleOutcome,
      capsuleDistanceM: this.capsuleDistanceM,
      capsuleTouchdownSpeedMs: this.capsuleTouchdownSpeedMs,
      capsuleHorizontalSpeedMs: this.capsuleHorizontalSpeedMs,
      capsuleTiltDeg: this.capsuleTiltDeg,
      failureReason: this.failureReason,
    });
  }

  private getActionPrompt(): ActionPrompt | null {
    switch (this.phase) {
      case MissionPhase.PRE_LAUNCH:
        return { label: 'READY FOR LAUNCH', keyHint: 'SPACE', tone: 'amber', urgent: true };
      case MissionPhase.ASCENT:
        if (this.altM >= 32000) {
          return { label: 'INITIATE STAGE SEPARATION', keyHint: 'SPACE', tone: 'amber', urgent: true };
        }
        return null;
      case MissionPhase.BOOSTER_RECOVERY:
        if (!this.legsCommanded && this.altM > 600 && this.altM < 4500 && !this.boosterFailedCanRetry) {
          return { label: 'DEPLOY LANDING LEGS', keyHint: 'SPACE', tone: 'neutral' };
        }
        return null;
      case MissionPhase.UPPER_STAGE_FLIGHT:
        if (this.altM >= UPPER_STAGE_SEP_ALT_M) {
          return { label: 'SEPARATE CREW CAPSULE', keyHint: 'SPACE', tone: 'amber', urgent: true };
        }
        return null;
      case MissionPhase.PARACHUTE:
      case MissionPhase.LANDING:
        if (this.parachuteState === 'ARMED') {
          return { label: 'DEPLOY PARACHUTE', keyHint: 'SPACE', tone: 'amber', urgent: true };
        }
        return null;
      default:
        return null;
    }
  }

  private getEngineStatus(): EngineStatus {
    if (this.phase === MissionPhase.PRE_LAUNCH || this.phase === MissionPhase.MENU) return 'OFFLINE';
    if (this.phase === MissionPhase.COUNTDOWN) return this.countdownSec < 1.6 ? 'SPOOLING' : 'OFFLINE';
    if (this.phase === MissionPhase.IGNITION || this.phase === MissionPhase.ASCENT) {
      return this.throttle > 0.02 ? 'ACTIVE' : 'MECO';
    }
    if (this.phase === MissionPhase.STAGE_SEPARATION) return 'MECO';
    if (this.phase === MissionPhase.BOOSTER_RECOVERY) {
      return this.throttle > 0.02 ? 'LANDING BURN' : 'SHUTDOWN';
    }
    if (this.phase === MissionPhase.UPPER_STAGE_FLIGHT) {
      return this.throttle > 0.02 ? 'VACUUM BURN' : 'SHUTDOWN';
    }
    if (this.phase === MissionPhase.CAPSULE_SEPARATION || this.phase === MissionPhase.REENTRY) {
      return 'RCS ONLY';
    }
    return 'OFFLINE';
  }

  private getLandingStatus(dist: number): LandingZoneStatus {
    if (this.phase === MissionPhase.MISSION_COMPLETE) return 'SAFE TOUCHDOWN';
    if (this.phase === MissionPhase.MISSION_FAILED || this.boosterFailedCanRetry) return 'CRASH';
    if (this.phase === MissionPhase.BOOSTER_RECOVERY) {
      if (this.altM > 2500) return 'APPROACHING';
      return dist <= LZ01_BOUNDARY_M ? 'IN ZONE' : 'OUT OF ZONE';
    }
    if (
      this.phase === MissionPhase.REENTRY ||
      this.phase === MissionPhase.PARACHUTE ||
      this.phase === MissionPhase.LANDING
    ) {
      if (this.altM > 4000) return 'APPROACHING';
      return dist <= RZ01_BOUNDARY_M ? 'IN ZONE' : 'OUT OF ZONE';
    }
    return 'STANDBY';
  }

  private getTargetAndGuidance(): { targetX: number; hint: string; targetPitch: number } {
    switch (this.phase) {
      case MissionPhase.PRE_LAUNCH:
        return {
          targetX: PAD_X,
          hint: 'Systems nominal. Press READY FOR LAUNCH [SPACE] to begin T-10 sequence.',
          targetPitch: 0,
        };
      case MissionPhase.COUNTDOWN:
      case MissionPhase.IGNITION:
        return {
          targetX: PAD_X,
          hint: 'Automated launch sequence active.',
          targetPitch: 0,
        };
      case MissionPhase.ASCENT: {
        const idealPitch = THREE.MathUtils.clamp((this.altM / 35000) * 26, 0, 28);
        return {
          targetX: LZ01_X,
          hint:
            this.altM >= 32000
              ? 'Separation window open — press SPACE now.'
              : 'Steer with A/D along gravity turn. Watch for separation alert at 32 km.',
          targetPitch: idealPitch,
        };
      }
      case MissionPhase.BOOSTER_RECOVERY:
        return {
          targetX: LZ01_X,
          hint: `Steer A/D toward LZ-01 (+260m). Burn W/S to touch down under ${BOOSTER_MAX_VSPEED_MS} m/s inside boundary.`,
          targetPitch: 0,
        };
      case MissionPhase.UPPER_STAGE_FLIGHT:
        return {
          targetX: LZ01_X,
          hint: 'Climb past 152 km for capsule separation. Drag viewport to inspect Earth.',
          targetPitch: 60,
        };
      case MissionPhase.REENTRY:
        return {
          targetX: RZ01_X,
          hint: 'Peak atmospheric plasma heating. Steer A/D toward Recovery Zone RZ-01 (-240m).',
          targetPitch: 180,
        };
      case MissionPhase.PARACHUTE:
      case MissionPhase.LANDING:
        return {
          targetX: RZ01_X,
          hint:
            this.parachuteState === 'ARMED'
              ? 'Press SPACE to deploy main 3-canopy parachute before ground contact!'
              : 'Steer gently with A/D to land inside RZ-01 (-240m) boundary.',
          targetPitch: 0,
        };
      default:
        return {
          targetX: RZ01_X,
          hint: 'Mission telemetry nominal.',
          targetPitch: 0,
        };
    }
  }

  public getDiagnostics(): FrameDiagnostics {
    return {
      fps: this.measuredFps,
      frameTimeMs: this.measuredFrameTimeMs,
      isSoftwareGl: this.isSoftwareGl,
      dpr: this.lastKnownDpr,
      quality: this.settings.graphicsQuality,
    };
  }

  private emitTelemetry(): void {
    const stageMeta =
      MISSION_STAGE_ORDER.find((s) => s.phase === this.phase) ??
      (this.phase === MissionPhase.MISSION_FAILED
        ? MISSION_STAGE_ORDER[MISSION_STAGE_ORDER.length - 1]
        : MISSION_STAGE_ORDER[0]);

    const { targetX, hint, targetPitch } = this.getTargetAndGuidance();
    const distToTarget = Math.abs(this.posX - targetX);
    const accuracyPct = Math.round(THREE.MathUtils.clamp(100 - (distToTarget / 120) * 100, 0, 100));

    const normalizedTilt =
      this.phase === MissionPhase.REENTRY
        ? Math.abs(this.pitchDeg - 180)
        : Math.abs(this.pitchDeg - targetPitch);
    const angularDelta = Math.abs(this.pitchDeg - this.prevPitchDeg);
    const stabilityPct = Math.round(
      THREE.MathUtils.clamp(100 - normalizedTilt * 1.4 - angularDelta * 12, 12, 100),
    );

    const safeAlt = Number.isFinite(this.altM) ? Math.max(0, this.altM) : 0;
    const safeVel = Number.isFinite(this.vx) && Number.isFinite(this.vy) ? Math.hypot(this.vx, this.vy) : 0;

    this.callbacks.onTelemetry({
      phase: this.phase,
      stageCode: stageMeta.code,
      stageLabel: this.phase === MissionPhase.MISSION_FAILED ? 'Mission Failed' : stageMeta.label,
      countdownSec: Number.isFinite(this.countdownSec) ? Math.max(0, this.countdownSec) : 0,
      missionTimeSec: Number.isFinite(this.missionTimeSec) ? Math.max(0, this.missionTimeSec) : 0,
      altitudeM: safeAlt,
      velocityMs: safeVel,
      verticalSpeedMs: Number.isFinite(this.vy) ? this.vy : 0,
      horizontalSpeedMs: Number.isFinite(this.vx) ? Math.abs(this.vx) : 0,
      horizontalOffsetM: Number.isFinite(this.posX) ? this.posX : 0,
      targetOffsetM: targetX,
      distanceToTargetM: Number.isFinite(distToTarget) ? distToTarget : 0,
      fuelPct: Number.isFinite(this.fuelPct) ? THREE.MathUtils.clamp(this.fuelPct, 0, 100) : 0,
      throttlePct: Math.round(THREE.MathUtils.clamp(this.throttle, 0, 1) * 100),
      pitchDeg: Number.isFinite(this.pitchDeg) ? this.pitchDeg : 0,
      targetPitchDeg: targetPitch,
      stabilityPct,
      engineStatus: this.getEngineStatus(),
      landingStatus: this.getLandingStatus(distToTarget),
      heatIntensity: Number.isFinite(this.heatIntensity) ? THREE.MathUtils.clamp(this.heatIntensity, 0, 1) : 0,
      parachuteState: this.parachuteState,
      legsDeployed: this.legsDeployedFactor > 0.5,
      cameraMode: this.cameraManager.mode,
      actionPrompt: this.getActionPrompt(),
      alertBanner: this.alertBanner,
      guidanceHint: hint,
      landingAccuracyPct: accuracyPct,
      boosterOutcome: this.boosterOutcome,
      boosterFailedCanRetry: this.boosterFailedCanRetry,
      canRetryCapsuleLanding: this.phase === MissionPhase.MISSION_FAILED,
      paused: this.paused,
      cameraReplayActive: this.cameraReplayActive,
      diagnostics: this.getDiagnostics(),
      metrics: this.computeMetrics(),
    });
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.stopLoop();
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('blur', this.handleWindowBlur);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);

    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.handlePointerDown);
    canvas.removeEventListener('pointercancel', this.handlePointerUp);
    canvas.removeEventListener('wheel', this.handleWheel);
    canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.sound.dispose();
    this.particles?.dispose();
    this.rocket?.dispose();
    this.env?.dispose();
    this.textures?.dispose();
    this.pmremEnvTex?.dispose();
    this.renderer.dispose();
    if (canvas.parentNode === this.mountEl) {
      this.mountEl.removeChild(canvas);
    }
  }
}

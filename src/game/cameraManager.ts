import * as THREE from 'three';
import { CameraMode, MissionPhase } from './types';

const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();
const _offsetVec = new THREE.Vector3();

export const CAMERA_MODES_ORDERED: CameraMode[] = [
  CameraMode.MAIN_LAUNCH,
  CameraMode.ROCKET_FOLLOW,
  CameraMode.ROCKET_SIDE,
  CameraMode.BOOSTER_RECOVERY,
  CameraMode.BOOSTER_LANDING,
  CameraMode.ORBITAL_EARTH,
  CameraMode.CAPSULE_FOLLOW,
  CameraMode.REENTRY,
  CameraMode.CAPSULE_LANDING,
  CameraMode.FREE_CAMERA,
];

export class CameraManager {
  public readonly camera: THREE.PerspectiveCamera;
  public mode: CameraMode = CameraMode.MAIN_LAUNCH;
  public manualOverride = false;

  private yawOffset = 0.45;
  private pitchOffset = 0.22;
  private zoomDistance = 36;
  private isDragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private sensitivity = 1.0;

  private shakeIntensity = 0;
  private readonly currentLook = new THREE.Vector3(0, 11, 0);

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(48, aspect, 0.2, 60000);
    this.camera.position.set(24, 14, 34);
    this.camera.lookAt(this.currentLook);
  }

  public setSensitivity(sens: number): void {
    this.sensitivity = sens;
  }

  public setAspect(aspect: number): void {
    this.camera.aspect = Math.max(0.1, aspect);
    this.camera.updateProjectionMatrix();
  }

  public cycleMode(): CameraMode {
    const idx = CAMERA_MODES_ORDERED.indexOf(this.mode);
    const next = CAMERA_MODES_ORDERED[(idx + 1) % CAMERA_MODES_ORDERED.length];
    this.mode = next;
    this.manualOverride = true;
    return next;
  }

  public setMode(mode: CameraMode, isManual = false): void {
    this.mode = mode;
    this.manualOverride = isManual;
  }

  public selectDefaultForPhase(phase: MissionPhase): void {
    this.manualOverride = false;
    switch (phase) {
      case MissionPhase.MENU:
      case MissionPhase.PRE_LAUNCH:
      case MissionPhase.COUNTDOWN:
      case MissionPhase.IGNITION:
        this.mode = CameraMode.MAIN_LAUNCH;
        break;
      case MissionPhase.ASCENT:
        this.mode = CameraMode.ROCKET_FOLLOW;
        break;
      case MissionPhase.STAGE_SEPARATION:
        this.mode = CameraMode.ROCKET_SIDE;
        break;
      case MissionPhase.BOOSTER_RECOVERY:
        this.mode = CameraMode.BOOSTER_RECOVERY;
        break;
      case MissionPhase.UPPER_STAGE_FLIGHT:
      case MissionPhase.CAPSULE_SEPARATION:
        this.mode = CameraMode.ORBITAL_EARTH;
        break;
      case MissionPhase.REENTRY:
        this.mode = CameraMode.REENTRY;
        break;
      case MissionPhase.PARACHUTE:
        this.mode = CameraMode.CAPSULE_FOLLOW;
        break;
      case MissionPhase.LANDING:
      case MissionPhase.MISSION_COMPLETE:
      case MissionPhase.MISSION_FAILED:
        this.mode = CameraMode.CAPSULE_LANDING;
        break;
    }
  }

  public addShake(amount: number): void {
    this.shakeIntensity = Math.min(1.6, Math.max(this.shakeIntensity, amount));
  }

  public onPointerDown(x: number, y: number): void {
    this.isDragging = true;
    this.lastPointerX = x;
    this.lastPointerY = y;
  }

  public onPointerMove(x: number, y: number): void {
    if (!this.isDragging) return;
    const dx = x - this.lastPointerX;
    const dy = y - this.lastPointerY;
    this.lastPointerX = x;
    this.lastPointerY = y;

    const factor = 0.0055 * this.sensitivity;
    this.yawOffset -= dx * factor;
    this.pitchOffset = THREE.MathUtils.clamp(this.pitchOffset + dy * factor, -0.75, 1.15);
  }

  public onPointerUp(): void {
    this.isDragging = false;
  }

  public onWheel(deltaY: number): void {
    this.zoomDistance = THREE.MathUtils.clamp(this.zoomDistance + deltaY * 0.03, 12, 110);
  }

  public update(
    dt: number,
    time: number,
    phase: MissionPhase,
    activeCraftPos: THREE.Vector3,
    altitudeM: number,
    boosterLandX: number,
    capsuleLandX: number,
    replayActive: boolean,
    paused = false,
  ): void {
    if (!paused) {
      this.shakeIntensity = THREE.MathUtils.damp(this.shakeIntensity, 0, 7.5, dt);
    } else {
      this.shakeIntensity = 0;
    }

    let effectiveMode = this.mode;
    if (
      !this.manualOverride &&
      phase === MissionPhase.BOOSTER_RECOVERY &&
      altitudeM < 220
    ) {
      effectiveMode = CameraMode.BOOSTER_LANDING;
    }

    if (replayActive) {
      effectiveMode = CameraMode.FREE_CAMERA;
    }

    const cx = activeCraftPos.x;
    const cy = activeCraftPos.y;
    const cz = activeCraftPos.z;

    switch (effectiveMode) {
      case CameraMode.MAIN_LAUNCH: {
        if (phase === MissionPhase.MENU) {
          const orbitAngle = time * 0.075;
          _targetPos.set(
            Math.sin(orbitAngle) * 34,
            11 + Math.sin(time * 0.14) * 2.5,
            Math.cos(orbitAngle) * 34,
          );
          _targetLook.set(-1.5, 12.5, 0);
        } else if (phase === MissionPhase.IGNITION) {
          _targetPos.set(22, 6.5, 29);
          _targetLook.set(cx, cy + 10, cz);
        } else {
          _targetPos.set(26, Math.max(8, cy * 0.35 + 9), 34);
          _targetLook.set(cx, cy + 11, cz);
        }
        break;
      }

      case CameraMode.ROCKET_FOLLOW: {
        _targetPos.set(cx - 22, cy + 9, cz + 30);
        _targetLook.set(cx, cy + 10, cz);
        break;
      }

      case CameraMode.ROCKET_SIDE: {
        _targetPos.set(cx, cy + 11, cz + 40);
        _targetLook.set(cx, cy + 10, cz);
        break;
      }

      case CameraMode.BOOSTER_RECOVERY: {
        // Elevated chase camera aimed down so BOTH booster and LZ-01 ground plane stay clearly visible
        const pullBack = THREE.MathUtils.clamp(26 + altitudeM * 0.032, 26, 56);
        _targetPos.set(cx - 20, cy + 24, cz + pullBack);
        const lookBiasX = THREE.MathUtils.lerp(cx, boosterLandX, 0.25);
        _targetLook.set(lookBiasX, Math.max(0, cy - 12), cz);
        break;
      }

      case CameraMode.BOOSTER_LANDING: {
        // Angled elevated pad perspective showing full terrain horizon, LZ-01 boundary, and descending booster
        _targetPos.set(boosterLandX + 44, Math.max(14, cy * 0.28 + 12), 54);
        _targetLook.set(THREE.MathUtils.lerp(boosterLandX, cx, 0.55), Math.max(4, cy * 0.55), cz);
        break;
      }

      case CameraMode.ORBITAL_EARTH: {
        const dist = this.isDragging ? this.zoomDistance : 28;
        const yAngle = this.isDragging ? this.yawOffset : 0.65 + Math.sin(time * 0.12) * 0.15;
        const pAngle = this.isDragging ? this.pitchOffset : 0.26;
        _offsetVec.set(
          Math.sin(yAngle) * Math.cos(pAngle) * dist,
          Math.sin(pAngle) * dist,
          Math.cos(yAngle) * Math.cos(pAngle) * dist,
        );
        _targetPos.set(cx + _offsetVec.x, cy + 3 + _offsetVec.y, cz + _offsetVec.z);
        _targetLook.set(cx, cy + 2, cz);
        break;
      }

      case CameraMode.CAPSULE_FOLLOW: {
        // Elevated chase framing parachute + ground recovery zone below
        _targetPos.set(cx + 18, cy + 14, cz + 30);
        const lookBiasX = THREE.MathUtils.lerp(cx, capsuleLandX, 0.2);
        _targetLook.set(lookBiasX, Math.max(0, cy - 4), cz);
        break;
      }

      case CameraMode.REENTRY: {
        _targetPos.set(cx + 16, cy - 3.5, cz + 18);
        _targetLook.set(cx, cy + 1.5, cz);
        break;
      }

      case CameraMode.CAPSULE_LANDING: {
        const finished = phase === MissionPhase.MISSION_COMPLETE || phase === MissionPhase.MISSION_FAILED;
        const camY = finished ? 9.5 : Math.max(12, cy * 0.25 + 10);
        const dist = finished ? 24 : 46;
        const angle = replayActive ? time * 0.28 : 0.55;
        _targetPos.set(
          (finished ? cx : THREE.MathUtils.lerp(cx, capsuleLandX, 0.45)) + Math.sin(angle) * dist,
          camY,
          Math.cos(angle) * dist,
        );
        _targetLook.set(
          finished ? cx : THREE.MathUtils.lerp(cx, capsuleLandX, 0.35),
          finished ? cy + 2.5 : Math.max(2, cy * 0.5),
          cz,
        );
        break;
      }

      case CameraMode.FREE_CAMERA: {
        const yaw = replayActive && !this.isDragging ? time * 0.32 : this.yawOffset;
        const pitch = this.pitchOffset;
        const dist = this.zoomDistance;
        _offsetVec.set(
          Math.sin(yaw) * Math.cos(pitch) * dist,
          Math.sin(pitch) * dist,
          Math.cos(yaw) * Math.cos(pitch) * dist,
        );
        _targetPos.set(cx + _offsetVec.x, Math.max(2.2, cy + 4 + _offsetVec.y), cz + _offsetVec.z);
        _targetLook.set(cx, cy + 4, cz);
        break;
      }
    }

    const posLambda = phase === MissionPhase.MENU ? 2.5 : 5.8;
    const lookLambda = phase === MissionPhase.MENU ? 3.5 : 8.5;

    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _targetPos.x, posLambda, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _targetPos.y, posLambda, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _targetPos.z, posLambda, dt);

    this.currentLook.x = THREE.MathUtils.damp(this.currentLook.x, _targetLook.x, lookLambda, dt);
    this.currentLook.y = THREE.MathUtils.damp(this.currentLook.y, _targetLook.y, lookLambda, dt);
    this.currentLook.z = THREE.MathUtils.damp(this.currentLook.z, _targetLook.z, lookLambda, dt);

    if (this.shakeIntensity > 0.004) {
      const sx = (Math.random() - 0.5) * this.shakeIntensity * 0.9;
      const sy = (Math.random() - 0.5) * this.shakeIntensity * 0.9;
      this.camera.position.x += sx;
      this.camera.position.y += sy;
    }

    this.camera.lookAt(this.currentLook);
  }
}

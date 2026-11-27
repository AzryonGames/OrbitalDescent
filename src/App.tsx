import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHUD } from './components/GameHUD';
import { MainMenu } from './components/MainMenu';
import { MissionCompleteModal } from './components/MissionCompleteModal';
import { SettingsModal } from './components/SettingsModal';
import { isTextInputTarget } from './game/flightRules';
import { loadSettings, saveSettings } from './game/settings';
import type { OrbitalDescentSimulation } from './game/simulation';
import { CameraMode, GameSettings, InputState, MissionPhase, TelemetrySnapshot } from './game/types';

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const simRef = useRef<OrbitalDescentSimulation | null>(null);

  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [telemetry, setTelemetry] = useState<TelemetrySnapshot | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [menuModalOpen, setMenuModalOpen] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [initStatus, setInitStatus] = useState<{
    ready: boolean;
    stageText: string;
    contextLost: boolean;
  }>({
    ready: false,
    stageText: 'Initializing WebGL renderer...',
    contextLost: false,
  });

  // Refs to keep keyboard listeners bound once without phase-transition churn
  const telemetryRef = useRef<TelemetrySnapshot | null>(null);
  const settingsOpenRef = useRef(false);
  const menuModalOpenRef = useRef(false);
  const readyRef = useRef(false);
  telemetryRef.current = telemetry;
  settingsOpenRef.current = settingsOpen;
  menuModalOpenRef.current = menuModalOpen;
  readyRef.current = initStatus.ready;

  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    let cancelled = false;
    let activeSim: OrbitalDescentSimulation | null = null;

    void import('./game/simulation')
      .then(({ OrbitalDescentSimulation: SimClass }) => {
        if (cancelled || !canvasMountRef.current) return;
        const sim = new SimClass(canvasMountRef.current, loadSettings(), {
          onTelemetry: (snapshot) => {
            setTelemetry(snapshot);
          },
          onStatusChange: (status) => {
            setInitStatus(status);
          },
          onWebGLError: (msg) => {
            setWebglError(msg);
          },
        });
        activeSim = sim;
        simRef.current = sim;
      })
      .catch((err) => {
        if (cancelled) return;
        setWebglError(
          err instanceof Error ? err.message : 'Unable to initialize 3D WebGL graphics context.',
        );
      });

    return () => {
      cancelled = true;
      if (activeSim) {
        activeSim.dispose();
        activeSim = null;
      }
      simRef.current = null;
    };
  }, []);

  // Clear any held flight inputs when modals open or close
  useEffect(() => {
    simRef.current?.clearInputs();
  }, [settingsOpen, menuModalOpen]);

  const updateSettings = useCallback((next: GameSettings) => {
    setSettings(next);
    saveSettings(next);
    simRef.current?.applySettings(next);
  }, []);

  const toggleMute = useCallback(() => {
    setSettings((prev) => {
      const next = { ...prev, muted: !prev.muted };
      saveSettings(next);
      simRef.current?.applySettings(next);
      return next;
    });
  }, []);

  const toggleHud = useCallback(() => {
    setSettings((prev) => {
      const next = { ...prev, hudVisible: !prev.hudVisible };
      saveSettings(next);
      simRef.current?.applySettings(next);
      return next;
    });
  }, []);

  const toggleDiagnostics = useCallback(() => {
    setSettings((prev) => {
      const next = { ...prev, showDiagnostics: !prev.showDiagnostics };
      saveSettings(next);
      simRef.current?.applySettings(next);
      return next;
    });
  }, []);

  // Attach global keyboard handlers once so held keys never drop across phase changes
  useEffect(() => {
    const clearHeld = () => {
      simRef.current?.clearInputs();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const sim = simRef.current;
      if (!sim || !readyRef.current) return;

      const curTelemetry = telemetryRef.current;
      const isSettingsOpen = settingsOpenRef.current;
      const isMenuModalOpen = menuModalOpenRef.current;
      const modalBlocking = isSettingsOpen || isMenuModalOpen;
      const typingInField = isTextInputTarget(e.target);

      if (e.code === 'Escape' && !e.repeat) {
        if (isSettingsOpen) {
          e.preventDefault();
          setSettingsOpen(false);
          return;
        }
        if (isMenuModalOpen) {
          // Handled cleanly by MainMenu listener
          return;
        }
        if (!typingInField) {
          e.preventDefault();
          sim.togglePause();
        }
        return;
      }

      // Never trigger gameplay shortcuts when adjusting inputs or when modals are open
      if (typingInField || modalBlocking) {
        return;
      }

      if (!e.repeat) {
        if (e.code === 'Space') {
          e.preventDefault();
          if (curTelemetry?.phase === MissionPhase.MENU) {
            sim.startMission();
          } else {
            sim.triggerContextAction();
          }
          return;
        }
        if (e.code === 'Enter' && curTelemetry?.phase === MissionPhase.MENU) {
          e.preventDefault();
          sim.startMission();
          return;
        }
        if (e.code === 'KeyC' && curTelemetry && curTelemetry.phase !== MissionPhase.MENU) {
          sim.cycleCamera();
          return;
        }
        if (e.code === 'KeyM') {
          toggleMute();
          return;
        }
        if (e.code === 'KeyH') {
          toggleHud();
          return;
        }
        if (e.code === 'KeyF') {
          toggleDiagnostics();
          return;
        }
        if (e.code === 'KeyR' && curTelemetry && curTelemetry.phase !== MissionPhase.MENU) {
          if (curTelemetry.boosterFailedCanRetry) {
            sim.retryBoosterRecovery();
          } else {
            sim.startMission();
          }
          return;
        }
      }

      if (
        curTelemetry &&
        curTelemetry.phase !== MissionPhase.MENU &&
        !curTelemetry.paused &&
        curTelemetry.phase !== MissionPhase.MISSION_COMPLETE &&
        curTelemetry.phase !== MissionPhase.MISSION_FAILED
      ) {
        if (e.code === 'KeyW' || e.code === 'ArrowUp') {
          sim.setHeldInput({ throttleUp: true });
        } else if (e.code === 'KeyS' || e.code === 'ArrowDown') {
          sim.setHeldInput({ throttleDown: true });
        } else if (e.code === 'KeyA' || e.code === 'ArrowLeft') {
          sim.setHeldInput({ steerLeft: true });
        } else if (e.code === 'KeyD' || e.code === 'ArrowRight') {
          sim.setHeldInput({ steerRight: true });
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const sim = simRef.current;
      if (!sim) return;
      if (e.code === 'KeyW' || e.code === 'ArrowUp') {
        sim.setHeldInput({ throttleUp: false });
      } else if (e.code === 'KeyS' || e.code === 'ArrowDown') {
        sim.setHeldInput({ throttleDown: false });
      } else if (e.code === 'KeyA' || e.code === 'ArrowLeft') {
        sim.setHeldInput({ steerLeft: false });
      } else if (e.code === 'KeyD' || e.code === 'ArrowRight') {
        sim.setHeldInput({ steerRight: false });
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearHeld);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearHeld);
    };
  }, [toggleDiagnostics, toggleHud, toggleMute]);

  const handleHeldInput = useCallback((partial: Partial<InputState>) => {
    simRef.current?.setHeldInput(partial);
  }, []);

  if (webglError) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-[#030405] p-6 text-center">
        <div className="max-w-md rounded border border-[#252E36] bg-[#0B0F14] p-6">
          <div className="font-mono-tech text-xs tracking-widest text-[#C58F5C] uppercase">GRAPHICS ERROR</div>
          <h1 className="mt-2 font-display text-xl font-bold tracking-wider text-[#E9E7E1]">
            WebGL Context Unavailable
          </h1>
          <p className="mt-2 text-sm text-[#E9E7E1]/75">{webglError}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 rounded border border-[#C58F5C] bg-[#C58F5C] px-5 py-2.5 font-display text-xs font-semibold tracking-widest text-[#030405] hover:bg-[#d8a06b]"
          >
            RELOAD SIMULATOR
          </button>
        </div>
      </div>
    );
  }

  const phase = telemetry?.phase ?? MissionPhase.MENU;
  const isResultScreen = phase === MissionPhase.MISSION_COMPLETE || phase === MissionPhase.MISSION_FAILED;

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#030405]">
      {/* Isolated 3D WebGL Canvas Mount */}
      <div ref={canvasMountRef} className="va-canvas-surface fixed inset-0 h-full w-full" />

      {/* Main Menu */}
      {phase === MissionPhase.MENU && (
        <MainMenu
          settings={settings}
          ready={initStatus.ready}
          initStageText={initStatus.stageText}
          onStartMission={() => simRef.current?.startMission()}
          onOpenSettings={() => setSettingsOpen(true)}
          onToggleMute={toggleMute}
          onPlayClick={() => simRef.current?.sound.playUiClick()}
          onModalOpenChange={setMenuModalOpen}
        />
      )}

      {/* Active Gameplay HUD */}
      {telemetry && phase !== MissionPhase.MENU && !isResultScreen && (
        <GameHUD
          telemetry={telemetry}
          settings={settings}
          onAction={() => simRef.current?.triggerContextAction()}
          onCycleCamera={() => simRef.current?.cycleCamera()}
          onSelectCamera={(mode: CameraMode) => simRef.current?.setCameraMode(mode)}
          onToggleHud={toggleHud}
          onToggleMute={toggleMute}
          onTogglePause={() => simRef.current?.togglePause()}
          onRestart={() => simRef.current?.startMission()}
          onMainMenu={() => simRef.current?.resetToMenu()}
          onOpenSettings={() => setSettingsOpen(true)}
          onHeldInput={handleHeldInput}
          onSetThrottle={(pct) => simRef.current?.setThrottleDirect(pct)}
          onRetryBooster={() => simRef.current?.retryBoosterRecovery()}
          onSkipBooster={() => simRef.current?.skipFailedBoosterToOrbit()}
        />
      )}

      {/* Stage 11 Mission Complete / Failed Debrief */}
      {telemetry && isResultScreen && (
        <MissionCompleteModal
          failed={phase === MissionPhase.MISSION_FAILED}
          metrics={telemetry.metrics}
          cameraReplayActive={telemetry.cameraReplayActive}
          onReplayMission={() => simRef.current?.startMission()}
          onRetryDescent={() => simRef.current?.retryCapsuleDescent()}
          onMainMenu={() => simRef.current?.resetToMenu()}
          onToggleCameraReplay={() => simRef.current?.toggleCameraReplay()}
        />
      )}

      {/* Settings Modal */}
      {settingsOpen && (
        <SettingsModal
          settings={settings}
          onUpdate={updateSettings}
          onClose={() => {
            simRef.current?.sound.playUiClick();
            setSettingsOpen(false);
          }}
        />
      )}

      {/* Recoverable WebGL Context Lost Overlay */}
      {initStatus.contextLost && (
        <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#030405]/88 p-6 text-center">
          <div className="max-w-md rounded border border-[#C58F5C]/70 bg-[#0B0F14] p-6">
            <div className="font-mono-tech text-xs tracking-widest text-[#C58F5C] uppercase">
              GRAPHICS INTERRUPTED
            </div>
            <h2 className="mt-2 font-display text-lg font-bold tracking-wider text-[#E9E7E1]">
              Restoring 3D Viewport
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-[#E9E7E1]/75">
              {initStatus.stageText}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 rounded border border-[#C58F5C] bg-[#C58F5C] px-4 py-2 font-display text-xs font-semibold tracking-widest text-[#030405] hover:bg-[#d8a06b]"
            >
              RELOAD PAGE
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

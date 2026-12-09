import { useCallback, useEffect, useRef, useState } from 'react';
import { DialogueBox } from './components/DialogueBox';
import { GameOverlay } from './components/GameOverlay';
import { GameplayHud } from './components/HudBar';
import { MapEditorToolbar } from './components/MapEditorToolbar';
import { DEFAULT_LOADOUT, DEFAULT_WEAPON_LOADOUT, Loadout, WeaponLoadout } from './game/abilities';
import { hydratePersistedSprites, setActiveLevelAssetRefs } from './game/assets';
import { soundEngine } from './game/audio';
import { hydratePersistedCharacters, subscribeCharacters } from './game/charactersStore';
import { VIEWPORT_HEIGHT, VIEWPORT_WIDTH } from './game/constants';
import { GameEngine } from './game/engine';
import { hydratePersistedLevels, subscribeLevels } from './game/levelsStore';
import { HudSnapshot, InputState } from './game/types';

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  if (!engineRef.current) {
    engineRef.current = new GameEngine();
  }

  const inputRef = useRef<InputState>({
    keys: new Set<string>(),
    mouseX: VIEWPORT_WIDTH / 2,
    mouseY: VIEWPORT_HEIGHT / 2 - 120,
    mouseLeftDown: false,
    mouseRightDown: false,
  });

  const [weaponLoadout, setWeaponLoadout] = useState<WeaponLoadout>(() => [...DEFAULT_WEAPON_LOADOUT]);
  const [loadout, setLoadout] = useState<Loadout>(() => [...DEFAULT_LOADOUT]);
  const [selectedLevelIndex, setSelectedLevelIndex] = useState(0);
  const [hud, setHud] = useState<HudSnapshot>(() => engineRef.current!.getHudSnapshot());
  const [muted, setMuted] = useState(false);
  const [, setEditorTick] = useState(0);

  const syncHudNow = useCallback(() => {
    if (engineRef.current) {
      setHud(engineRef.current.getHudSnapshot());
    }
  }, []);

  useEffect(() => {
    engineRef.current?.setOnEditorMutate(() => {
      setEditorTick((t) => t + 1);
    });
    const unsubLevels = subscribeLevels(() => {
      if (engineRef.current) {
        setSelectedLevelIndex(engineRef.current.levelIndex);
      }
      setEditorTick((t) => t + 1);
    });
    const unsubCharacters = subscribeCharacters(() => {
      setEditorTick((t) => t + 1);
    });
    void hydratePersistedCharacters().then(() => {
      setEditorTick((t) => t + 1);
    });
    void hydratePersistedSprites().then(() => {
      if (engineRef.current) {
        setActiveLevelAssetRefs(engineRef.current.activeLevel.assets);
        setEditorTick((t) => t + 1);
      }
    });
    void hydratePersistedLevels().then(() => {
      engineRef.current?.syncFromLevelsStore();
      syncHudNow();
    });
    return () => {
      unsubLevels();
      unsubCharacters();
    };
  }, [syncHudNow]);

  const handleSelectLevel = useCallback(
    (idx: number) => {
      setSelectedLevelIndex(idx);
      engineRef.current?.selectLevel(idx);
      syncHudNow();
    },
    [syncHudNow]
  );

  const handleChangeWeaponLoadout = useCallback(
    (next: WeaponLoadout) => {
      setWeaponLoadout(next);
      engineRef.current?.setWeaponLoadout(next);
      syncHudNow();
    },
    [syncHudNow]
  );

  const handleChangeLoadout = useCallback(
    (next: Loadout) => {
      setLoadout(next);
      engineRef.current?.setLoadout(next);
      syncHudNow();
    },
    [syncHudNow]
  );

  const handleStartBriefing = useCallback(() => {
    if (weaponLoadout.filter(Boolean).length < 2) return;
    engineRef.current?.setWeaponLoadout(weaponLoadout);
    engineRef.current?.setLoadout(loadout);
    engineRef.current?.openBriefing();
    syncHudNow();
  }, [weaponLoadout, loadout, syncHudNow]);

  const handleDeployMission = useCallback(() => {
    if (weaponLoadout.filter(Boolean).length < 2) return;
    engineRef.current?.setWeaponLoadout(weaponLoadout);
    engineRef.current?.setLoadout(loadout);
    engineRef.current?.startNewGame();
    syncHudNow();
  }, [weaponLoadout, loadout, syncHudNow]);

  const handleTogglePause = useCallback(() => {
    engineRef.current?.togglePause();
    syncHudNow();
  }, [syncHudNow]);

  const handleRestart = useCallback(() => {
    if (weaponLoadout.filter(Boolean).length < 2) return;
    engineRef.current?.setWeaponLoadout(weaponLoadout);
    engineRef.current?.setLoadout(loadout);
    engineRef.current?.startNewGame(engineRef.current.isTestingCustomLevel);
    syncHudNow();
  }, [weaponLoadout, loadout, syncHudNow]);

  const handleNextLevel = useCallback(() => {
    engineRef.current?.advanceToNextLevel();
    if (engineRef.current) {
      setSelectedLevelIndex(engineRef.current.levelIndex);
    }
    syncHudNow();
  }, [syncHudNow]);

  const handleOpenLoadout = useCallback(() => {
    engineRef.current?.returnToLoadoutMenu();
    syncHudNow();
  }, [syncHudNow]);

  const handleReturnToMainMenu = useCallback(() => {
    engineRef.current?.returnToMainMenu();
    syncHudNow();
  }, [syncHudNow]);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      soundEngine.setMuted(next);
      return next;
    });
  }, []);

  const handleEnterDevMode = useCallback(() => {
    engineRef.current?.enterDevMode();
    syncHudNow();
  }, [syncHudNow]);

  const handleTestEditorLevel = useCallback(() => {
    if (weaponLoadout.filter(Boolean).length < 2) return;
    engineRef.current?.setWeaponLoadout(weaponLoadout);
    engineRef.current?.setLoadout(loadout);
    engineRef.current?.testEditorLevel();
    syncHudNow();
  }, [weaponLoadout, loadout, syncHudNow]);

  const handleAdvanceDialogue = useCallback(() => {
    engineRef.current?.advanceDialogue();
    syncHudNow();
  }, [syncHudNow]);

  const handleResolveChoice = useCallback(
    (choiceId: string) => {
      engineRef.current?.chooseDialogueOption(choiceId);
      syncHudNow();
    },
    [syncHudNow]
  );

  const handleTriggerInteract = useCallback(() => {
    engineRef.current?.triggerInteract();
    syncHudNow();
  }, [syncHudNow]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const engine = engineRef.current;
    if (!canvas || !engine) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const syncCanvasSize = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const aspect = rect.width / rect.height;
      const logicalH = aspect >= 1 ? VIEWPORT_HEIGHT : Math.round(VIEWPORT_WIDTH / aspect);
      const logicalW = aspect >= 1 ? Math.round(VIEWPORT_HEIGHT * aspect) : VIEWPORT_WIDTH;
      engine.setViewportSize(logicalW, logicalH);

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      ctx.setTransform(canvas.width / logicalW, 0, 0, canvas.height / logicalH, 0, 0);
    };

    syncCanvasSize();
    const resizeObserver = new ResizeObserver(syncCanvasSize);
    resizeObserver.observe(canvas);

    const updateMousePos = (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      inputRef.current.mouseX = ((clientX - rect.left) / rect.width) * engine.viewportWidth;
      inputRef.current.mouseY = ((clientY - rect.top) / rect.height) * engine.viewportHeight;
    };

    const onMouseMove = (e: MouseEvent) => {
      updateMousePos(e.clientX, e.clientY);
      if (engine.gameState === 'EDITOR') {
        engine.onEditorMouseMove(inputRef.current.mouseX, inputRef.current.mouseY);
      }
    };

    const onMouseDown = (e: MouseEvent) => {
      updateMousePos(e.clientX, e.clientY);
      if (engine.gameState === 'EDITOR') {
        e.preventDefault();
        engine.onEditorMouseDown(inputRef.current.mouseX, inputRef.current.mouseY, e.button);
        return;
      }

      if (e.button === 0) {
        inputRef.current.mouseLeftDown = true;
      } else if (e.button === 1) {
        e.preventDefault();
        engine.triggerReload();
      } else if (e.button === 2) {
        inputRef.current.mouseRightDown = true;
      }
    };

    const onMouseUp = (e: MouseEvent) => {
      if (engine.gameState === 'EDITOR') {
        updateMousePos(e.clientX, e.clientY);
        engine.onEditorMouseUp(inputRef.current.mouseX, inputRef.current.mouseY, e.button);
      }
      if (e.button === 0) {
        inputRef.current.mouseLeftDown = false;
      } else if (e.button === 2) {
        inputRef.current.mouseRightDown = false;
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (engine.gameState === 'EDITOR') {
        e.preventDefault();
        updateMousePos(e.clientX, e.clientY);
        engine.onEditorWheel(inputRef.current.mouseX, inputRef.current.mouseY, e.deltaY);
      }
    };

    const onAuxClick = (e: MouseEvent) => {
      if (engine.gameState === 'EDITOR' && e.button === 1) {
        e.preventDefault();
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      // Prevent gameplay keybinds when typing inside JSON modal/select in editor
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (engine.gameState === 'DIALOGUE') {
        if (e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
          if (!e.repeat) {
            engine.advanceDialogue();
            setHud(engine.getHudSnapshot());
          }
        } else if (!e.repeat) {
          const digitMatch = e.code.match(/^(?:Digit|Numpad)([1-4])$/);
          if (digitMatch) {
            e.preventDefault();
            engine.chooseDialogueOptionByIndex(Number(digitMatch[1]) - 1);
            setHud(engine.getHudSnapshot());
          }
        }
        return;
      }

      if (engine.gameState === 'EDITOR') {
        if ((e.code === 'Delete' || e.code === 'Backspace') && !e.repeat) {
          e.preventDefault();
          engine.deleteSelectedEditorObject();
        } else if (e.code === 'Escape' && !e.repeat) {
          engine.exitDevMode();
          setHud(engine.getHudSnapshot());
        }
        return;
      }

      if (e.code === 'Space') {
        if (engine.gameState === 'PLAYING') {
          e.preventDefault();
          if (!e.repeat) {
            engine.triggerDash(inputRef.current);
          }
        }
      } else if (e.code === 'KeyF' && !e.repeat) {
        engine.triggerReload();
      } else if (e.code === 'KeyG' && !e.repeat) {
        engine.triggerInteract();
        setHud(engine.getHudSnapshot());
      } else if (e.code === 'Digit1' && !e.repeat) {
        engine.triggerReload(0);
      } else if (e.code === 'Digit2' && !e.repeat) {
        engine.triggerReload(1);
      } else if (e.code === 'KeyQ' && !e.repeat) {
        engine.triggerSlot(0, inputRef.current.mouseX, inputRef.current.mouseY);
      } else if (e.code === 'KeyE' && !e.repeat) {
        engine.triggerSlot(1, inputRef.current.mouseX, inputRef.current.mouseY);
      } else if (e.code === 'KeyR' && !e.repeat) {
        engine.triggerSlot(2, inputRef.current.mouseX, inputRef.current.mouseY);
      } else if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) {
        engine.togglePause();
        setHud(engine.getHudSnapshot());
      } else if (e.code === 'Enter' && engine.gameState === 'TITLE_MENU') {
        if (engine.weaponLoadout.filter(Boolean).length === 2) {
          engine.openBriefing();
          setHud(engine.getHudSnapshot());
        }
      } else if (e.code === 'Enter' && engine.gameState === 'BRIEFING') {
        engine.startNewGame();
        setHud(engine.getHudSnapshot());
      }

      inputRef.current.keys.add(e.code);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      inputRef.current.keys.delete(e.code);
    };

    const onBlur = () => {
      inputRef.current.keys.clear();
      inputRef.current.mouseLeftDown = false;
      inputRef.current.mouseRightDown = false;
    };

    canvas.addEventListener('mousemove', onMouseMove);
    canvas.addEventListener('mousedown', onMouseDown);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('auxclick', onAuxClick);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);

    let rafId = 0;
    let lastTime = performance.now();
    let hudAccumulator = 0;
    let lastGameState = engine.gameState;

    const loop = (now: number) => {
      const dt = (now - lastTime) / 1000;
      lastTime = now;

      engine.update(dt, inputRef.current);
      engine.render(ctx, inputRef.current);

      hudAccumulator += dt;
      if (hudAccumulator >= 0.055 || engine.gameState !== lastGameState) {
        hudAccumulator = 0;
        lastGameState = engine.gameState;
        setHud(engine.getHudSnapshot());
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      canvas.removeEventListener('mousemove', onMouseMove);
      canvas.removeEventListener('mousedown', onMouseDown);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('auxclick', onAuxClick);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  return (
    <div className="relative h-screen w-screen bg-[#0C121C] text-slate-100 select-none overflow-hidden">
      <canvas
        ref={canvasRef}
        onContextMenu={(e) => e.preventDefault()}
        className={`block w-full h-full ${
          hud.gameState === 'PLAYING'
            ? 'cursor-none'
            : hud.gameState === 'EDITOR'
            ? 'cursor-crosshair'
            : 'cursor-default'
        }`}
      />

      <GameplayHud hud={hud} />

      <GameOverlay
        hud={hud}
        muted={muted}
        weaponLoadout={weaponLoadout}
        loadout={loadout}
        selectedLevelIndex={selectedLevelIndex}
        onSelectLevel={handleSelectLevel}
        onChangeWeaponLoadout={handleChangeWeaponLoadout}
        onChangeLoadout={handleChangeLoadout}
        onPlayFromMainMenu={handleOpenLoadout}
        onReturnToMainMenu={handleReturnToMainMenu}
        onEnterDevMode={handleEnterDevMode}
        onStartBriefing={handleStartBriefing}
        onDeployMission={handleDeployMission}
        onResume={handleTogglePause}
        onRestart={handleRestart}
        onNextLevel={handleNextLevel}
        onOpenLoadout={handleOpenLoadout}
        onToggleMute={handleToggleMute}
      />

      {hud.gameState === 'PLAYING' && hud.nearbyInteractLabel && (
        <div className="absolute bottom-16 sm:bottom-20 inset-x-0 z-20 flex justify-center pointer-events-none">
          <button
            type="button"
            onClick={handleTriggerInteract}
            className="pointer-events-auto inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-emerald-400/70 bg-[#0B1220]/90 text-xs font-semibold text-emerald-200 shadow-lg cursor-pointer"
          >
            <span className="px-1.5 py-0.5 rounded bg-emerald-500 text-slate-950 font-mono-tabular font-bold">
              G
            </span>
            <span>{hud.nearbyInteractLabel}</span>
          </button>
        </div>
      )}

      {hud.gameState === 'DIALOGUE' && (hud.activeDialogue || hud.activeChoicePrompt) && (
        <DialogueBox
          dialogue={hud.activeDialogue}
          remaining={hud.dialogueRemaining}
          choicePrompt={hud.activeChoicePrompt}
          onNext={handleAdvanceDialogue}
          onChoose={handleResolveChoice}
        />
      )}

      {hud.gameState === 'EDITOR' && engineRef.current && (
        <MapEditorToolbar
          engine={engineRef.current}
          onExit={() => {
            engineRef.current?.exitDevMode();
            syncHudNow();
          }}
          onMainMenu={handleReturnToMainMenu}
          onTestLevel={handleTestEditorLevel}
          onForceSync={() => setEditorTick((t) => t + 1)}
        />
      )}
    </div>
  );
}

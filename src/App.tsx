import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
} from 'react';
import { SoundEngine } from './audio/SoundEngine';
import { CodexDrawer } from './components/CodexDrawer';
import { ElementDock } from './components/ElementDock';
import { PresetsDrawer } from './components/PresetsDrawer';
import {
  SandboxCanvas,
  type DiscoveryToast,
  type TelemetrySnapshot,
} from './components/SandboxCanvas';
import { ToolRail } from './components/ToolRail';
import { TopBar } from './components/TopBar';
import { VaultModal } from './components/VaultModal';
import { CanvasRenderer } from './render/CanvasRenderer';
import { RECIPE_BY_ID, getUnlockedElementIds } from './sim/codex';
import {
  GRID_HEIGHT,
  GRID_WIDTH,
  type CursorPreview,
  type GameMode,
  type SaveSlot,
  type ToolMode,
} from './sim/contracts';
import { ElementId } from './sim/elements';
import { DEFAULT_PRESET_ID, PRESETS } from './sim/presets';
import {
  decodeBlueprint,
  deleteSaveSlot,
  encodeBlueprint,
  loadCodexState,
  loadSaveSlots,
  saveCodexState,
  saveToSlot,
} from './sim/serialization';
import { stepWorld } from './sim/step';
import {
  HistoryStack,
  applyBrushLine,
  applyFloodFill,
  applyToolStroke,
} from './sim/tools';
import { SimulationWorld } from './sim/world';

function clamp(val: number, min: number, max: number): number {
  return val < min ? min : val > max ? max : val;
}

export default function App() {
  const initialCodex = useMemo(() => loadCodexState(), []);

  // Core simulation / rendering / audio / history refs
  const worldRef = useRef<SimulationWorld | null>(null);
  if (!worldRef.current) {
    worldRef.current = new SimulationWorld();
  }
  const rendererRef = useRef<CanvasRenderer | null>(null);
  if (!rendererRef.current) {
    rendererRef.current = new CanvasRenderer();
  }
  const audioRef = useRef<SoundEngine | null>(null);
  if (!audioRef.current) {
    audioRef.current = new SoundEngine();
  }
  const historyRef = useRef<HistoryStack | null>(null);
  if (!historyRef.current) {
    historyRef.current = new HistoryStack();
  }

  const primaryCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const bloomCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // React UI state
  const [paused, setPaused] = useState(false);
  const [speed, setSpeed] = useState<0.5 | 1 | 2>(1);
  const [bloomEnabled, setBloomEnabled] = useState(true);
  const [thermalVision, setThermalVision] = useState(false);
  const [muted, setMuted] = useState(false);
  const [mode, setMode] = useState<GameMode>(initialCodex.mode);
  const [discoveredRecipes, setDiscoveredRecipes] = useState<string[]>(initialCodex.discovered);
  const [selectedElement, setSelectedElement] = useState<ElementId>(ElementId.SAND);
  const [tool, setTool] = useState<ToolMode>('brush');
  const [brushSize, setBrushSize] = useState(5);
  const [replaceSolids, setReplaceSolids] = useState(false);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [activeDrawer, setActiveDrawer] = useState<'none' | 'codex' | 'presets' | 'vault'>('none');
  const [saveSlots, setSaveSlots] = useState<SaveSlot[]>(() => loadSaveSlots());
  const [toasts, setToasts] = useState<DiscoveryToast[]>([]);
  const [telemetry, setTelemetry] = useState<TelemetrySnapshot>({
    fps: 60,
    activeCount: 0,
    tick: 0,
    hovered: null,
  });

  // Mutable refs for the 60 FPS loop to read without re-subscribing rAF
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const speedRef = useRef(speed);
  speedRef.current = speed;
  const bloomRef = useRef(bloomEnabled);
  bloomRef.current = bloomEnabled;
  const thermalRef = useRef(thermalVision);
  thermalRef.current = thermalVision;
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const discoveredRef = useRef<string[]>(discoveredRecipes);
  discoveredRef.current = discoveredRecipes;

  const cursorPreviewRef = useRef<CursorPreview>({
    x: 0,
    y: 0,
    visible: false,
    tool: 'brush',
    brushSize: 5,
    element: ElementId.SAND,
    lineStart: null,
  });
  cursorPreviewRef.current.tool = tool;
  cursorPreviewRef.current.brushSize = brushSize;
  cursorPreviewRef.current.element = selectedElement;

  const drawingStateRef = useRef<{
    active: boolean;
    activeTool: ToolMode;
    lastX: number;
    lastY: number;
    lineStart: { x: number; y: number } | null;
  }>({
    active: false,
    activeTool: 'brush',
    lastX: 0,
    lastY: 0,
    lineStart: null,
  });

  const unlockedElements = useMemo(
    () => getUnlockedElementIds(discoveredRecipes),
    [discoveredRecipes]
  );

  const syncHistoryFlags = useCallback(() => {
    const history = historyRef.current!;
    setCanUndo(history.canUndo());
    setCanRedo(history.canRedo());
  }, []);

  const renderImmediate = useCallback(() => {
    const world = worldRef.current!;
    const renderer = rendererRef.current!;
    const primaryCtx = primaryCanvasRef.current?.getContext('2d');
    const bloomCtx = bloomCanvasRef.current?.getContext('2d') ?? null;
    const overlayCtx = overlayCanvasRef.current?.getContext('2d');

    if (primaryCtx) {
      renderer.renderFrame(world, primaryCtx, bloomCtx, {
        thermalVision: thermalRef.current,
        bloomEnabled: bloomRef.current,
        tick: world.tick,
      });
    }
    if (overlayCtx) {
      renderer.renderOverlay(overlayCtx, cursorPreviewRef.current);
    }
  }, []);

  const processWorldEvents = useCallback(() => {
    const world = worldRef.current!;
    const audio = audioRef.current!;
    const events = world.consumeEvents();
    audio.updateFrame(events.audio);

    if (events.discoveredRecipes.length > 0) {
      const currentSet = new Set(discoveredRef.current);
      const newlyDiscovered: string[] = [];

      for (const recipeId of events.discoveredRecipes) {
        if (!currentSet.has(recipeId) && RECIPE_BY_ID.has(recipeId)) {
          currentSet.add(recipeId);
          newlyDiscovered.push(recipeId);
        }
      }

      if (newlyDiscovered.length > 0) {
        const nextList = Array.from(currentSet);
        discoveredRef.current = nextList;
        setDiscoveredRecipes(nextList);
        saveCodexState(modeRef.current, nextList);
        audio.playDiscoveryChime();

        const createdToasts: DiscoveryToast[] = newlyDiscovered
          .map((recipeId) => {
            const recipe = RECIPE_BY_ID.get(recipeId);
            if (!recipe) return null;
            return {
              id: `${recipeId}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
              recipeId,
              name: recipe.name,
              outputs: recipe.outputs,
            };
          })
          .filter((t): t is DiscoveryToast => t !== null);

        if (createdToasts.length > 0) {
          setToasts((prev) => [...prev, ...createdToasts].slice(-4));
          for (const toast of createdToasts) {
            window.setTimeout(() => {
              setToasts((prev) => prev.filter((item) => item.id !== toast.id));
            }, 4500);
          }
        }
      }
    }
  }, []);

  // Mount: Load default preset, render immediately, run rAF loop
  useEffect(() => {
    const world = worldRef.current!;
    const audio = audioRef.current!;
    const defaultPreset =
      PRESETS.find((p) => p.id === DEFAULT_PRESET_ID) ?? PRESETS[0];
    if (defaultPreset) {
      defaultPreset.build(world);
    }
    renderImmediate();

    let rafId = 0;
    let stepAcc = 0;
    let frameCount = 0;
    let fpsWindowStart = performance.now();
    let currentFps = 60;
    let lastHudUpdate = 0;

    const frame = (now: number) => {
      frameCount++;
      const elapsed = now - fpsWindowStart;
      if (elapsed >= 500) {
        currentFps = Math.max(1, Math.round((frameCount * 1000) / elapsed));
        frameCount = 0;
        fpsWindowStart = now;
      }

      if (!pausedRef.current) {
        stepAcc += speedRef.current;
        let stepsThisFrame = 0;
        while (stepAcc >= 1 && stepsThisFrame < 2) {
          stepWorld(world);
          stepAcc -= 1;
          stepsThisFrame++;
        }
        processWorldEvents();
      } else {
        audio.updateFrame({
          fireCount: 0,
          sizzleCount: 0,
          sparkCount: 0,
          acidCount: 0,
          explosionIntensity: 0,
          crystalCount: 0,
        });
      }

      renderImmediate();

      if (now - lastHudUpdate >= 83) {
        lastHudUpdate = now;
        const cp = cursorPreviewRef.current;
        setTelemetry({
          fps: currentFps,
          activeCount: world.activeCount,
          tick: world.tick,
          hovered: cp.visible ? world.getCellInfo(cp.x, cp.y) : null,
        });
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      audio.dispose();
    };
  }, [processWorldEvents, renderImmediate]);

  // Actions
  const handleStep = useCallback(() => {
    setPaused(true);
    stepWorld(worldRef.current!);
    processWorldEvents();
    renderImmediate();
    const world = worldRef.current!;
    const cp = cursorPreviewRef.current;
    setTelemetry((prev) => ({
      ...prev,
      activeCount: world.activeCount,
      tick: world.tick,
      hovered: cp.visible ? world.getCellInfo(cp.x, cp.y) : null,
    }));
  }, [processWorldEvents, renderImmediate]);

  const handleClear = useCallback(() => {
    const world = worldRef.current!;
    historyRef.current!.push(world);
    world.clear();
    syncHistoryFlags();
    renderImmediate();
  }, [renderImmediate, syncHistoryFlags]);

  const handleUndo = useCallback(() => {
    const world = worldRef.current!;
    if (historyRef.current!.undo(world)) {
      syncHistoryFlags();
      renderImmediate();
    }
  }, [renderImmediate, syncHistoryFlags]);

  const handleRedo = useCallback(() => {
    const world = worldRef.current!;
    if (historyRef.current!.redo(world)) {
      syncHistoryFlags();
      renderImmediate();
    }
  }, [renderImmediate, syncHistoryFlags]);

  const handleToggleMute = useCallback(() => {
    const audio = audioRef.current!;
    audio.unlock();
    const nextMuted = !audio.isMuted();
    audio.setMuted(nextMuted);
    setMuted(nextMuted);
  }, []);

  const handleChangeMode = useCallback(
    (nextMode: GameMode) => {
      setMode(nextMode);
      saveCodexState(nextMode, discoveredRef.current);
      if (nextMode === 'alchemist' && !unlockedElements.has(selectedElement)) {
        setSelectedElement(ElementId.SAND);
      }
    },
    [selectedElement, unlockedElements]
  );

  const handleResetCodex = useCallback(() => {
    discoveredRef.current = [];
    setDiscoveredRecipes([]);
    saveCodexState(modeRef.current, []);
    setToasts([]);
    if (modeRef.current === 'alchemist') {
      const baseUnlocked = getUnlockedElementIds([]);
      if (!baseUnlocked.has(selectedElement)) {
        setSelectedElement(ElementId.SAND);
      }
    }
  }, [selectedElement]);

  const handleLoadPreset = useCallback(
    (presetId: string) => {
      const preset = PRESETS.find((p) => p.id === presetId);
      if (!preset) return;
      const world = worldRef.current!;
      historyRef.current!.push(world);
      preset.build(world);
      syncHistoryFlags();
      renderImmediate();
      setActiveDrawer('none');
    },
    [renderImmediate, syncHistoryFlags]
  );

  const handleSaveSlot = useCallback((slotIndex: number, name: string) => {
    const world = worldRef.current!;
    const renderer = rendererRef.current!;
    const primaryCanvas = primaryCanvasRef.current;
    renderImmediate();
    const thumbnail = primaryCanvas ? renderer.createThumbnailDataUrl(primaryCanvas) : '';
    const blueprint = encodeBlueprint(world, name);
    const updated = saveToSlot(slotIndex, {
      slotIndex,
      name,
      updatedAt: Date.now(),
      thumbnail,
      blueprint,
    });
    setSaveSlots(updated);
  }, [renderImmediate]);

  const handleLoadSlot = useCallback(
    (slot: SaveSlot) => {
      const world = worldRef.current!;
      historyRef.current!.push(world);
      const result = decodeBlueprint(slot.blueprint, world);
      if (result.ok) {
        syncHistoryFlags();
        renderImmediate();
      }
    },
    [renderImmediate, syncHistoryFlags]
  );

  const handleDeleteSlot = useCallback((slotIndex: number) => {
    const updated = deleteSaveSlot(slotIndex);
    setSaveSlots(updated);
  }, []);

  const handleExportPng = useCallback(() => {
    const primaryCanvas = primaryCanvasRef.current;
    if (!primaryCanvas) return;
    renderImmediate();
    const dataUrl = rendererRef.current!.exportPngDataUrl(
      primaryCanvas,
      bloomCanvasRef.current,
      bloomRef.current,
      3
    );
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `cindergrain-${Date.now()}.png`;
    link.click();
  }, [renderImmediate]);

  const handleExportBlueprint = useCallback((name: string) => {
    const blueprint = encodeBlueprint(worldRef.current!, name);
    const json = JSON.stringify(blueprint, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const safeName = name
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, '-')
      .replace(/^-|-$/g, '') || 'blueprint';
    link.href = url;
    link.download = `${safeName}.cinder.json`;
    link.click();
    URL.revokeObjectURL(url);
  }, []);

  const handleImportBlueprint = useCallback(
    (jsonText: string): { ok: true; name: string } | { ok: false; error: string } => {
      let parsed: unknown;
      try {
        parsed = JSON.parse(jsonText);
      } catch {
        return { ok: false, error: 'Invalid JSON syntax in blueprint file.' };
      }
      const world = worldRef.current!;
      historyRef.current!.push(world);
      const result = decodeBlueprint(parsed, world);
      if (!result.ok) {
        // Restore previous state if decode failed partway
        historyRef.current!.undo(world);
        return result;
      }
      syncHistoryFlags();
      renderImmediate();
      return result;
    },
    [renderImmediate, syncHistoryFlags]
  );

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === 'Escape') {
        setActiveDrawer('none');
        return;
      }

      const mod = e.ctrlKey || e.metaKey;
      if (mod) {
        const lower = e.key.toLowerCase();
        if (lower === 'z' && !e.shiftKey) {
          e.preventDefault();
          handleUndo();
          return;
        }
        if (lower === 'y' || (lower === 'z' && e.shiftKey)) {
          e.preventDefault();
          handleRedo();
          return;
        }
        return;
      }

      if (e.altKey) return;

      switch (e.key) {
        case ' ':
          e.preventDefault();
          setPaused((p) => !p);
          break;
        case '.':
          e.preventDefault();
          handleStep();
          break;
        case 'c':
        case 'C':
          e.preventDefault();
          handleClear();
          break;
        case 't':
        case 'T':
          e.preventDefault();
          setThermalVision((v) => !v);
          break;
        case 'b':
        case 'B':
          e.preventDefault();
          setBloomEnabled((v) => !v);
          break;
        case 'm':
        case 'M':
          e.preventDefault();
          handleToggleMute();
          break;
        case 'e':
        case 'E':
          e.preventDefault();
          setTool('eraser');
          break;
        case 'i':
        case 'I':
          e.preventDefault();
          setTool('eyedropper');
          break;
        case '[':
          e.preventDefault();
          setBrushSize((s) => clamp(s - 1, 1, 24));
          break;
        case ']':
          e.preventDefault();
          setBrushSize((s) => clamp(s + 1, 1, 24));
          break;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleClear, handleRedo, handleStep, handleToggleMute, handleUndo]);

  // Pointer mapping & canvas interaction
  const getGridCoords = useCallback((clientX: number, clientY: number) => {
    const canvas = primaryCanvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const x = clamp(
      Math.floor(((clientX - rect.left) / Math.max(1, rect.width)) * GRID_WIDTH),
      0,
      GRID_WIDTH - 1
    );
    const y = clamp(
      Math.floor(((clientY - rect.top) / Math.max(1, rect.height)) * GRID_HEIGHT),
      0,
      GRID_HEIGHT - 1
    );
    return { x, y };
  }, []);

  const sampleElementAt = useCallback(
    (gx: number, gy: number) => {
      const info = worldRef.current!.getCellInfo(gx, gy);
      if (!info || info.element === ElementId.EMPTY) return;
      if (modeRef.current === 'alchemist' && !unlockedElements.has(info.element)) {
        return;
      }
      setSelectedElement(info.element);
      if (tool === 'eyedropper') {
        setTool('brush');
      }
    },
    [tool, unlockedElements]
  );

  const handleCanvasPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      audioRef.current!.unlock();
      e.currentTarget.setPointerCapture(e.pointerId);

      const { x, y } = getGridCoords(e.clientX, e.clientY);
      cursorPreviewRef.current.x = x;
      cursorPreviewRef.current.y = y;
      cursorPreviewRef.current.visible = true;

      const isRightButton = e.button === 2 || (e.buttons & 2) !== 0;

      if (!isRightButton && (e.altKey || tool === 'eyedropper')) {
        sampleElementAt(x, y);
        renderImmediate();
        return;
      }

      const activeTool: ToolMode = isRightButton ? 'eraser' : tool;
      const world = worldRef.current!;

      if (activeTool === 'fill') {
        historyRef.current!.push(world);
        applyFloodFill(world, x, y, selectedElement);
        syncHistoryFlags();
        renderImmediate();
        return;
      }

      if (activeTool === 'line') {
        drawingStateRef.current = {
          active: true,
          activeTool: 'line',
          lastX: x,
          lastY: y,
          lineStart: { x, y },
        };
        cursorPreviewRef.current.lineStart = { x, y };
        renderImmediate();
        return;
      }

      historyRef.current!.push(world);
      drawingStateRef.current = {
        active: true,
        activeTool,
        lastX: x,
        lastY: y,
        lineStart: null,
      };
      applyToolStroke(
        world,
        activeTool,
        x,
        y,
        x,
        y,
        brushSize,
        selectedElement,
        replaceSolids
      );
      syncHistoryFlags();
      renderImmediate();
    },
    [
      brushSize,
      getGridCoords,
      renderImmediate,
      replaceSolids,
      sampleElementAt,
      selectedElement,
      syncHistoryFlags,
      tool,
    ]
  );

  const handleCanvasPointerMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      const { x, y } = getGridCoords(e.clientX, e.clientY);
      cursorPreviewRef.current.x = x;
      cursorPreviewRef.current.y = y;
      cursorPreviewRef.current.visible = true;

      const draw = drawingStateRef.current;
      if (draw.active) {
        if (draw.activeTool === 'line') {
          draw.lastX = x;
          draw.lastY = y;
        } else {
          applyToolStroke(
            worldRef.current!,
            draw.activeTool,
            x,
            y,
            draw.lastX,
            draw.lastY,
            brushSize,
            selectedElement,
            replaceSolids
          );
          draw.lastX = x;
          draw.lastY = y;
        }
      }

      if (pausedRef.current) {
        renderImmediate();
      } else {
        const overlayCtx = overlayCanvasRef.current?.getContext('2d');
        if (overlayCtx) {
          rendererRef.current!.renderOverlay(overlayCtx, cursorPreviewRef.current);
        }
      }
    },
    [brushSize, getGridCoords, renderImmediate, replaceSolids, selectedElement]
  );

  const handleCanvasPointerUp = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }

      const draw = drawingStateRef.current;
      if (draw.active && draw.activeTool === 'line' && draw.lineStart) {
        const { x, y } = getGridCoords(e.clientX, e.clientY);
        const world = worldRef.current!;
        historyRef.current!.push(world);
        applyBrushLine(
          world,
          draw.lineStart.x,
          draw.lineStart.y,
          x,
          y,
          brushSize,
          selectedElement,
          replaceSolids
        );
        syncHistoryFlags();
      }

      draw.active = false;
      draw.lineStart = null;
      cursorPreviewRef.current.lineStart = null;
      renderImmediate();
    },
    [brushSize, getGridCoords, renderImmediate, replaceSolids, selectedElement, syncHistoryFlags]
  );

  const handleCanvasPointerLeave = useCallback(() => {
    if (!drawingStateRef.current.active) {
      cursorPreviewRef.current.visible = false;
      const overlayCtx = overlayCanvasRef.current?.getContext('2d');
      if (overlayCtx) {
        rendererRef.current!.renderOverlay(overlayCtx, cursorPreviewRef.current);
      }
    }
  }, []);

  const handleCanvasWheel = useCallback((e: ReactWheelEvent<HTMLDivElement>) => {
    setBrushSize((prev) => clamp(prev + (e.deltaY < 0 ? 1 : -1), 1, 24));
  }, []);

  return (
    <div className="h-[100dvh] w-screen bg-[#090a0f] text-slate-100 flex flex-col overflow-hidden">
      <TopBar
        paused={paused}
        speed={speed}
        canUndo={canUndo}
        canRedo={canRedo}
        bloomEnabled={bloomEnabled}
        thermalVision={thermalVision}
        muted={muted}
        mode={mode}
        discoveredCount={discoveredRecipes.length}
        activeDrawer={activeDrawer}
        onTogglePause={() => setPaused((p) => !p)}
        onStep={handleStep}
        onChangeSpeed={setSpeed}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onClear={handleClear}
        onToggleBloom={() => setBloomEnabled((b) => !b)}
        onToggleThermal={() => setThermalVision((t) => !t)}
        onToggleMute={handleToggleMute}
        onChangeMode={handleChangeMode}
        onToggleDrawer={(drawer) =>
          setActiveDrawer((prev) => (prev === drawer ? 'none' : drawer))
        }
      />

      <div className="flex-1 min-h-0 flex overflow-hidden">
        <ToolRail
          tool={tool}
          brushSize={brushSize}
          replaceSolids={replaceSolids}
          onSelectTool={setTool}
          onChangeBrushSize={setBrushSize}
          onToggleReplaceSolids={() => setReplaceSolids((v) => !v)}
        />

        <SandboxCanvas
          primaryCanvasRef={primaryCanvasRef}
          bloomCanvasRef={bloomCanvasRef}
          overlayCanvasRef={overlayCanvasRef}
          bloomEnabled={bloomEnabled}
          telemetry={telemetry}
          toasts={toasts}
          onPointerDown={handleCanvasPointerDown}
          onPointerMove={handleCanvasPointerMove}
          onPointerUp={handleCanvasPointerUp}
          onPointerLeave={handleCanvasPointerLeave}
          onWheel={handleCanvasWheel}
          onDismissToast={(id) =>
            setToasts((prev) => prev.filter((item) => item.id !== id))
          }
        />
      </div>

      <ElementDock
        selectedElement={selectedElement}
        mode={mode}
        unlockedElements={unlockedElements}
        onSelectElement={(id) => {
          setSelectedElement(id);
          if (tool === 'eraser' || tool === 'eyedropper') {
            setTool('brush');
          }
        }}
      />

      <CodexDrawer
        open={activeDrawer === 'codex'}
        discoveredRecipes={discoveredRecipes}
        onClose={() => setActiveDrawer('none')}
        onResetCodex={handleResetCodex}
      />

      <PresetsDrawer
        open={activeDrawer === 'presets'}
        onClose={() => setActiveDrawer('none')}
        onLoadPreset={handleLoadPreset}
      />

      <VaultModal
        open={activeDrawer === 'vault'}
        saveSlots={saveSlots}
        onClose={() => setActiveDrawer('none')}
        onSaveSlot={handleSaveSlot}
        onLoadSlot={handleLoadSlot}
        onDeleteSlot={handleDeleteSlot}
        onExportPng={handleExportPng}
        onExportBlueprint={handleExportBlueprint}
        onImportBlueprint={handleImportBlueprint}
      />
    </div>
  );
}

import {
  BookOpen,
  Compass,
  Flame,
  FolderArchive,
  Pause,
  Play,
  Redo2,
  SkipForward,
  Sparkles,
  Thermometer,
  Trash2,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { GameMode } from '../sim/contracts';
import { RECIPES } from '../sim/codex';

export interface TopBarProps {
  paused: boolean;
  speed: 0.5 | 1 | 2;
  canUndo: boolean;
  canRedo: boolean;
  bloomEnabled: boolean;
  thermalVision: boolean;
  muted: boolean;
  mode: GameMode;
  discoveredCount: number;
  activeDrawer: 'none' | 'codex' | 'presets' | 'vault';
  onTogglePause: () => void;
  onStep: () => void;
  onChangeSpeed: (speed: 0.5 | 1 | 2) => void;
  onUndo: () => void;
  onRedo: () => void;
  onClear: () => void;
  onToggleBloom: () => void;
  onToggleThermal: () => void;
  onToggleMute: () => void;
  onChangeMode: (mode: GameMode) => void;
  onToggleDrawer: (drawer: 'codex' | 'presets' | 'vault') => void;
}

const SPEEDS: readonly (0.5 | 1 | 2)[] = [0.5, 1, 2];

export function TopBar({
  paused,
  speed,
  canUndo,
  canRedo,
  bloomEnabled,
  thermalVision,
  muted,
  mode,
  discoveredCount,
  activeDrawer,
  onTogglePause,
  onStep,
  onChangeSpeed,
  onUndo,
  onRedo,
  onClear,
  onToggleBloom,
  onToggleThermal,
  onToggleMute,
  onChangeMode,
  onToggleDrawer,
}: TopBarProps) {
  return (
    <header
      data-testid="top-bar"
      className="h-12 shrink-0 px-3 bg-[#0f1118]/95 border-b border-[#262b3d] flex items-center justify-between gap-2 select-none z-20"
    >
      {/* Left: Cindergrain Emblem + Title */}
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-amber-400/25 via-orange-500/20 to-[#161924] border border-amber-500/40 flex items-center justify-center shadow-[0_0_12px_rgba(245,158,11,0.22)] shrink-0">
          <Flame className="w-4 h-4 text-amber-400" />
        </div>
        <div className="flex items-baseline gap-2 truncate">
          <h1 className="text-sm font-bold tracking-tight text-slate-100">
            Cinder<span className="text-amber-400">grain</span>
          </h1>
          <span className="hidden xl:inline text-[11px] font-mono uppercase tracking-widest text-slate-500">
            Alchemy Lab
          </span>
        </div>
      </div>

      {/* Center: Transport + Visual/Audio Controls */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1">
        {/* Playback Cluster */}
        <div className="flex items-center bg-[#161924] border border-[#262b3d] rounded-lg p-0.5 gap-0.5">
          <button
            type="button"
            onClick={onTogglePause}
            title={paused ? 'Resume Simulation (Space)' : 'Pause Simulation (Space)'}
            className={`px-2 py-1 rounded-md flex items-center gap-1 text-xs font-medium transition-colors cursor-pointer ${
              paused
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                : 'text-slate-200 hover:bg-[#1f2433]'
            }`}
          >
            {paused ? <Play className="w-3.5 h-3.5 fill-current" /> : <Pause className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{paused ? 'Play' : 'Pause'}</span>
          </button>

          <button
            type="button"
            onClick={onStep}
            title="Step 1 Tick (.)"
            className="p-1.5 rounded-md text-slate-300 hover:text-amber-300 hover:bg-[#1f2433] transition-colors cursor-pointer"
          >
            <SkipForward className="w-3.5 h-3.5" />
          </button>

          <div className="w-px h-4 bg-[#262b3d] mx-0.5" />

          {SPEEDS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => onChangeSpeed(s)}
              title={`Simulation Speed ${s}x`}
              className={`px-1.5 py-0.5 rounded text-[11px] font-mono transition-colors cursor-pointer ${
                speed === s
                  ? 'bg-amber-500 text-[#090a0f] font-semibold'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-[#1f2433]'
              }`}
            >
              {s}x
            </button>
          ))}
        </div>

        {/* History & Clear Cluster */}
        <div className="flex items-center bg-[#161924] border border-[#262b3d] rounded-lg p-0.5 gap-0.5">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            title="Undo (Ctrl+Z)"
            className="p-1.5 rounded-md text-slate-300 hover:text-slate-100 hover:bg-[#1f2433] disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            title="Redo (Ctrl+Y / Ctrl+Shift+Z)"
            className="p-1.5 rounded-md text-slate-300 hover:text-slate-100 hover:bg-[#1f2433] disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
          <div className="w-px h-4 bg-[#262b3d] mx-0.5" />
          <button
            type="button"
            onClick={onClear}
            title="Clear Canvas (C)"
            className="p-1.5 rounded-md text-slate-300 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Visual & Audio Toggles */}
        <div className="flex items-center bg-[#161924] border border-[#262b3d] rounded-lg p-0.5 gap-0.5">
          <button
            type="button"
            data-testid="bloom-toggle"
            onClick={onToggleBloom}
            title="Toggle Emissive Bloom (B)"
            className={`px-2 py-1 rounded-md flex items-center gap-1 text-xs font-medium transition-colors cursor-pointer ${
              bloomEnabled
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/35'
                : 'text-slate-400 hover:text-slate-200 hover:bg-[#1f2433]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Bloom</span>
          </button>

          <button
            type="button"
            data-testid="thermal-toggle"
            onClick={onToggleThermal}
            title="Toggle Thermal Vision (T)"
            className={`px-2 py-1 rounded-md flex items-center gap-1 text-xs font-medium transition-colors cursor-pointer ${
              thermalVision
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                : 'text-slate-400 hover:text-slate-200 hover:bg-[#1f2433]'
            }`}
          >
            <Thermometer className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Thermal</span>
          </button>

          <button
            type="button"
            data-testid="sound-toggle"
            onClick={onToggleMute}
            title="Toggle Procedural Audio (M)"
            className={`p-1.5 rounded-md transition-colors cursor-pointer ${
              !muted
                ? 'text-amber-300 hover:bg-[#1f2433]'
                : 'text-slate-500 hover:text-slate-300 hover:bg-[#1f2433]'
            }`}
          >
            {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Right: Mode Switch + Drawers */}
      <div className="flex items-center gap-1.5 shrink-0">
        {/* Sandbox vs Alchemist Mode Pill */}
        <div
          data-testid="mode-toggle"
          className="flex items-center bg-[#161924] border border-[#262b3d] rounded-lg p-0.5"
          title="Switch between Sandbox (all elements) and Alchemist (unlock via reactions)"
        >
          <button
            type="button"
            onClick={() => onChangeMode('sandbox')}
            className={`px-2 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
              mode === 'sandbox'
                ? 'bg-amber-500 text-[#090a0f] font-semibold'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Sandbox
          </button>
          <button
            type="button"
            onClick={() => onChangeMode('alchemist')}
            className={`px-2 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
              mode === 'alchemist'
                ? 'bg-amber-500 text-[#090a0f] font-semibold'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Alchemist
          </button>
        </div>

        <button
          type="button"
          data-testid="presets-button"
          onClick={() => onToggleDrawer('presets')}
          title="Open Specimen Presets"
          className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
            activeDrawer === 'presets'
              ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
              : 'bg-[#161924] border-[#262b3d] text-slate-300 hover:text-slate-100 hover:border-[#3b425c]'
          }`}
        >
          <Compass className="w-3.5 h-3.5" />
          <span className="hidden lg:inline">Presets</span>
        </button>

        <button
          type="button"
          data-testid="codex-button"
          onClick={() => onToggleDrawer('codex')}
          title="Open Alchemy Codex"
          className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
            activeDrawer === 'codex'
              ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
              : 'bg-[#161924] border-[#262b3d] text-slate-300 hover:text-slate-100 hover:border-[#3b425c]'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5 text-amber-400" />
          <span className="hidden sm:inline">Codex</span>
          <span className="px-1.5 py-0.2 rounded-full bg-amber-500/20 text-amber-300 font-mono text-[11px] border border-amber-500/30">
            {discoveredCount}/{RECIPES.length}
          </span>
        </button>

        <button
          type="button"
          data-testid="vault-button"
          onClick={() => onToggleDrawer('vault')}
          title="Open Lab Vault (Saves & Export)"
          className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
            activeDrawer === 'vault'
              ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
              : 'bg-[#161924] border-[#262b3d] text-slate-300 hover:text-slate-100 hover:border-[#3b425c]'
          }`}
        >
          <FolderArchive className="w-3.5 h-3.5" />
          <span className="hidden lg:inline">Vault</span>
        </button>
      </div>
    </header>
  );
}

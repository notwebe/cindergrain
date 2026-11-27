import type { ComponentType } from 'react';
import {
  Eraser,
  Flame,
  Layers,
  Minus,
  PaintBucket,
  Paintbrush,
  Pipette,
  Snowflake,
  SprayCan,
  Square,
} from 'lucide-react';
import type { ToolMode } from '../sim/contracts';

export interface ToolRailProps {
  tool: ToolMode;
  brushSize: number;
  replaceSolids: boolean;
  onSelectTool: (tool: ToolMode) => void;
  onChangeBrushSize: (size: number) => void;
  onToggleReplaceSolids: () => void;
}

interface ToolItem {
  id: ToolMode;
  label: string;
  shortcut?: string;
  icon: ComponentType<{ className?: string }>;
}

const TOOLS: readonly ToolItem[] = [
  { id: 'brush', label: 'Brush', icon: Paintbrush },
  { id: 'square', label: 'Square Block', icon: Square },
  { id: 'line', label: 'Line Draw', icon: Minus },
  { id: 'fill', label: 'Flood Fill', icon: PaintBucket },
  { id: 'spray', label: 'Scatter Spray', icon: SprayCan },
  { id: 'heat', label: 'Heat Wand', icon: Flame },
  { id: 'cool', label: 'Cool Wand', icon: Snowflake },
  { id: 'eyedropper', label: 'Eyedropper', shortcut: 'I / Alt+Click', icon: Pipette },
  { id: 'eraser', label: 'Eraser', shortcut: 'E / Right-Drag', icon: Eraser },
];

export function ToolRail({
  tool,
  brushSize,
  replaceSolids,
  onSelectTool,
  onChangeBrushSize,
  onToggleReplaceSolids,
}: ToolRailProps) {
  return (
    <aside
      data-testid="tool-rail"
      className="w-16 shrink-0 bg-[#0f1118]/95 border-r border-[#262b3d] flex flex-col items-center justify-between py-2.5 px-1.5 select-none z-10 overflow-y-auto"
    >
      {/* 9 Tool Buttons */}
      <div className="flex flex-col items-center gap-1 w-full">
        {TOOLS.map((item) => {
          const Icon = item.icon;
          const active = tool === item.id;
          const tooltip = item.shortcut ? `${item.label} (${item.shortcut})` : item.label;
          return (
            <button
              key={item.id}
              type="button"
              data-testid={`tool-${item.id}`}
              onClick={() => onSelectTool(item.id)}
              title={tooltip}
              aria-label={item.label}
              className={`w-10 h-8 rounded-lg flex items-center justify-center transition-all cursor-pointer border ${
                active
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/60 shadow-[0_0_10px_rgba(245,158,11,0.18)]'
                  : 'bg-transparent text-slate-400 border-transparent hover:text-slate-100 hover:bg-[#161924] hover:border-[#262b3d]'
              }`}
            >
              <Icon className="w-4 h-4" />
            </button>
          );
        })}
      </div>

      {/* Brush Size Slider & Overwrite Solids */}
      <div className="flex flex-col items-center gap-2.5 w-full pt-2 border-t border-[#262b3d]">
        <div className="flex flex-col items-center gap-1 w-full">
          <span className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
            Size
          </span>
          <span className="text-xs font-mono font-semibold text-amber-400">{brushSize}</span>
          <input
            type="range"
            min={1}
            max={24}
            value={brushSize}
            onChange={(e) => onChangeBrushSize(Number(e.target.value))}
            title="Brush Size ([ / ] or Mouse Wheel)"
            aria-label="Brush size"
            className="w-12 accent-amber-500 cursor-pointer h-1.5 bg-[#161924] rounded-lg"
          />
        </div>

        <button
          type="button"
          onClick={onToggleReplaceSolids}
          title="Overwrite existing non-empty solids when painting"
          className={`w-12 py-1.5 px-1 rounded-lg border flex flex-col items-center gap-0.5 text-[9px] font-medium leading-tight transition-colors cursor-pointer ${
            replaceSolids
              ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
              : 'bg-[#161924] border-[#262b3d] text-slate-400 hover:text-slate-200'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>Over</span>
        </button>
      </div>
    </aside>
  );
}

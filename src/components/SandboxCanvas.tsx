import type { PointerEvent as ReactPointerEvent, RefObject, WheelEvent as ReactWheelEvent } from 'react';
import { Sparkles } from 'lucide-react';
import { GRID_HEIGHT, GRID_WIDTH, type CellInfo } from '../sim/contracts';
import { getElementDef, type ElementId } from '../sim/elements';

export interface DiscoveryToast {
  id: string;
  recipeId: string;
  name: string;
  outputs: ElementId[];
}

export interface TelemetrySnapshot {
  fps: number;
  activeCount: number;
  tick: number;
  hovered: CellInfo | null;
}

export interface SandboxCanvasProps {
  primaryCanvasRef: RefObject<HTMLCanvasElement | null>;
  bloomCanvasRef: RefObject<HTMLCanvasElement | null>;
  overlayCanvasRef: RefObject<HTMLCanvasElement | null>;
  bloomEnabled: boolean;
  telemetry: TelemetrySnapshot;
  toasts: readonly DiscoveryToast[];
  onPointerDown: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onPointerMove: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onPointerUp: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onPointerLeave: () => void;
  onWheel: (e: ReactWheelEvent<HTMLDivElement>) => void;
  onDismissToast: (id: string) => void;
}

function formatTempColor(temp: number): string {
  if (temp <= 0) return 'text-cyan-300';
  if (temp >= 700) return 'text-rose-400';
  if (temp >= 120) return 'text-amber-400';
  return 'text-slate-300';
}

function rgbCss(rgb: readonly [number, number, number]): string {
  return `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
}

export function SandboxCanvas({
  primaryCanvasRef,
  bloomCanvasRef,
  overlayCanvasRef,
  bloomEnabled,
  telemetry,
  toasts,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerLeave,
  onWheel,
  onDismissToast,
}: SandboxCanvasProps) {
  const hovered = telemetry.hovered;
  const hoveredDef = hovered ? getElementDef(hovered.element) : null;
  const clonerTargetDef =
    hovered?.clonerTarget !== undefined ? getElementDef(hovered.clonerTarget) : null;

  return (
    <main className="flex-1 min-h-0 min-w-0 flex flex-col bg-[#090a0f] relative overflow-hidden">
      {/* Centered Specimen Viewport */}
      <div
        className="flex-1 min-h-0 min-w-0 flex items-center justify-center p-2 sm:p-3 relative"
        style={{ containerType: 'size' }}
      >
        <div
          data-testid="sandbox-canvas"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onPointerLeave={onPointerLeave}
          onWheel={onWheel}
          onContextMenu={(e) => e.preventDefault()}
          className="relative rounded-xl overflow-hidden border border-[#262b3d] bg-[#090a0f] shadow-[0_0_40px_rgba(0,0,0,0.75),0_0_24px_rgba(245,158,11,0.06)] ring-1 ring-white/5 touch-none cursor-crosshair select-none"
          style={{
            width: 'min(100cqw, calc(100cqh * 16 / 10))',
            height: 'min(100cqh, calc(100cqw * 10 / 16))',
          }}
        >
          {/* 1. Primary Pixel Canvas */}
          <canvas
            ref={primaryCanvasRef}
            width={GRID_WIDTH}
            height={GRID_HEIGHT}
            className="absolute inset-0 w-full h-full pixelated block"
          />

          {/* 2. Half-Res Emissive Bloom Canvas */}
          <canvas
            ref={bloomCanvasRef}
            width={Math.floor(GRID_WIDTH / 2)}
            height={Math.floor(GRID_HEIGHT / 2)}
            className="absolute inset-0 w-full h-full pointer-events-none mix-blend-screen transition-opacity duration-200 block"
            style={{
              filter: bloomEnabled ? 'blur(8px) saturate(1.35)' : undefined,
              opacity: bloomEnabled ? 0.92 : 0,
            }}
          />

          {/* 3. Cursor Overlay Canvas */}
          <canvas
            ref={overlayCanvasRef}
            width={GRID_WIDTH}
            height={GRID_HEIGHT}
            className="absolute inset-0 w-full h-full pointer-events-none pixelated block"
          />
        </div>

        {/* Floating Discovery Toasts (Top-Right inside viewport) */}
        {toasts.length > 0 && (
          <div className="absolute top-3 right-3 z-20 flex flex-col gap-2 pointer-events-none max-w-xs">
            {toasts.map((toast) => (
              <div
                key={toast.id}
                data-testid="discovery-toast"
                onClick={() => onDismissToast(toast.id)}
                className="pointer-events-auto cursor-pointer bg-[#161924]/95 border border-amber-500/50 rounded-lg px-3 py-2 shadow-[0_8px_24px_rgba(0,0,0,0.6),0_0_16px_rgba(245,158,11,0.2)] backdrop-blur-md flex flex-col gap-1.5"
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>✦ Discovered: {toast.name}</span>
                </div>
                {toast.outputs.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {toast.outputs.map((outId) => {
                      const def = getElementDef(outId);
                      return (
                        <span
                          key={outId}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#0f1118] border border-[#262b3d] text-[10px] font-medium text-slate-200"
                        >
                          <span
                            className="w-2 h-2 rounded-full"
                            style={{ backgroundColor: rgbCss(def.baseColor) }}
                          />
                          {def.name}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Bottom Live Telemetry Bar */}
      <div className="h-7 shrink-0 px-3 bg-[#0f1118]/90 border-t border-[#262b3d]/70 flex items-center justify-between gap-3 text-[11px] font-mono text-slate-400 select-none">
        <div className="flex items-center gap-3 min-w-0">
          <span className="text-slate-500 shrink-0">
            {hovered ? `(${hovered.x}, ${hovered.y})` : '(--, --)'}
          </span>

          {hovered && hoveredDef ? (
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/20"
                style={{ backgroundColor: rgbCss(hoveredDef.baseColor) }}
              />
              <span className="text-slate-200 font-medium truncate">{hoveredDef.name}</span>
              {clonerTargetDef && (
                <span className="text-fuchsia-300 truncate">
                  → Cloner: {clonerTargetDef.name}
                </span>
              )}
              <span className={`shrink-0 ${formatTempColor(hovered.temp)}`}>
                {Math.round(hovered.temp)}°C
              </span>
            </div>
          ) : (
            <span className="text-slate-500">Hover chamber to inspect matter</span>
          )}
        </div>

        <div className="flex items-center gap-4 shrink-0">
          <span>
            Particles:{' '}
            <span className="text-slate-200">{telemetry.activeCount.toLocaleString()}</span>
          </span>
          <span>
            FPS: <span className="text-amber-400">{telemetry.fps}</span>
          </span>
        </div>
      </div>
    </main>
  );
}

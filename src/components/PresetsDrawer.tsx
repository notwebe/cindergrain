import { Compass, Play, X } from 'lucide-react';
import { PRESETS } from '../sim/presets';

export interface PresetsDrawerProps {
  open: boolean;
  onClose: () => void;
  onLoadPreset: (presetId: string) => void;
}

export function PresetsDrawer({ open, onClose, onLoadPreset }: PresetsDrawerProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div className="fixed inset-0 bg-black/60 backdrop-blur-[2px]" onClick={onClose} />

      <aside
        data-testid="presets-drawer"
        className="relative z-10 w-full max-w-md h-full bg-[#0f1118]/98 border-l border-[#262b3d] shadow-2xl flex flex-col"
      >
        <div className="px-4 py-3 border-b border-[#262b3d] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <Compass className="w-4 h-4 text-amber-400" />
            <h2 className="text-sm font-semibold text-slate-100">Specimen Presets</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Presets"
            className="p-1 rounded-md text-slate-400 hover:text-slate-100 hover:bg-[#161924] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3">
          {PRESETS.map((preset) => (
            <div
              key={preset.id}
              className="rounded-xl border border-[#262b3d] bg-[#161924] hover:border-amber-500/45 transition-colors p-3.5 flex flex-col gap-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="w-3 h-3 rounded-full shrink-0 border border-white/25"
                    style={{
                      backgroundColor: preset.accent,
                      boxShadow: `0 0 10px ${preset.accent}`,
                    }}
                  />
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-slate-100 truncate">
                      {preset.name}
                    </h3>
                    <p className="text-[11px] font-mono text-amber-400/90 truncate">
                      {preset.subtitle}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onLoadPreset(preset.id)}
                  className="px-2.5 py-1 rounded-md bg-amber-500/20 border border-amber-500/40 text-amber-300 hover:bg-amber-500 hover:text-[#090a0f] text-xs font-semibold flex items-center gap-1 transition-colors shrink-0 cursor-pointer"
                >
                  <Play className="w-3 h-3 fill-current" />
                  Load
                </button>
              </div>

              <p className="text-xs text-slate-400 leading-relaxed">{preset.description}</p>
            </div>
          ))}
        </div>

        <div className="px-4 py-2.5 border-t border-[#262b3d] text-[11px] text-slate-500 shrink-0">
          Loading a preset saves your current chamber to Undo history.
        </div>
      </aside>
    </div>
  );
}

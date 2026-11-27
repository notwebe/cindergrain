import { useRef, useState, type ChangeEvent } from 'react';
import {
  Camera,
  CheckCircle2,
  Download,
  FolderArchive,
  Save,
  Trash2,
  Upload,
  X,
  AlertCircle,
} from 'lucide-react';
import type { SaveSlot } from '../sim/contracts';

export interface VaultModalProps {
  open: boolean;
  saveSlots: readonly SaveSlot[];
  onClose: () => void;
  onSaveSlot: (slotIndex: number, name: string) => void;
  onLoadSlot: (slot: SaveSlot) => void;
  onDeleteSlot: (slotIndex: number) => void;
  onExportPng: () => void;
  onExportBlueprint: (name: string) => void;
  onImportBlueprint: (jsonText: string) => { ok: true; name: string } | { ok: false; error: string };
}

const SLOT_INDICES = [0, 1, 2, 3] as const;

function formatTimestamp(ts: number): string {
  try {
    return new Date(ts).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function VaultModal({
  open,
  saveSlots,
  onClose,
  onSaveSlot,
  onLoadSlot,
  onDeleteSlot,
  onExportPng,
  onExportBlueprint,
  onImportBlueprint,
}: VaultModalProps) {
  const [blueprintName, setBlueprintName] = useState('Crucible Experiment');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const result = onImportBlueprint(text);
      if (result.ok) {
        setFeedback({ type: 'success', text: `Imported blueprint "${result.name}".` });
      } else {
        setFeedback({ type: 'error', text: result.error });
      }
    } catch {
      setFeedback({ type: 'error', text: 'Failed to read blueprint file.' });
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/70 backdrop-blur-[2px]" onClick={onClose} />

      <div
        data-testid="vault-modal"
        className="relative z-10 w-full max-w-2xl bg-[#0f1118] border border-[#262b3d] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90dvh]"
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#262b3d] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FolderArchive className="w-4 h-4 text-amber-400" />
            <h2 className="text-sm font-semibold text-slate-100">Lab Vault & Exports</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Vault"
            className="p-1 rounded-md text-slate-400 hover:text-slate-100 hover:bg-[#161924] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto flex flex-col gap-5">
          {/* Snapshot Name + Export Actions */}
          <div className="flex flex-col gap-3 bg-[#161924] border border-[#262b3d] rounded-xl p-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <label
                htmlFor="vault-blueprint-name"
                className="text-xs font-medium text-slate-300 shrink-0"
              >
                Specimen Label:
              </label>
              <input
                id="vault-blueprint-name"
                type="text"
                value={blueprintName}
                onChange={(e) => setBlueprintName(e.target.value)}
                maxLength={48}
                placeholder="Name your save or export..."
                className="flex-1 px-2.5 py-1.5 rounded-lg bg-[#090a0f] border border-[#262b3d] focus:border-amber-500/60 focus:outline-none text-xs text-slate-100"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onExportPng}
                className="px-3 py-1.5 rounded-lg bg-amber-500/20 border border-amber-500/45 text-amber-300 hover:bg-amber-500 hover:text-[#090a0f] text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
                Download PNG (3× Glow)
              </button>

              <button
                type="button"
                onClick={() => {
                  const trimmed = blueprintName.trim() || 'Cindergrain Blueprint';
                  onExportBlueprint(trimmed);
                  setFeedback({
                    type: 'success',
                    text: `Exported "${trimmed}.cinder.json".`,
                  });
                }}
                className="px-3 py-1.5 rounded-lg bg-[#0f1118] border border-[#262b3d] hover:border-amber-500/40 text-slate-200 text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-amber-400" />
                Export Blueprint (.cinder.json)
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-3 py-1.5 rounded-lg bg-[#0f1118] border border-[#262b3d] hover:border-amber-500/40 text-slate-200 text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-cyan-400" />
                Import Blueprint
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,.cinder.json,application/json"
                onChange={handleFileChange}
                className="hidden"
              />
            </div>

            {feedback && (
              <div
                className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs ${
                  feedback.type === 'success'
                    ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300'
                    : 'bg-rose-500/10 border-rose-500/40 text-rose-300'
                }`}
              >
                {feedback.type === 'success' ? (
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{feedback.text}</span>
              </div>
            )}
          </div>

          {/* 4 Save Slots */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {SLOT_INDICES.map((slotIdx) => {
              const slot = saveSlots.find((s) => s.slotIndex === slotIdx);
              return (
                <div
                  key={slotIdx}
                  className="rounded-xl border border-[#262b3d] bg-[#161924] p-3 flex flex-col gap-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
                      Slot {slotIdx + 1}
                    </span>
                    {slot && (
                      <span className="text-[10px] font-mono text-slate-500">
                        {formatTimestamp(slot.updatedAt)}
                      </span>
                    )}
                  </div>

                  {slot ? (
                    <>
                      <div className="flex items-center gap-3">
                        <img
                          src={slot.thumbnail}
                          alt={slot.name}
                          className="w-24 h-15 rounded-md border border-[#262b3d] object-cover bg-[#090a0f] pixelated shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold text-slate-100 truncate">
                            {slot.name}
                          </div>
                          <div className="text-[11px] text-slate-400 font-mono">
                            {slot.blueprint.width}×{slot.blueprint.height}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            onSaveSlot(slotIdx, blueprintName.trim() || `Slot ${slotIdx + 1}`);
                            setFeedback({
                              type: 'success',
                              text: `Saved to Slot ${slotIdx + 1}.`,
                            });
                          }}
                          className="flex-1 py-1 rounded-md bg-[#0f1118] border border-[#262b3d] hover:border-amber-500/40 text-xs text-slate-200 flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Save className="w-3 h-3 text-amber-400" />
                          Save Here
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onLoadSlot(slot);
                            onClose();
                          }}
                          className="flex-1 py-1 rounded-md bg-amber-500/20 border border-amber-500/45 text-xs font-semibold text-amber-300 hover:bg-amber-500 hover:text-[#090a0f] transition-colors cursor-pointer"
                        >
                          Load
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteSlot(slotIdx)}
                          aria-label={`Delete Slot ${slotIdx + 1}`}
                          className="p-1.5 rounded-md bg-[#0f1118] border border-[#262b3d] text-slate-400 hover:text-rose-400 hover:border-rose-500/40 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="flex flex-col items-center justify-center py-5 gap-2 border border-dashed border-[#262b3d] rounded-lg bg-[#090a0f]/50">
                      <span className="text-xs text-slate-500">Empty Specimen Slot</span>
                      <button
                        type="button"
                        onClick={() => {
                          onSaveSlot(slotIdx, blueprintName.trim() || `Specimen ${slotIdx + 1}`);
                          setFeedback({
                            type: 'success',
                            text: `Saved to Slot ${slotIdx + 1}.`,
                          });
                        }}
                        className="px-3 py-1 rounded-md bg-[#161924] border border-[#262b3d] hover:border-amber-500/50 text-xs text-amber-300 font-medium flex items-center gap-1.5 cursor-pointer"
                      >
                        <Save className="w-3 h-3" />
                        Save Here
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

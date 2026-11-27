import { useMemo, useState } from 'react';
import { ArrowRight, BookOpen, CheckCircle2, HelpCircle, RotateCcw, X } from 'lucide-react';
import { RECIPES, getUnlockedElementIds, type RecipeDef } from '../sim/codex';
import { DISCOVERABLE_IDS, getElementDef } from '../sim/elements';

export interface CodexDrawerProps {
  open: boolean;
  discoveredRecipes: readonly string[];
  onClose: () => void;
  onResetCodex: () => void;
}

type CodexFilter = 'all' | 'discovered' | 'undiscovered';

const TIER_TITLES: Record<RecipeDef['tier'], string> = {
  1: 'Tier I — Foundational Transmutations',
  2: 'Tier II — Secondary Alchemy',
  3: 'Tier III — Mineral & Reagent Synthesis',
  4: 'Tier IV — Advanced Alchemy & Pyrotechnics',
  5: 'Tier V — Masterwork Ordnance',
};

const TIERS: readonly RecipeDef['tier'][] = [1, 2, 3, 4, 5];

function rgbCss(rgb: readonly [number, number, number]): string {
  return `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
}

export function CodexDrawer({
  open,
  discoveredRecipes,
  onClose,
  onResetCodex,
}: CodexDrawerProps) {
  const [filter, setFilter] = useState<CodexFilter>('all');
  const [confirmReset, setConfirmReset] = useState(false);

  const discoveredSet = useMemo(() => new Set(discoveredRecipes), [discoveredRecipes]);

  const unlockedDiscoverableCount = useMemo(() => {
    const unlocked = getUnlockedElementIds(discoveredRecipes);
    let count = 0;
    for (const id of DISCOVERABLE_IDS) {
      if (unlocked.has(id)) count++;
    }
    return count;
  }, [discoveredRecipes]);

  const recipePct = Math.round((discoveredSet.size / RECIPES.length) * 100);
  const elementPct = Math.round((unlockedDiscoverableCount / DISCOVERABLE_IDS.length) * 100);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-[2px]"
        onClick={() => {
          setConfirmReset(false);
          onClose();
        }}
      />

      {/* Slide-over Panel */}
      <aside
        data-testid="codex-drawer"
        className="relative z-10 w-full max-w-md h-full bg-[#0f1118]/98 border-l border-[#262b3d] shadow-2xl flex flex-col"
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-[#262b3d] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-amber-400" />
            <h2 className="text-sm font-semibold text-slate-100">Alchemy Codex</h2>
          </div>
          <button
            type="button"
            onClick={() => {
              setConfirmReset(false);
              onClose();
            }}
            aria-label="Close Codex"
            className="p-1 rounded-md text-slate-400 hover:text-slate-100 hover:bg-[#161924] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Discovery Progress Summary */}
        <div className="px-4 py-3 bg-[#161924]/70 border-b border-[#262b3d] flex flex-col gap-2.5 shrink-0">
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-300 font-medium">Recipes Discovered</span>
              <span className="font-mono text-amber-400 font-semibold">
                {discoveredSet.size}/{RECIPES.length} Recipes ({recipePct}%)
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-[#090a0f] overflow-hidden border border-[#262b3d]">
              <div
                className="h-full bg-gradient-to-r from-amber-500 to-amber-300 transition-all duration-300"
                style={{ width: `${recipePct}%` }}
              />
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">Discoverable Elements</span>
              <span className="font-mono text-slate-300">
                {unlockedDiscoverableCount}/{DISCOVERABLE_IDS.length} Discoverable Elements (
                {elementPct}%)
              </span>
            </div>
            <div className="h-1 w-full rounded-full bg-[#090a0f] overflow-hidden border border-[#262b3d]">
              <div
                className="h-full bg-emerald-400/80 transition-all duration-300"
                style={{ width: `${elementPct}%` }}
              />
            </div>
          </div>

          {/* Filter Tabs */}
          <div className="flex items-center gap-1 pt-1">
            {(['all', 'discovered', 'undiscovered'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`flex-1 py-1 rounded-md text-xs font-medium capitalize transition-colors cursor-pointer ${
                  filter === tab
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                    : 'bg-[#0f1118] text-slate-400 border border-[#262b3d] hover:text-slate-200'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        {/* Tiered Recipe Cards */}
        <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-5">
          {TIERS.map((tier) => {
            const tierRecipes = RECIPES.filter((r) => {
              if (r.tier !== tier) return false;
              const isDisc = discoveredSet.has(r.id);
              if (filter === 'discovered') return isDisc;
              if (filter === 'undiscovered') return !isDisc;
              return true;
            });

            if (tierRecipes.length === 0) return null;

            return (
              <div key={tier} className="flex flex-col gap-2">
                <h3 className="text-[11px] font-mono uppercase tracking-wider text-amber-400/90 border-b border-[#262b3d] pb-1">
                  {TIER_TITLES[tier]}
                </h3>

                <div className="flex flex-col gap-2">
                  {tierRecipes.map((recipe) => {
                    const isDisc = discoveredSet.has(recipe.id);

                    if (!isDisc) {
                      return (
                        <div
                          key={recipe.id}
                          className="rounded-lg border border-[#262b3d] bg-[#12151f] p-3 flex flex-col gap-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-400">
                              <HelpCircle className="w-3.5 h-3.5 text-slate-500" />
                              <span>{recipe.name}</span>
                            </div>
                            <span className="px-2 py-0.5 rounded bg-[#090a0f] border border-[#262b3d] font-mono text-[10px] text-slate-500">
                              ???
                            </span>
                          </div>
                          <p className="text-xs text-slate-400 italic leading-relaxed">
                            "{recipe.hint}"
                          </p>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={recipe.id}
                        className="rounded-lg border border-amber-500/30 bg-[#161924] p-3 flex flex-col gap-2 shadow-[0_0_12px_rgba(245,158,11,0.06)]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                            <span>{recipe.name}</span>
                          </div>
                          <span className="text-[10px] font-mono uppercase text-emerald-400/90">
                            Unlocked
                          </span>
                        </div>

                        {/* Inputs -> Outputs */}
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          {recipe.inputs.map((inp, idx) => (
                            <span
                              key={`${recipe.id}-in-${idx}`}
                              className="px-1.5 py-0.5 rounded bg-[#0f1118] border border-[#262b3d] text-slate-300"
                            >
                              {inp}
                            </span>
                          ))}
                          <ArrowRight className="w-3 h-3 text-amber-400 shrink-0" />
                          {recipe.outputs.map((outId) => {
                            const def = getElementDef(outId);
                            return (
                              <span
                                key={`${recipe.id}-out-${outId}`}
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/10 border border-amber-500/30 text-amber-200 font-medium"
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

                        <p className="text-xs text-slate-400 leading-relaxed">
                          {recipe.description}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer: Reset Codex with 2-click confirmation */}
        <div className="px-4 py-3 border-t border-[#262b3d] bg-[#0f1118] flex items-center justify-between gap-2 shrink-0">
          <span className="text-[11px] text-slate-500">
            React elements in the crucible to unlock entries.
          </span>

          {confirmReset ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-2 py-1 rounded-md border border-[#262b3d] text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onResetCodex();
                  setConfirmReset(false);
                }}
                className="px-2.5 py-1 rounded-md bg-rose-500/20 border border-rose-500/50 text-xs font-semibold text-rose-300 hover:bg-rose-500/30 cursor-pointer"
              >
                Confirm Reset
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="px-2.5 py-1 rounded-md bg-[#161924] border border-[#262b3d] text-xs text-slate-300 hover:text-rose-300 hover:border-rose-500/40 flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Reset Codex
            </button>
          )}
        </div>
      </aside>
    </div>
  );
}

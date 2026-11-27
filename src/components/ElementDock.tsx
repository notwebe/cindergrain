import { useMemo, useState } from 'react';
import { Lock, Search, X } from 'lucide-react';
import { RECIPES } from '../sim/codex';
import type { GameMode } from '../sim/contracts';
import {
  PLAYABLE_ELEMENTS,
  getElementDef,
  type ElementCategory,
  type ElementDef,
  type ElementId,
} from '../sim/elements';

export interface ElementDockProps {
  selectedElement: ElementId;
  mode: GameMode;
  unlockedElements: ReadonlySet<ElementId>;
  onSelectElement: (id: ElementId) => void;
}

type FilterCategory = 'all' | ElementCategory;

const CATEGORIES: readonly { id: FilterCategory; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'powder', label: 'Powders' },
  { id: 'liquid', label: 'Liquids' },
  { id: 'solid', label: 'Solids' },
  { id: 'gas', label: 'Gases' },
  { id: 'circuit', label: 'Circuits' },
];

const UNLOCK_HINT_BY_ELEMENT: ReadonlyMap<ElementId, string> = (() => {
  const map = new Map<ElementId, string>();
  for (const recipe of RECIPES) {
    for (const outId of recipe.outputs) {
      if (!map.has(outId)) {
        map.set(outId, `${recipe.name}: ${recipe.hint}`);
      }
    }
  }
  return map;
})();

function rgbCss(rgb: readonly [number, number, number]): string {
  return `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
}

export function ElementDock({
  selectedElement,
  mode,
  unlockedElements,
  onSelectElement,
}: ElementDockProps) {
  const [category, setCategory] = useState<FilterCategory>('all');
  const [query, setQuery] = useState('');
  const [hoveredLockedHint, setHoveredLockedHint] = useState<{
    name: string;
    hint: string;
  } | null>(null);

  const filteredElements = useMemo(() => {
    const q = query.trim().toLowerCase();
    return PLAYABLE_ELEMENTS.filter((el: ElementDef) => {
      if (category !== 'all' && el.category !== category) return false;
      if (q && !el.name.toLowerCase().includes(q) && !el.key.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [category, query]);

  const activeDef = getElementDef(selectedElement);

  return (
    <section
      data-testid="element-dock"
      className="shrink-0 bg-[#0f1118]/95 border-t border-[#262b3d] px-3 py-2 flex flex-col gap-2 select-none z-10"
    >
      {/* Top Row: Category Tabs + Search + Selected Element Info */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategory(cat.id)}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                category === cat.id
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-[#161924] border border-transparent'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {/* Selected Element Info / Locked Hint Banner */}
        <div className="hidden lg:flex items-center gap-2 min-w-0 flex-1 justify-center px-2">
          {hoveredLockedHint ? (
            <div className="flex items-center gap-1.5 text-xs text-amber-300/90 bg-amber-500/10 border border-amber-500/30 rounded-md px-2.5 py-0.5 truncate max-w-xl">
              <Lock className="w-3 h-3 shrink-0" />
              <span className="font-semibold shrink-0">{hoveredLockedHint.name}:</span>
              <span className="truncate">{hoveredLockedHint.hint}</span>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-xs text-slate-300 truncate max-w-xl">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/20"
                style={{
                  backgroundColor: rgbCss(activeDef.baseColor),
                  boxShadow: activeDef.emissive
                    ? `0 0 8px ${rgbCss(activeDef.emissive.color)}`
                    : undefined,
                }}
              />
              <span className="font-semibold text-slate-100 shrink-0">{activeDef.name}</span>
              <span className="px-1.5 py-0.2 rounded bg-[#161924] border border-[#262b3d] text-[10px] font-mono uppercase text-slate-400 shrink-0">
                {activeDef.state}
              </span>
              <span className="text-slate-400 truncate">{activeDef.description}</span>
            </div>
          )}
        </div>

        {/* Search Input */}
        <div className="relative flex items-center">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter elements..."
            aria-label="Filter elements"
            className="w-36 sm:w-44 pl-7 pr-6 py-1 rounded-md bg-[#161924] border border-[#262b3d] focus:border-amber-500/60 focus:outline-none text-xs text-slate-200 placeholder:text-slate-500"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute right-1.5 text-slate-500 hover:text-slate-300 cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* Element Pills Grid */}
      <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto pr-1">
        {filteredElements.map((el) => {
          const isLocked = mode === 'alchemist' && !unlockedElements.has(el.id);
          const isSelected = selectedElement === el.id;
          const hint = UNLOCK_HINT_BY_ELEMENT.get(el.id) ?? 'Discover through alchemical reaction.';

          return (
            <button
              key={el.id}
              type="button"
              data-testid={`element-${el.key}`}
              disabled={isLocked}
              title={isLocked ? `Locked — ${hint}` : `${el.name}: ${el.description}`}
              onClick={() => {
                if (!isLocked) onSelectElement(el.id);
              }}
              onMouseEnter={() => {
                if (isLocked) setHoveredLockedHint({ name: el.name, hint });
              }}
              onMouseLeave={() => {
                if (isLocked) setHoveredLockedHint(null);
              }}
              onFocus={() => {
                if (isLocked) setHoveredLockedHint({ name: el.name, hint });
              }}
              onBlur={() => {
                if (isLocked) setHoveredLockedHint(null);
              }}
              className={`px-2 py-1 rounded-md border text-xs font-medium flex items-center gap-1.5 transition-all ${
                isLocked
                  ? 'bg-[#11131b] border-[#1f2333] text-slate-500 opacity-50 cursor-not-allowed'
                  : isSelected
                    ? 'bg-amber-500/20 border-amber-400 text-amber-200 shadow-[0_0_10px_rgba(245,158,11,0.22)] cursor-pointer'
                    : 'bg-[#161924] border-[#262b3d] text-slate-300 hover:text-slate-100 hover:border-[#3b425c] cursor-pointer'
              }`}
            >
              {isLocked ? (
                <Lock className="w-3 h-3 text-slate-500 shrink-0" />
              ) : (
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/20"
                  style={{
                    backgroundColor: rgbCss(el.baseColor),
                    boxShadow: el.emissive
                      ? `0 0 7px ${rgbCss(el.emissive.color)}`
                      : undefined,
                  }}
                />
              )}
              <span>{el.name}</span>
            </button>
          );
        })}

        {filteredElements.length === 0 && (
          <div className="text-xs text-slate-500 py-1 px-2">
            No elements match "{query}".
          </div>
        )}
      </div>

      {/* Compact Mobile Info Line */}
      <div className="flex lg:hidden items-center gap-2 text-[11px] text-slate-400 truncate">
        {hoveredLockedHint ? (
          <span className="text-amber-300 truncate">
            Locked ({hoveredLockedHint.name}): {hoveredLockedHint.hint}
          </span>
        ) : (
          <>
            <span className="font-semibold text-slate-200">{activeDef.name}</span>
            <span className="uppercase font-mono text-[10px] text-slate-500">
              [{activeDef.state}]
            </span>
            <span className="truncate">{activeDef.description}</span>
          </>
        )}
      </div>
    </section>
  );
}

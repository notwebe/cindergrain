import {
  GRID_HEIGHT,
  GRID_SIZE,
  GRID_WIDTH,
  MAX_TEMP,
  MIN_TEMP,
  type BlueprintData,
  type BlueprintRun,
  type GameMode,
  type ISimulationWorld,
  type SaveSlot,
} from './contracts';
import { ELEMENT_COUNT, ElementId } from './elements';

const SAVE_SLOTS_KEY = 'cindergrain:save-slots:v1';
const CODEX_STATE_KEY = 'cindergrain:codex-state:v1';

function getStorage(): Storage | null {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
      return globalThis.localStorage ?? null;
    }
  } catch {
    return null;
  }
  return null;
}

export function encodeBlueprint(world: ISimulationWorld, name: string): BlueprintData {
  const runs: BlueprintRun[] = [];
  const size = world.size;
  if (size > 0) {
    let curEl = world.type[0]!;
    let curTemp = Math.round(world.temp[0]!);
    let curLife = world.life[0]!;
    let curCharge = world.charge[0]!;
    let count = 1;

    for (let i = 1; i < size; i++) {
      const el = world.type[i]!;
      const t = Math.round(world.temp[i]!);
      const l = world.life[i]!;
      const c = world.charge[i]!;

      if (el === curEl && t === curTemp && l === curLife && c === curCharge) {
        count++;
      } else {
        runs.push([count, curEl, curTemp, curLife, curCharge]);
        curEl = el;
        curTemp = t;
        curLife = l;
        curCharge = c;
        count = 1;
      }
    }
    runs.push([count, curEl, curTemp, curLife, curCharge]);
  }

  return {
    version: 1,
    name,
    width: world.width,
    height: world.height,
    createdAt: Date.now(),
    runs,
  };
}

export function decodeBlueprint(
  data: unknown,
  world: ISimulationWorld
): { ok: true; name: string } | { ok: false; error: string } {
  if (typeof data !== 'object' || data === null) {
    return { ok: false, error: 'Blueprint must be a JSON object.' };
  }

  const obj = data as Record<string, unknown>;
  if (obj.version !== 1) {
    return { ok: false, error: 'Unsupported blueprint version.' };
  }
  if (typeof obj.name !== 'string') {
    return { ok: false, error: 'Blueprint name must be a string.' };
  }
  if (obj.width !== GRID_WIDTH || obj.height !== GRID_HEIGHT) {
    return {
      ok: false,
      error: `Blueprint dimensions must be ${GRID_WIDTH}x${GRID_HEIGHT}.`,
    };
  }
  if (!Array.isArray(obj.runs)) {
    return { ok: false, error: 'Blueprint runs must be an array.' };
  }

  let totalCells = 0;
  for (let i = 0; i < obj.runs.length; i++) {
    const run = obj.runs[i];
    if (!Array.isArray(run) || run.length !== 5) {
      return { ok: false, error: `Invalid run tuple at index ${i}.` };
    }
    const [count, el, temp, life, charge] = run as unknown[];
    if (
      typeof count !== 'number' ||
      !Number.isInteger(count) ||
      count < 1 ||
      count > GRID_SIZE
    ) {
      return { ok: false, error: `Invalid run length at index ${i}.` };
    }
    if (
      typeof el !== 'number' ||
      !Number.isInteger(el) ||
      el < 0 ||
      el >= ELEMENT_COUNT
    ) {
      return { ok: false, error: `Invalid element id at index ${i}.` };
    }
    if (typeof temp !== 'number' || !Number.isFinite(temp)) {
      return { ok: false, error: `Invalid temperature at index ${i}.` };
    }
    if (
      typeof life !== 'number' ||
      !Number.isInteger(life) ||
      life < 0 ||
      life > 0xffff
    ) {
      return { ok: false, error: `Invalid life value at index ${i}.` };
    }
    if (
      typeof charge !== 'number' ||
      !Number.isInteger(charge) ||
      charge < 0 ||
      charge > 0xff
    ) {
      return { ok: false, error: `Invalid charge value at index ${i}.` };
    }
    totalCells += count;
    if (totalCells > GRID_SIZE) {
      return { ok: false, error: 'Blueprint exceeds grid cell capacity.' };
    }
  }

  if (totalCells !== GRID_SIZE) {
    return {
      ok: false,
      error: `Blueprint cell count ${totalCells} does not match ${GRID_SIZE}.`,
    };
  }

  world.clear();
  let cursor = 0;
  let active = 0;

  for (let i = 0; i < obj.runs.length; i++) {
    const [count, el, rawTemp, life, charge] = obj.runs[i] as BlueprintRun;
    const clampedTemp = Math.max(MIN_TEMP, Math.min(MAX_TEMP, rawTemp));
    for (let k = 0; k < count; k++) {
      world.type[cursor] = el;
      world.temp[cursor] = clampedTemp;
      world.tempNext[cursor] = clampedTemp;
      world.life[cursor] = life;
      world.charge[cursor] = charge;
      world.colorSeed[cursor] = (Math.random() * 256) | 0;
      world.updatedTick[cursor] = 0;
      if (el !== ElementId.EMPTY) active++;
      cursor++;
    }
  }

  world.activeCount = active;
  return { ok: true, name: obj.name };
}

export function loadSaveSlots(): SaveSlot[] {
  const storage = getStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(SAVE_SLOTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (s): s is SaveSlot =>
        typeof s === 'object' &&
        s !== null &&
        typeof s.slotIndex === 'number' &&
        typeof s.name === 'string' &&
        typeof s.updatedAt === 'number' &&
        typeof s.blueprint === 'object' &&
        s.blueprint !== null
    );
  } catch {
    return [];
  }
}

export function saveToSlot(slotIndex: number, slot: SaveSlot): SaveSlot[] {
  const existing = loadSaveSlots().filter((s) => s.slotIndex !== slotIndex);
  const next = [...existing, { ...slot, slotIndex }].sort(
    (a, b) => a.slotIndex - b.slotIndex
  );
  const storage = getStorage();
  if (storage) {
    try {
      storage.setItem(SAVE_SLOTS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }
  return next;
}

export function deleteSaveSlot(slotIndex: number): SaveSlot[] {
  const next = loadSaveSlots().filter((s) => s.slotIndex !== slotIndex);
  const storage = getStorage();
  if (storage) {
    try {
      storage.setItem(SAVE_SLOTS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  }
  return next;
}

export function loadCodexState(): { mode: GameMode; discovered: string[] } {
  const fallback: { mode: GameMode; discovered: string[] } = {
    mode: 'sandbox',
    discovered: [],
  };
  const storage = getStorage();
  if (!storage) return fallback;
  try {
    const raw = storage.getItem(CODEX_STATE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const mode: GameMode = parsed?.mode === 'alchemist' ? 'alchemist' : 'sandbox';
    const discovered = Array.isArray(parsed?.discovered)
      ? parsed.discovered.filter((x): x is string => typeof x === 'string')
      : [];
    return { mode, discovered };
  } catch {
    return fallback;
  }
}

export function saveCodexState(mode: GameMode, discovered: string[]): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(CODEX_STATE_KEY, JSON.stringify({ mode, discovered }));
  } catch {
    // Ignore storage errors
  }
}

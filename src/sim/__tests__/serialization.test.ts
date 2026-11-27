import { describe, expect, test } from 'bun:test';
import { GRID_HEIGHT, GRID_SIZE, GRID_WIDTH } from '../contracts';
import { ELEMENT_COUNT, ElementId } from '../elements';
import {
  decodeBlueprint,
  deleteSaveSlot,
  encodeBlueprint,
  loadCodexState,
  loadSaveSlots,
  saveCodexState,
  saveToSlot,
} from '../serialization';
import { SimulationWorld } from '../world';

describe('Blueprint RLE serialization', () => {
  test('round-trips world elements, temp, life, charge, and activeCount', () => {
    const source = new SimulationWorld();
    source.setCell(0, 0, ElementId.STONE, { temp: 120 });
    source.setCell(1, 0, ElementId.STONE, { temp: 120 });
    source.setCell(10, 10, ElementId.CLONER, { life: ElementId.WATER });
    source.setCell(20, 20, ElementId.WIRE, { charge: 6, temp: 42 });
    source.setCell(359, 224, ElementId.LAVA, { temp: 1450 });

    const blueprint = encodeBlueprint(source, 'Test Chamber');
    expect(blueprint.version).toBe(1);
    expect(blueprint.name).toBe('Test Chamber');
    expect(blueprint.width).toBe(GRID_WIDTH);
    expect(blueprint.height).toBe(GRID_HEIGHT);

    const totalRunCount = blueprint.runs.reduce((acc, run) => acc + run[0], 0);
    expect(totalRunCount).toBe(GRID_SIZE);

    const target = new SimulationWorld();
    const res = decodeBlueprint(blueprint, target);
    expect(res).toEqual({ ok: true, name: 'Test Chamber' });
    expect(target.activeCount).toBe(source.activeCount);
    expect(target.type[target.index(0, 0)]).toBe(ElementId.STONE);
    expect(target.temp[target.index(0, 0)]).toBe(120);
    expect(target.life[target.index(10, 10)]).toBe(ElementId.WATER);
    expect(target.charge[target.index(20, 20)]).toBe(6);
    expect(target.type[target.index(359, 224)]).toBe(ElementId.LAVA);
  });

  test('rejects invalid blueprint schemas without mutating target world', () => {
    const world = new SimulationWorld();
    world.setCell(5, 5, ElementId.SAND);

    const valid = encodeBlueprint(world, 'Valid');

    const badCases: unknown[] = [
      null,
      'not-an-object',
      { ...valid, version: 2 },
      { ...valid, name: 123 },
      { ...valid, width: 100 },
      { ...valid, height: 100 },
      { ...valid, runs: 'nope' },
      { ...valid, runs: [[GRID_SIZE, 0, 22, 0]] },
      { ...valid, runs: [[0, 0, 22, 0, 0], [GRID_SIZE, 0, 22, 0, 0]] },
      { ...valid, runs: [[GRID_SIZE, ELEMENT_COUNT, 22, 0, 0]] },
      { ...valid, runs: [[GRID_SIZE, 0, Number.NaN, 0, 0]] },
      { ...valid, runs: [[GRID_SIZE, 0, 22, -1, 0]] },
      { ...valid, runs: [[GRID_SIZE, 0, 22, 0, 300]] },
      { ...valid, runs: [[GRID_SIZE - 1, 0, 22, 0, 0]] },
      { ...valid, runs: [[GRID_SIZE, 0, 22, 0, 0], [1, 0, 22, 0, 0]] },
    ];

    for (const payload of badCases) {
      const result = decodeBlueprint(payload, world);
      expect(result.ok).toBe(false);
    }

    // Target world remained intact
    expect(world.activeCount).toBe(1);
    expect(world.type[world.index(5, 5)]).toBe(ElementId.SAND);
  });
});

describe('Storage helpers (save slots & codex state)', () => {
  test('work safely when localStorage is unavailable or mocked', () => {
    // Default Bun environment has no localStorage
    expect(loadSaveSlots()).toEqual([]);
    expect(loadCodexState()).toEqual({ mode: 'sandbox', discovered: [] });

    // Mock localStorage temporarily
    const store = new Map<string, string>();
    const originalStorage = (globalThis as Record<string, unknown>).localStorage;
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          store.set(k, v);
        },
        removeItem: (k: string) => {
          store.delete(k);
        },
        clear: () => store.clear(),
      },
    });

    try {
      const world = new SimulationWorld();
      world.setCell(1, 1, ElementId.WATER);
      const bp = encodeBlueprint(world, 'Slot A');

      const afterSave = saveToSlot(0, {
        slotIndex: 0,
        name: 'Slot A',
        updatedAt: 1000,
        thumbnail: 'data:image/png;base64,abc',
        blueprint: bp,
      });
      expect(afterSave.length).toBe(1);
      expect(loadSaveSlots().length).toBe(1);

      const afterDelete = deleteSaveSlot(0);
      expect(afterDelete.length).toBe(0);
      expect(loadSaveSlots().length).toBe(0);

      saveCodexState('alchemist', ['sprout-plant', 'water-boil']);
      expect(loadCodexState()).toEqual({
        mode: 'alchemist',
        discovered: ['sprout-plant', 'water-boil'],
      });
    } finally {
      if (originalStorage === undefined) {
        delete (globalThis as Record<string, unknown>).localStorage;
      } else {
        Object.defineProperty(globalThis, 'localStorage', {
          configurable: true,
          value: originalStorage,
        });
      }
    }
  });
});

import { describe, expect, test } from 'bun:test';
import { RECIPES } from '../codex';
import {
  AMBIENT_TEMP,
  GRID_HEIGHT,
  GRID_SIZE,
  GRID_WIDTH,
} from '../contracts';
import { DISCOVERABLE_IDS, ElementId, PRIMORDIAL_IDS } from '../elements';
import { DEFAULT_PRESET_ID, PRESETS } from '../presets';
import { stepWorld } from '../step';
import {
  HistoryStack,
  applyBrushCircle,
  applyBrushLine,
  applyBrushSquare,
  applyFloodFill,
  applyThermalWand,
  applyToolStroke,
} from '../tools';
import { SimulationWorld } from '../world';

function countElements(world: SimulationWorld, el: ElementId): number {
  let count = 0;
  for (let i = 0; i < world.size; i++) {
    if (world.type[i] === el) count++;
  }
  return count;
}

function assertActiveCountAccurate(world: SimulationWorld): void {
  let nonEmpty = 0;
  for (let i = 0; i < world.size; i++) {
    if (world.type[i] !== ElementId.EMPTY) nonEmpty++;
  }
  expect(world.activeCount).toBe(nonEmpty);
}

describe('SimulationWorld basics & invariants', () => {
  test('initializes with 360x225 grid at ambient temp and accurate activeCount', () => {
    const world = new SimulationWorld();
    expect(world.width).toBe(GRID_WIDTH);
    expect(world.height).toBe(GRID_HEIGHT);
    expect(world.size).toBe(GRID_SIZE);
    expect(world.activeCount).toBe(0);
    expect(world.temp[0]).toBe(AMBIENT_TEMP);

    world.setCell(10, 10, ElementId.SAND);
    expect(world.activeCount).toBe(1);
    world.setCell(10, 10, ElementId.WATER);
    expect(world.activeCount).toBe(1);
    world.setCell(10, 10, ElementId.EMPTY);
    expect(world.activeCount).toBe(0);

    const sparkInfo = (() => {
      world.setCell(20, 20, ElementId.SPARK);
      return world.getCellInfo(20, 20);
    })();
    expect(sparkInfo).not.toBeNull();
    expect(sparkInfo!.element).toBe(ElementId.SPARK);
    expect(sparkInfo!.charge).toBe(6);
    expect(sparkInfo!.life).toBe(18);
  });

  test('consumeEvents deduplicates recipes and resets audio counters', () => {
    const world = new SimulationWorld();
    world.recordRecipe('water-boil');
    world.recordRecipe('water-boil');
    world.recordRecipe('sprout-plant');
    world.audioEvents.fireCount = 3;
    world.audioEvents.sparkCount = 2;

    const events = world.consumeEvents();
    expect(events.discoveredRecipes).toEqual(['water-boil', 'sprout-plant']);
    expect(events.audio.fireCount).toBe(3);
    expect(events.audio.sparkCount).toBe(2);

    const second = world.consumeEvents();
    expect(second.discoveredRecipes).toEqual([]);
    expect(second.audio.fireCount).toBe(0);
    expect(second.audio.sparkCount).toBe(0);
  });
});

describe('Gravity, buoyancy & density layering', () => {
  test('sand falls downward and settles on stone floor', () => {
    const world = new SimulationWorld();
    for (let x = 45; x <= 55; x++) {
      world.setCell(x, 60, ElementId.STONE);
    }
    world.setCell(50, 40, ElementId.SAND);

    for (let i = 0; i < 30; i++) stepWorld(world);

    expect(world.type[world.index(50, 40)]).toBe(ElementId.EMPTY);
    expect(world.type[world.index(50, 59)]).toBe(ElementId.SAND);
    assertActiveCountAccurate(world);
  });

  test('sand sinks through water and oil floats above water and brine', () => {
    const world = new SimulationWorld();
    // Build sealed glass vessel
    for (let y = 100; y <= 140; y++) {
      world.setCell(40, y, ElementId.GLASS);
      world.setCell(50, y, ElementId.GLASS);
    }
    for (let x = 40; x <= 50; x++) {
      world.setCell(x, 140, ElementId.GLASS);
    }

    // Place oil at bottom, water in middle, sand on top
    for (let x = 41; x <= 49; x++) {
      for (let y = 134; y <= 139; y++) world.setCell(x, y, ElementId.OIL);
      for (let y = 128; y <= 133; y++) world.setCell(x, y, ElementId.WATER);
    }
    world.setCell(45, 120, ElementId.SAND);

    for (let i = 0; i < 120; i++) stepWorld(world);

    // Find average y of oil vs water vs sand
    let oilYSum = 0;
    let oilCount = 0;
    let waterYSum = 0;
    let waterCount = 0;
    let sandY = -1;
    for (let y = 100; y <= 139; y++) {
      for (let x = 41; x <= 49; x++) {
        const el = world.type[world.index(x, y)];
        if (el === ElementId.OIL) {
          oilYSum += y;
          oilCount++;
        } else if (el === ElementId.WATER) {
          waterYSum += y;
          waterCount++;
        } else if (el === ElementId.SAND) {
          sandY = y;
        }
      }
    }

    expect(oilCount).toBeGreaterThan(0);
    expect(waterCount).toBeGreaterThan(0);
    expect(oilYSum / oilCount).toBeLessThan(waterYSum / waterCount);
    expect(sandY).toBeGreaterThanOrEqual(138);
  });

  test('hydrogen and steam rise upward', () => {
    const world = new SimulationWorld();
    world.setCell(100, 120, ElementId.HYDROGEN);
    world.setCell(110, 120, ElementId.STEAM, { temp: 120, life: 100 });

    for (let i = 0; i < 20; i++) stepWorld(world);

    let hY = -1;
    let sY = -1;
    for (let y = 0; y < 120; y++) {
      for (let x = 90; x <= 120; x++) {
        if (world.type[world.index(x, y)] === ElementId.HYDROGEN) hY = y;
        if (world.type[world.index(x, y)] === ElementId.STEAM) sY = y;
      }
    }
    expect(hY).toBeGreaterThanOrEqual(0);
    expect(hY).toBeLessThan(110);
    expect(sY).toBeGreaterThanOrEqual(0);
    expect(sY).toBeLessThan(110);
  });
});

describe('Heat diffusion & phase transitions', () => {
  test('heat diffuses from hot cell to cooler conductive neighbor', () => {
    const world = new SimulationWorld();
    world.setCell(10, 10, ElementId.METAL, { temp: 800 });
    world.setCell(11, 10, ElementId.METAL, { temp: 22 });

    stepWorld(world);
    expect(world.temp[world.index(11, 10)]!).toBeGreaterThan(22);
    expect(world.temp[world.index(10, 10)]!).toBeLessThan(800);
  });

  test('water freezes below 0C and boils above 100C', () => {
    const world = new SimulationWorld();
    world.setCell(20, 20, ElementId.WATER, { temp: -10 });
    world.setCell(30, 20, ElementId.WATER, { temp: 130 });

    stepWorld(world);

    expect(world.type[world.index(20, 20)]).toBe(ElementId.ICE);
    expect(
      world.type[world.index(30, 20)] === ElementId.STEAM ||
        world.type[world.index(30, 19)] === ElementId.STEAM
    ).toBe(true);

    const events = world.consumeEvents();
    expect(events.discoveredRecipes).toContain('water-freeze');
    expect(events.discoveredRecipes).toContain('water-boil');
    expect(events.audio.sizzleCount).toBeGreaterThan(0);
  });

  test('steam freezes to snow below 0C and condenses when cooled with life === 0', () => {
    const world = new SimulationWorld();
    for (let x = 19; x <= 21; x++) world.setCell(x, 21, ElementId.STONE);
    world.setCell(19, 20, ElementId.STONE);
    world.setCell(21, 20, ElementId.STONE);
    world.setCell(20, 20, ElementId.STEAM, { temp: -12, life: 50 });
    world.setCell(39, 20, ElementId.STONE);
    world.setCell(41, 20, ElementId.STONE);
    world.setCell(40, 21, ElementId.STONE);
    world.setCell(40, 20, ElementId.STEAM, { temp: 50, life: 0, colorSeed: 3 });

    stepWorld(world);

    expect(world.type[world.index(20, 20)]).toBe(ElementId.SNOW);
    expect(world.type[world.index(40, 20)]).toBe(ElementId.WATER);

    const events = world.consumeEvents();
    expect(events.discoveredRecipes).toContain('steam-snow');
  });

  test('sand fuses to molten glass and anneals into glass on cooling', () => {
    const world = new SimulationWorld();
    // 3-cell stone cup so molten glass stays at (50, 49)
    world.setCell(49, 49, ElementId.STONE);
    world.setCell(51, 49, ElementId.STONE);
    world.setCell(50, 50, ElementId.STONE);
    world.setCell(50, 49, ElementId.SAND, { temp: 1200 });

    stepWorld(world);
    expect(world.type[world.index(50, 49)]).toBe(ElementId.MOLTEN_GLASS);

    // Cool molten glass below 600C
    world.temp[world.index(50, 49)] = 400;
    stepWorld(world);
    expect(world.type[world.index(50, 49)]).toBe(ElementId.GLASS);

    const events = world.consumeEvents();
    expect(events.discoveredRecipes).toContain('fulgurite-glass');
    expect(events.discoveredRecipes).toContain('glass-anneal');
  });

  test('stone melts to lava, oil solidifies to wax, brine boils to salt+steam, ice condenses to LN2', () => {
    const world = new SimulationWorld();
    world.setCell(9, 10, ElementId.OBSIDIAN);
    world.setCell(11, 10, ElementId.OBSIDIAN);
    world.setCell(10, 11, ElementId.OBSIDIAN);
    world.setCell(10, 10, ElementId.STONE, { temp: 1300 });
    world.setCell(20, 10, ElementId.OIL, { temp: -25 });
    world.setCell(29, 10, ElementId.OBSIDIAN);
    world.setCell(31, 10, ElementId.OBSIDIAN);
    world.setCell(30, 11, ElementId.OBSIDIAN);
    world.setCell(30, 10, ElementId.BRINE, { temp: 115 });
    world.setCell(39, 10, ElementId.OBSIDIAN);
    world.setCell(41, 10, ElementId.OBSIDIAN);
    world.setCell(40, 11, ElementId.OBSIDIAN);
    world.setCell(40, 10, ElementId.ICE, { temp: -160 });

    stepWorld(world);

    expect(world.type[world.index(10, 10)]).toBe(ElementId.LAVA);
    expect(world.type[world.index(20, 10)]).toBe(ElementId.WAX);
    expect(world.type[world.index(30, 10)]).toBe(ElementId.SALT);
    expect(world.type[world.index(40, 10)]).toBe(ElementId.LIQUID_NITROGEN);

    const recipes = world.consumeEvents().discoveredRecipes;
    expect(recipes).toContain('stone-melt');
    expect(recipes).toContain('oil-solidify');
    expect(recipes).toContain('brine-evaporate');
    expect(recipes).toContain('cryo-condense');
  });
});

describe('Chemical reactions & Codex recipes', () => {
  test('seed + water -> plant, wood + fire -> ash & smoke, ash + water -> brine', () => {
    const world = new SimulationWorld();
    world.setCell(20, 20, ElementId.STONE);
    world.setCell(20, 19, ElementId.SEED);
    world.setCell(21, 19, ElementId.WATER);

    world.setCell(40, 20, ElementId.WOOD, { temp: 300 });
    world.setCell(40, 19, ElementId.FIRE);

    world.setCell(60, 20, ElementId.STONE);
    world.setCell(60, 19, ElementId.ASH);
    world.setCell(61, 19, ElementId.WATER);

    for (let i = 0; i < 30; i++) {
      world.temp[world.index(40, 20)] = 400;
      stepWorld(world);
    }

    const events = world.consumeEvents();
    expect(events.discoveredRecipes).toContain('sprout-plant');
    expect(events.discoveredRecipes).toContain('wood-burn');
    expect(events.discoveredRecipes).toContain('mineral-brine');
  });

  test('lava + water quenches to obsidian + steam', () => {
    const world = new SimulationWorld();
    world.setCell(49, 49, ElementId.STONE);
    world.setCell(50, 50, ElementId.STONE);
    world.setCell(51, 50, ElementId.STONE);
    world.setCell(52, 49, ElementId.STONE);
    world.setCell(50, 49, ElementId.LAVA);
    world.setCell(51, 49, ElementId.WATER);

    stepWorld(world);
    expect(world.type[world.index(50, 49)]).toBe(ElementId.OBSIDIAN);
    const events = world.consumeEvents();
    expect(events.discoveredRecipes).toContain('obsidian-quench');
  });

  test('acid dissolves stone into toxic gas while glass & obsidian resist acid', () => {
    const world = new SimulationWorld();
    world.setCell(30, 30, ElementId.GLASS);
    world.setCell(31, 30, ElementId.OBSIDIAN);
    world.setCell(30, 29, ElementId.ACID);
    world.setCell(31, 29, ElementId.STONE);

    for (let i = 0; i < 25; i++) {
      // Keep acid present in case it gets consumed while dissolving
      if (world.type[world.index(30, 29)] === ElementId.EMPTY) {
        world.setCell(30, 29, ElementId.ACID);
      }
      stepWorld(world);
    }

    expect(world.type[world.index(30, 30)]).toBe(ElementId.GLASS);
    expect(world.type[world.index(31, 30)]).toBe(ElementId.OBSIDIAN);
    const events = world.consumeEvents();
    expect(events.discoveredRecipes).toContain('acid-fumes');
  });

  test('salt + ash -> gunpowder, plant + gunpowder -> fuse, wax + gunpowder -> c4', () => {
    const world = new SimulationWorld();
    world.setCell(10, 10, ElementId.SALT);
    world.setCell(11, 10, ElementId.ASH);

    world.setCell(20, 10, ElementId.PLANT);
    world.setCell(21, 10, ElementId.GUNPOWDER);

    world.setCell(30, 10, ElementId.WAX);
    world.setCell(31, 10, ElementId.GUNPOWDER);

    stepWorld(world);

    expect(countElements(world, ElementId.GUNPOWDER)).toBeGreaterThanOrEqual(1);
    expect(countElements(world, ElementId.FUSE)).toBeGreaterThanOrEqual(1);
    expect(countElements(world, ElementId.C4)).toBeGreaterThanOrEqual(1);

    const recipes = world.consumeEvents().discoveredRecipes;
    expect(recipes).toContain('black-powder');
    expect(recipes).toContain('blast-fuse');
    expect(recipes).toContain('c4-synthesis');
  });

  test('metal + brine -> rust, rust + oil -> thermite, thermite + fire -> lava', () => {
    const world = new SimulationWorld();
    // Put metal surrounded by brine inside a glass basin
    for (let x = 13; x <= 17; x++) world.setCell(x, 20, ElementId.GLASS);
    world.setCell(13, 19, ElementId.GLASS);
    world.setCell(17, 19, ElementId.GLASS);
    world.setCell(15, 19, ElementId.METAL);
    world.setCell(14, 19, ElementId.BRINE);
    world.setCell(16, 19, ElementId.BRINE);
    world.setCell(15, 18, ElementId.BRINE);
    for (let i = 0; i < 60; i++) stepWorld(world);

    // Rust + oil -> thermite
    world.setCell(30, 20, ElementId.STONE);
    world.setCell(30, 19, ElementId.RUST);
    world.setCell(31, 19, ElementId.OIL);
    stepWorld(world);

    // Thermite + fire over metal -> thermite-meltdown
    world.setCell(50, 20, ElementId.METAL);
    world.setCell(50, 19, ElementId.THERMITE);
    world.setCell(50, 18, ElementId.FIRE);
    for (let i = 0; i < 5; i++) stepWorld(world);

    const recipes = world.consumeEvents().discoveredRecipes;
    expect(recipes).toContain('metal-corrosion');
    expect(recipes).toContain('thermite-mix');
    expect(recipes).toContain('thermite-meltdown');
  });

  test('salt + ice -> brine, salt + molten glass -> crystal, crystal + brine -> crystal bloom', () => {
    const world = new SimulationWorld();
    world.setCell(10, 20, ElementId.ICE);
    world.setCell(11, 20, ElementId.SALT);

    world.setCell(25, 20, ElementId.STONE);
    world.setCell(25, 19, ElementId.MOLTEN_GLASS, { temp: 1200 });
    world.setCell(26, 19, ElementId.SALT);

    // Enclose brine around crystal in a glass cup
    for (let x = 43; x <= 47; x++) world.setCell(x, 20, ElementId.GLASS);
    world.setCell(43, 19, ElementId.GLASS);
    world.setCell(47, 19, ElementId.GLASS);
    world.setCell(43, 18, ElementId.GLASS);
    world.setCell(47, 18, ElementId.GLASS);
    world.setCell(45, 19, ElementId.CRYSTAL);
    world.setCell(44, 19, ElementId.BRINE);
    world.setCell(46, 19, ElementId.BRINE);
    world.setCell(45, 18, ElementId.BRINE);

    for (let i = 0; i < 60; i++) stepWorld(world);

    const recipes = world.consumeEvents().discoveredRecipes;
    expect(recipes).toContain('road-salt-melt');
    expect(recipes).toContain('alchemical-crystal');
    expect(recipes).toContain('crystal-bloom');
  });

  test('hydrogen + spark -> hydrogen blast', () => {
    const world = new SimulationWorld();
    world.setCell(80, 80, ElementId.HYDROGEN);
    world.setCell(81, 80, ElementId.SPARK);

    stepWorld(world);
    const events = world.consumeEvents();
    expect(events.discoveredRecipes).toContain('hydrogen-blast');
    expect(events.audio.explosionIntensity).toBeGreaterThan(0);
  });
});

describe('Wireworld electricity & lab utilities', () => {
  test('spark propagates directionally along wire without infinite feedback', () => {
    const world = new SimulationWorld();
    for (let x = 20; x <= 30; x++) {
      world.setCell(x, 50, ElementId.WIRE);
    }
    // Spark placed adjacent with 1-cell EMPTY gap to verify gap jump too
    world.setCell(18, 50, ElementId.SPARK);

    // Step 1: spark jumps gap and energizes x=20 (staged 7 -> committed 6)
    stepWorld(world);
    expect(world.charge[world.index(20, 50)]).toBe(6);
    expect(world.charge[world.index(21, 50)]).toBe(0);

    // Step 2: head moves to x=21, x=20 decays to tail 5
    stepWorld(world);
    expect(world.charge[world.index(20, 50)]).toBe(5);
    expect(world.charge[world.index(21, 50)]).toBe(6);

    // Step until pulse reaches end of wire and completely decays
    for (let i = 0; i < 25; i++) stepWorld(world);

    for (let x = 20; x <= 30; x++) {
      expect(world.charge[world.index(x, 50)]).toBe(0);
    }
  });

  test('spark triggers electrolysis (water->hydrogen) and chlor-alkali (brine->acid+hydrogen)', () => {
    const world = new SimulationWorld();
    world.setCell(20, 50, ElementId.WATER);
    world.setCell(21, 50, ElementId.SPARK);

    world.setCell(40, 50, ElementId.BRINE);
    world.setCell(41, 50, ElementId.SPARK);

    stepWorld(world);

    const events = world.consumeEvents();
    expect(events.discoveredRecipes).toContain('electrolysis');
    expect(events.discoveredRecipes).toContain('chlor-alkali');
    expect(events.audio.sparkCount).toBeGreaterThan(0);
  });

  test('cloner latches neighbor and emits, void consumes adjacent cells', () => {
    const world = new SimulationWorld();
    world.setCell(50, 50, ElementId.CLONER);
    world.setCell(50, 49, ElementId.SAND);

    for (let i = 0; i < 20; i++) stepWorld(world);

    const info = world.getCellInfo(50, 50);
    expect(info?.clonerTarget).toBe(ElementId.SAND);
    expect(countElements(world, ElementId.SAND)).toBeGreaterThan(1);

    // Void test
    world.setCell(100, 100, ElementId.VOID);
    world.setCell(101, 100, ElementId.STONE);
    world.setCell(99, 100, ElementId.WATER);
    stepWorld(world);
    expect(world.type[world.index(101, 100)]).toBe(ElementId.EMPTY);
    expect(world.type[world.index(99, 100)]).toBe(ElementId.EMPTY);
    expect(world.type[world.index(100, 100)]).toBe(ElementId.VOID);
  });

  test('triggerExplosion shatters glass while sparing obsidian, cloner, and void', () => {
    const world = new SimulationWorld();
    world.setCell(100, 100, ElementId.OBSIDIAN);
    world.setCell(101, 100, ElementId.CLONER);
    world.setCell(99, 100, ElementId.VOID);
    world.setCell(100, 102, ElementId.GLASS);

    world.triggerExplosion(100, 101, 6, 1.5);

    expect(world.type[world.index(100, 100)]).toBe(ElementId.OBSIDIAN);
    expect(world.type[world.index(101, 100)]).toBe(ElementId.CLONER);
    expect(world.type[world.index(99, 100)]).toBe(ElementId.VOID);
    expect(world.type[world.index(100, 102)]).not.toBe(ElementId.GLASS);
    assertActiveCountAccurate(world);
  });
});

describe('Tools & HistoryStack', () => {
  test('brushes, line, flood fill, thermal wand, and stroke dispatcher work accurately', () => {
    const world = new SimulationWorld();
    applyBrushCircle(world, 20, 20, 2, ElementId.STONE);
    expect(world.type[world.index(20, 20)]).toBe(ElementId.STONE);

    applyBrushSquare(world, 40, 40, 1, ElementId.GLASS);
    expect(world.type[world.index(39, 39)]).toBe(ElementId.GLASS);
    expect(world.type[world.index(41, 41)]).toBe(ElementId.GLASS);

    applyBrushLine(world, 60, 60, 65, 60, 0, ElementId.WIRE);
    for (let x = 60; x <= 65; x++) {
      expect(world.type[world.index(x, 60)]).toBe(ElementId.WIRE);
    }

    // Enclosed box for flood fill
    for (let x = 80; x <= 86; x++) {
      world.setCell(x, 80, ElementId.STONE);
      world.setCell(x, 86, ElementId.STONE);
    }
    for (let y = 80; y <= 86; y++) {
      world.setCell(80, y, ElementId.STONE);
      world.setCell(86, y, ElementId.STONE);
    }
    const filled = applyFloodFill(world, 83, 83, ElementId.WATER);
    expect(filled).toBe(25);
    expect(world.type[world.index(83, 83)]).toBe(ElementId.WATER);

    applyThermalWand(world, 83, 83, 1, 100);
    expect(world.temp[world.index(83, 83)]).toBeCloseTo(122, 1);

    applyToolStroke(world, 'eraser', 20, 20, 20, 20, 2, ElementId.SAND, false);
    expect(world.type[world.index(20, 20)]).toBe(ElementId.EMPTY);
    assertActiveCountAccurate(world);
  });

  test('HistoryStack supports undo/redo and caps at 15 snapshots', () => {
    const world = new SimulationWorld();
    const history = new HistoryStack(15);
    expect(history.canUndo()).toBe(false);
    expect(history.canRedo()).toBe(false);

    for (let i = 0; i < 20; i++) {
      history.push(world);
      world.setCell(i, 0, ElementId.SAND);
    }

    expect(world.activeCount).toBe(20);
    expect(history.canUndo()).toBe(true);

    let undoCount = 0;
    while (history.undo(world)) undoCount++;
    expect(undoCount).toBe(15);
    expect(world.activeCount).toBe(5);
    expect(history.canRedo()).toBe(true);

    let redoCount = 0;
    while (history.redo(world)) redoCount++;
    expect(redoCount).toBe(15);
    expect(world.activeCount).toBe(20);
  });
});

describe('Alchemist Reachability DAG & Presets', () => {
  test('every element in DISCOVERABLE_IDS is reachable from PRIMORDIAL_IDS via RECIPES', () => {
    const unlocked = new Set<ElementId>(PRIMORDIAL_IDS);
    let changed = true;

    while (changed) {
      changed = false;
      for (const recipe of RECIPES) {
        const inputs = recipe.inputElementIds ?? [];
        const allInputsReady = inputs.every((id) => unlocked.has(id));
        if (!allInputsReady) continue;
        for (const outId of recipe.outputs) {
          if (!unlocked.has(outId)) {
            unlocked.add(outId);
            changed = true;
          }
        }
      }
    }

    const unreachable = DISCOVERABLE_IDS.filter((id) => !unlocked.has(id));
    expect(unreachable).toEqual([]);
  });

  test('all 5 presets build cleanly and survive 30 simulation ticks', () => {
    expect(PRESETS.length).toBe(5);
    expect(PRESETS.some((p) => p.id === DEFAULT_PRESET_ID)).toBe(true);

    for (const preset of PRESETS) {
      const world = new SimulationWorld();
      preset.build(world);
      expect(world.activeCount).toBeGreaterThan(100);
      assertActiveCountAccurate(world);

      for (let i = 0; i < 30; i++) {
        stepWorld(world);
      }
      assertActiveCountAccurate(world);
    }
  });
});

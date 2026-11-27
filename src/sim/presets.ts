import type { ISimulationWorld, PresetDef, SetCellOptions } from './contracts';
import { ElementId } from './elements';

export const DEFAULT_PRESET_ID = 'alchemists-crucible';

function fillRect(
  world: ISimulationWorld,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  element: ElementId,
  opts?: SetCellOptions
): void {
  const minX = Math.max(0, Math.min(x0, x1));
  const maxX = Math.min(world.width - 1, Math.max(x0, x1));
  const minY = Math.max(0, Math.min(y0, y1));
  const maxY = Math.min(world.height - 1, Math.max(y0, y1));
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      world.setCell(x, y, element, opts);
    }
  }
}

function drawLine(
  world: ISimulationWorld,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  element: ElementId,
  thickness = 1,
  opts?: SetCellOptions
): void {
  let ix0 = Math.round(x0);
  let iy0 = Math.round(y0);
  const ix1 = Math.round(x1);
  const iy1 = Math.round(y1);
  const dx = Math.abs(ix1 - ix0);
  const dy = Math.abs(iy1 - iy0);
  const sx = ix0 < ix1 ? 1 : -1;
  const sy = iy0 < iy1 ? 1 : -1;
  let err = dx - dy;

  while (true) {
    const r = Math.floor(thickness / 2);
    for (let oy = -r; oy <= r; oy++) {
      for (let ox = -r; ox <= r; ox++) {
        world.setCell(ix0 + ox, iy0 + oy, element, opts);
      }
    }
    if (ix0 === ix1 && iy0 === iy1) break;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      ix0 += sx;
    }
    if (e2 < dx) {
      err += dx;
      iy0 += sy;
    }
  }
}

function fillCircle(
  world: ISimulationWorld,
  cx: number,
  cy: number,
  radius: number,
  element: ElementId,
  opts?: SetCellOptions
): void {
  const r = Math.ceil(radius);
  const rSq = radius * radius;
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy <= rSq) {
        world.setCell(cx + dx, cy + dy, element, opts);
      }
    }
  }
}

export const PRESETS: readonly PresetDef[] = [
  {
    id: 'alchemists-crucible',
    name: "Alchemist's Crucible",
    subtitle: 'Botany, Distillation & Spark',
    description:
      'A terraced obsidian laboratory with sprouting vines, a lava-heated brine still, cloner fountain, and layered fluids.',
    accent: '#f59e0b',
    build: (world) => {
      world.clear();

      // Bedrock floor
      fillRect(world, 0, 214, 359, 224, ElementId.OBSIDIAN);
      fillRect(world, 12, 208, 347, 213, ElementId.STONE);

      // Left terraced garden & brazier
      fillRect(world, 20, 178, 96, 207, ElementId.STONE);
      fillRect(world, 26, 174, 90, 196, ElementId.EMPTY);
      fillRect(world, 26, 184, 90, 198, ElementId.WATER);
      for (let sx = 32; sx <= 84; sx += 8) {
        world.setCell(sx, 179, ElementId.SEED);
      }
      // Brazier above left terrace
      fillRect(world, 34, 132, 74, 136, ElementId.STONE);
      fillRect(world, 40, 124, 68, 131, ElementId.WOOD);
      fillRect(world, 46, 118, 62, 123, ElementId.FIRE);

      // Center glass crucible heated by lava hearth
      fillRect(world, 146, 184, 206, 207, ElementId.OBSIDIAN);
      fillRect(world, 152, 188, 200, 203, ElementId.LAVA);
      // Glass retort sitting above lava
      fillRect(world, 148, 134, 204, 182, ElementId.GLASS);
      fillRect(world, 153, 134, 199, 177, ElementId.EMPTY);
      fillRect(world, 153, 154, 199, 177, ElementId.BRINE);

      // Cloner fountain feeding into void basin
      fillRect(world, 172, 48, 180, 52, ElementId.CLONER);
      world.setCell(176, 53, ElementId.WATER);
      drawLine(world, 140, 88, 168, 98, ElementId.METAL, 2);
      drawLine(world, 212, 88, 184, 98, ElementId.METAL, 2);
      fillRect(world, 118, 194, 136, 207, ElementId.VOID);

      // Right density column & wire spark trigger
      fillRect(world, 244, 128, 326, 207, ElementId.GLASS);
      fillRect(world, 249, 128, 321, 202, ElementId.EMPTY);
      fillRect(world, 249, 186, 321, 202, ElementId.SAND);
      fillRect(world, 249, 168, 321, 185, ElementId.WATER);
      fillRect(world, 249, 152, 321, 167, ElementId.OIL);

      // Wire circuit bridge on upper right
      drawLine(world, 252, 74, 316, 74, ElementId.WIRE, 2);
      drawLine(world, 316, 74, 316, 108, ElementId.WIRE, 2);
      fillRect(world, 306, 108, 326, 118, ElementId.SAND);
      world.setCell(252, 74, ElementId.SPARK);
    },
  },
  {
    id: 'volcanic-island',
    name: 'Volcanic Island',
    subtitle: 'Magma Caldera & Twin Seas',
    description:
      'A basalt mountain brimming with molten lava between twin ocean basins, sandy shores, and glacial icebergs.',
    accent: '#ff5c16',
    build: (world) => {
      world.clear();

      // Deep seabed
      fillRect(world, 0, 212, 359, 224, ElementId.OBSIDIAN);
      fillRect(world, 0, 198, 359, 211, ElementId.STONE);

      // Volcano cone in center
      for (let y = 78; y <= 198; y++) {
        const progress = (y - 78) / 120;
        const halfW = Math.round(18 + progress * 72);
        fillRect(world, 180 - halfW, y, 180 + halfW, y, ElementId.STONE);
      }
      // Hollow caldera filled with lava
      for (let y = 78; y <= 156; y++) {
        const halfW = Math.round(11 + ((y - 78) / 78) * 18);
        fillRect(
          world,
          180 - halfW,
          y,
          180 + halfW,
          y,
          y > 96 ? ElementId.LAVA : ElementId.EMPTY
        );
      }
      // Obsidian rim lining & volcanic fire plumes
      drawLine(world, 164, 78, 168, 115, ElementId.OBSIDIAN, 2);
      drawLine(world, 196, 78, 192, 115, ElementId.OBSIDIAN, 2);
      fillRect(world, 172, 86, 188, 95, ElementId.FIRE);

      // Twin ocean basins
      fillRect(world, 0, 150, 96, 197, ElementId.WATER);
      fillRect(world, 264, 150, 359, 197, ElementId.WATER);

      // Sandy beaches & seeds
      for (let x = 86; x <= 118; x++) {
        const top = 160 - Math.round(((x - 86) / 32) * 14);
        fillRect(world, x, top, x, 197, ElementId.SAND);
      }
      for (let x = 242; x <= 274; x++) {
        const top = 146 + Math.round(((x - 242) / 32) * 14);
        fillRect(world, x, top, x, 197, ElementId.SAND);
      }
      world.setCell(94, 154, ElementId.SEED);
      world.setCell(266, 154, ElementId.SEED);

      // Floating icebergs on far flanks
      fillCircle(world, 34, 152, 14, ElementId.ICE);
      fillCircle(world, 324, 152, 14, ElementId.ICE);
    },
  },
  {
    id: 'spark-detonator',
    name: 'Spark Detonator',
    subtitle: 'Wireworld Pulse & Ordnance',
    description:
      'High-voltage copper traces driving electrolysis cells, sand fusion, and timed pyrotechnic fuse chains.',
    accent: '#38bdf8',
    build: (world) => {
      world.clear();

      // Reinforced obsidian test range
      fillRect(world, 0, 214, 359, 224, ElementId.OBSIDIAN);
      fillRect(world, 0, 0, 8, 213, ElementId.OBSIDIAN);
      fillRect(world, 351, 0, 359, 213, ElementId.OBSIDIAN);

      // Upper electrolysis trough
      fillRect(world, 36, 76, 128, 108, ElementId.GLASS);
      fillRect(world, 40, 76, 124, 104, ElementId.EMPTY);
      fillRect(world, 40, 86, 124, 104, ElementId.WATER);
      drawLine(world, 24, 52, 66, 52, ElementId.WIRE, 2);
      drawLine(world, 66, 52, 66, 90, ElementId.WIRE, 2);
      world.setCell(24, 52, ElementId.SPARK);

      // Sand lightning anvil in center
      fillRect(world, 154, 118, 206, 124, ElementId.METAL);
      fillRect(world, 160, 102, 200, 117, ElementId.SAND);
      drawLine(world, 140, 44, 180, 44, ElementId.WIRE, 2);
      drawLine(world, 180, 44, 180, 101, ElementId.WIRE, 2);
      world.setCell(140, 44, ElementId.SPARK);

      // Lower ordnance bunkers with long fuse line
      fillRect(world, 36, 174, 110, 213, ElementId.OBSIDIAN);
      fillRect(world, 42, 180, 104, 207, ElementId.EMPTY);
      fillRect(world, 46, 186, 98, 207, ElementId.GUNPOWDER);

      fillRect(world, 244, 170, 324, 213, ElementId.OBSIDIAN);
      fillRect(world, 250, 176, 318, 207, ElementId.EMPTY);
      fillRect(world, 256, 186, 312, 207, ElementId.C4);

      // Fuse bridge linking center spark to bunkers
      drawLine(world, 104, 182, 256, 182, ElementId.FUSE, 2);
      drawLine(world, 180, 125, 180, 182, ElementId.WIRE, 2);
    },
  },
  {
    id: 'acid-foundry',
    name: 'Acid Foundry',
    subtitle: 'Caustic Vats & Crystal Growth',
    description:
      'Glass chemical retorts dripping emerald acid through sacrificial iron and stone baffles above crystal brine tanks.',
    accent: '#4ade80',
    build: (world) => {
      world.clear();

      fillRect(world, 0, 214, 359, 224, ElementId.OBSIDIAN);

      // Upper glass acid reservoir with thin metal plug
      fillRect(world, 62, 34, 146, 86, ElementId.GLASS);
      fillRect(world, 67, 34, 141, 81, ElementId.EMPTY);
      fillRect(world, 67, 46, 141, 79, ElementId.ACID);
      // Sacrificial metal valve at bottom of glass tank
      fillRect(world, 96, 82, 112, 86, ElementId.METAL);

      // Cascading baffles of wood, metal, and stone underneath
      fillRect(world, 52, 114, 156, 122, ElementId.WOOD);
      fillRect(world, 42, 146, 166, 154, ElementId.METAL);
      fillRect(world, 36, 178, 172, 188, ElementId.STONE);

      // Bottom void drain
      fillRect(world, 56, 206, 152, 213, ElementId.VOID);

      // Right crystal-growing brine tank
      fillRect(world, 214, 118, 326, 213, ElementId.GLASS);
      fillRect(world, 219, 118, 321, 207, ElementId.EMPTY);
      fillRect(world, 219, 146, 321, 207, ElementId.BRINE);
      fillCircle(world, 250, 201, 5, ElementId.CRYSTAL);
      fillCircle(world, 290, 201, 6, ElementId.CRYSTAL);

      // Cloner dripping brine into tank
      fillRect(world, 266, 54, 274, 58, ElementId.CLONER);
      world.setCell(270, 59, ElementId.BRINE);
    },
  },
  {
    id: 'cryo-terrarium',
    name: 'Cryo Terrarium',
    subtitle: 'Liquid N2 & Alpine Biosphere',
    description:
      'Sub-zero cryogenic waterfalls freezing oil to wax and steam to snow alongside a sheltered botanical glass dome.',
    accent: '#67e8f9',
    build: (world) => {
      world.clear();

      fillRect(world, 0, 214, 359, 224, ElementId.OBSIDIAN);
      fillRect(world, 12, 208, 347, 213, ElementId.STONE);

      // Cryogenic Liquid N2 basin on upper left
      fillRect(world, 28, 42, 134, 92, ElementId.OBSIDIAN);
      fillRect(world, 33, 42, 129, 86, ElementId.EMPTY);
      fillRect(world, 33, 56, 129, 86, ElementId.LIQUID_NITROGEN, { temp: -196 });

      // Oil pool under ice arch
      fillRect(world, 30, 146, 146, 207, ElementId.STONE);
      fillRect(world, 36, 146, 140, 201, ElementId.EMPTY);
      fillRect(world, 36, 174, 140, 201, ElementId.OIL);
      fillRect(world, 52, 122, 124, 132, ElementId.ICE, { temp: -30 });

      // Steam vent meeting cold air in center
      fillRect(world, 166, 190, 204, 207, ElementId.STONE);
      fillRect(world, 172, 194, 198, 204, ElementId.LAVA);
      fillRect(world, 172, 168, 198, 186, ElementId.WATER);
      fillRect(world, 164, 92, 206, 102, ElementId.ICE, { temp: -45 });

      // Right botanical glass dome
      fillRect(world, 228, 118, 336, 207, ElementId.GLASS);
      fillRect(world, 233, 123, 331, 202, ElementId.EMPTY);
      fillRect(world, 233, 184, 331, 202, ElementId.WATER);
      for (let px = 246; px <= 318; px += 12) {
        fillRect(world, px, 166, px + 1, 183, ElementId.PLANT);
      }
      // Salt crystals resting on an ice shelf above dome
      fillRect(world, 250, 74, 314, 82, ElementId.ICE, { temp: -15 });
      fillRect(world, 260, 66, 304, 73, ElementId.SALT);
    },
  },
];

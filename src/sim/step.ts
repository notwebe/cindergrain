import { AMBIENT_TEMP, MAX_TEMP, MIN_TEMP } from './contracts';
import { ELEMENTS, ElementId, getElementDef } from './elements';
import type { SimulationWorld } from './world';

const DIRS_4: readonly [number, number][] = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];

const DIRS_8: readonly [number, number][] = [
  [-1, -1],
  [0, -1],
  [1, -1],
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
];

function isConductiveElement(el: number): boolean {
  return (
    el === ElementId.WIRE ||
    el === ElementId.METAL ||
    el === ElementId.WATER ||
    el === ElementId.BRINE ||
    el === ElementId.ACID
  );
}

function isWireOrMetal(el: number): boolean {
  return el === ElementId.WIRE || el === ElementId.METAL;
}

function isIgnitableBySparkOrFire(el: number): boolean {
  return (
    el === ElementId.GUNPOWDER ||
    el === ElementId.C4 ||
    el === ElementId.HYDROGEN ||
    el === ElementId.FUSE ||
    el === ElementId.THERMITE ||
    el === ElementId.OIL
  );
}

function clampTemp(v: number): number {
  if (v < MIN_TEMP) return MIN_TEMP;
  if (v > MAX_TEMP) return MAX_TEMP;
  return v;
}

function spawnAdjacent(
  world: SimulationWorld,
  x: number,
  y: number,
  element: ElementId,
  temp?: number
): boolean {
  for (let i = 0; i < DIRS_4.length; i++) {
    const [dx, dy] = DIRS_4[i]!;
    const nx = x + dx;
    const ny = y + dy;
    if (world.inBounds(nx, ny) && world.type[world.index(nx, ny)] === ElementId.EMPTY) {
      world.setCell(nx, ny, element, temp !== undefined ? { temp } : undefined);
      return true;
    }
  }
  return false;
}

function igniteCell(world: SimulationWorld, x: number, y: number, el: ElementId): void {
  switch (el) {
    case ElementId.GUNPOWDER:
      world.triggerExplosion(x, y, 7, 1.0);
      break;
    case ElementId.C4:
      world.triggerExplosion(x, y, 14, 1.8);
      break;
    case ElementId.HYDROGEN: {
      world.recordRecipe('hydrogen-blast');
      world.triggerExplosion(x, y, 4, 0.45);
      spawnAdjacent(world, x, y, ElementId.STEAM, 220);
      break;
    }
    case ElementId.FUSE: {
      const idx = world.index(x, y);
      if (world.life[idx] === 0) {
        world.life[idx] = 4;
      }
      world.temp[idx] = Math.max(world.temp[idx]!, 380);
      break;
    }
    case ElementId.THERMITE: {
      const idx = world.index(x, y);
      if (world.life[idx] === 0) {
        world.life[idx] = 18;
      }
      world.temp[idx] = 2200;
      world.audioEvents.fireCount++;
      break;
    }
    case ElementId.OIL:
      world.setCell(x, y, ElementId.FIRE, { temp: 900 });
      world.audioEvents.fireCount++;
      break;
    case ElementId.WOOD:
    case ElementId.PLANT:
    case ElementId.SEED:
    case ElementId.WAX:
      world.setCell(x, y, ElementId.FIRE, { temp: 750 });
      world.recordRecipe('wood-burn');
      world.audioEvents.fireCount++;
      break;
    default:
      break;
  }
}

function runHeatDiffusion(world: SimulationWorld): void {
  const { width, height, type, temp, tempNext } = world;

  for (let y = 0; y < height; y++) {
    const rowOffset = y * width;
    for (let x = 0; x < width; x++) {
      const idx = rowOffset + x;
      const el = type[idx]!;
      const t = temp[idx]!;
      const k = ELEMENTS[el]!.thermalConductivity;

      let flux = 0;

      if (x > 0) {
        const nIdx = idx - 1;
        const kN = ELEMENTS[type[nIdx]!]!.thermalConductivity;
        flux += (k < kN ? k : kN) * (temp[nIdx]! - t);
      }
      if (x < width - 1) {
        const nIdx = idx + 1;
        const kN = ELEMENTS[type[nIdx]!]!.thermalConductivity;
        flux += (k < kN ? k : kN) * (temp[nIdx]! - t);
      }
      if (y > 0) {
        const nIdx = idx - width;
        const kN = ELEMENTS[type[nIdx]!]!.thermalConductivity;
        flux += (k < kN ? k : kN) * (temp[nIdx]! - t);
      }
      if (y < height - 1) {
        const nIdx = idx + width;
        const kN = ELEMENTS[type[nIdx]!]!.thermalConductivity;
        flux += (k < kN ? k : kN) * (temp[nIdx]! - t);
      }

      let nextT = t + flux * 0.22;

      if (el === ElementId.EMPTY || el === ElementId.SMOKE || el === ElementId.TOXIC_GAS) {
        nextT += (AMBIENT_TEMP - nextT) * 0.05;
      } else if (el === ElementId.STEAM) {
        nextT += (AMBIENT_TEMP - nextT) * 0.015;
      } else if (el === ElementId.FIRE) {
        if (nextT < 700) nextT = 700;
      }

      tempNext[idx] = clampTemp(nextT);
    }
  }

  temp.set(tempNext);
}

function runPhaseTransitions(world: SimulationWorld): void {
  const { width, height, type, temp, life, colorSeed } = world;

  for (let y = 0; y < height; y++) {
    const rowOffset = y * width;
    for (let x = 0; x < width; x++) {
      const idx = rowOffset + x;
      const el = type[idx]! as ElementId;
      if (el === ElementId.EMPTY) continue;

      const t = temp[idx]!;

      switch (el) {
        case ElementId.WATER: {
          // Check volcanic quench first so water touching lava forms obsidian instead of boiling away prematurely
          let quenchedLava = false;
          for (let i = 0; i < DIRS_4.length; i++) {
            const [dx, dy] = DIRS_4[i]!;
            const nx = x + dx;
            const ny = y + dy;
            if (!world.inBounds(nx, ny)) continue;
            if (type[world.index(nx, ny)] === ElementId.LAVA) {
              world.setCell(nx, ny, ElementId.OBSIDIAN, { temp: 120 });
              world.setCell(x, y, ElementId.STEAM, { temp: 135 });
              world.recordRecipe('obsidian-quench');
              world.audioEvents.sizzleCount++;
              quenchedLava = true;
              break;
            }
          }
          if (quenchedLava) break;

          if (t < 0) {
            world.setCell(x, y, ElementId.ICE, { temp: t });
            world.recordRecipe('water-freeze');
          } else if (t > 100) {
            world.setCell(x, y, ElementId.STEAM, { temp: Math.max(t, 112) });
            world.recordRecipe('water-boil');
            world.audioEvents.sizzleCount++;
          }
          break;
        }

        case ElementId.ICE:
          if (t > 0.5) {
            world.setCell(x, y, ElementId.WATER, { temp: t });
          } else if (t < -140) {
            world.setCell(x, y, ElementId.LIQUID_NITROGEN, { temp: Math.min(t, -190) });
            world.recordRecipe('cryo-condense');
          }
          break;

        case ElementId.STEAM:
          if (t < 0) {
            world.setCell(x, y, ElementId.SNOW, { temp: t });
            world.recordRecipe('steam-snow');
          } else if (life[idx] === 0 && t < 75) {
            if ((colorSeed[idx]! % 3) === 0) {
              world.setCell(x, y, ElementId.WATER, { temp: Math.max(t, 20) });
            } else {
              world.setCell(x, y, ElementId.EMPTY, { temp: t });
            }
          }
          break;

        case ElementId.SNOW:
          if (t > 1) {
            world.setCell(x, y, ElementId.WATER, { temp: t });
          }
          break;

        case ElementId.BRINE:
          if (t > 102) {
            world.setCell(x, y, ElementId.SALT, { temp: t });
            if (y > 0 && type[idx - width] === ElementId.EMPTY) {
              world.setCell(x, y - 1, ElementId.STEAM, { temp: Math.max(t, 110) });
            } else {
              spawnAdjacent(world, x, y, ElementId.STEAM, Math.max(t, 110));
            }
            world.recordRecipe('brine-evaporate');
            world.audioEvents.sizzleCount++;
          }
          break;

        case ElementId.OIL:
          if (t < -15) {
            world.setCell(x, y, ElementId.WAX, { temp: t });
            world.recordRecipe('oil-solidify');
          } else if (t > 260) {
            igniteCell(world, x, y, ElementId.OIL);
          }
          break;

        case ElementId.WAX:
          if (t > 220) {
            igniteCell(world, x, y, ElementId.WAX);
          }
          break;

        case ElementId.STONE:
          if (t > 1200) {
            world.setCell(x, y, ElementId.LAVA, { temp: Math.max(t, 1250) });
            world.recordRecipe('stone-melt');
          }
          break;

        case ElementId.LAVA:
          if (t < 700) {
            world.setCell(x, y, ElementId.STONE, { temp: t });
          }
          break;

        case ElementId.SAND:
          if (t > 1100) {
            world.setCell(x, y, ElementId.MOLTEN_GLASS, { temp: Math.max(t, 1150) });
            world.recordRecipe('fulgurite-glass');
          }
          break;

        case ElementId.MOLTEN_GLASS:
          if (t < 600) {
            world.setCell(x, y, ElementId.GLASS, { temp: t });
            world.recordRecipe('glass-anneal');
          }
          break;

        case ElementId.LIQUID_NITROGEN: {
          // Strongly chill 4-neighbors
          for (let i = 0; i < DIRS_4.length; i++) {
            const [dx, dy] = DIRS_4[i]!;
            const nx = x + dx;
            const ny = y + dy;
            if (!world.inBounds(nx, ny)) continue;
            const nIdx = world.index(nx, ny);
            if (temp[nIdx]! > -190) {
              temp[nIdx] = clampTemp(temp[nIdx]! - (temp[nIdx]! - -196) * 0.2);
            }
          }
          if (t > -185) {
            const evapChance = t > -100 ? 0.14 : 0.025;
            if (Math.random() < evapChance) {
              world.setCell(x, y, ElementId.EMPTY, { temp: Math.min(t, -20) });
            }
          }
          break;
        }

        case ElementId.GUNPOWDER:
          if (t > 180) {
            igniteCell(world, x, y, ElementId.GUNPOWDER);
          }
          break;

        case ElementId.HYDROGEN:
          if (t > 180) {
            igniteCell(world, x, y, ElementId.HYDROGEN);
          }
          break;

        case ElementId.WOOD:
        case ElementId.PLANT:
        case ElementId.SEED:
          if (t > 260) {
            const burnChance = el === ElementId.WOOD ? 0.12 : 0.24;
            if (Math.random() < burnChance) {
              const roll = Math.random();
              if (roll < 0.48) {
                world.setCell(x, y, ElementId.ASH, { temp: 160 });
              } else if (roll < 0.82) {
                world.setCell(x, y, ElementId.SMOKE, { temp: 180 });
              } else {
                world.setCell(x, y, ElementId.FIRE, { temp: 750 });
              }
              world.recordRecipe('wood-burn');
              world.audioEvents.fireCount++;
            } else {
              spawnAdjacent(world, x, y, ElementId.FIRE, 820);
            }
          }
          break;

        case ElementId.FUSE:
          if (t > 260 && life[idx] === 0) {
            life[idx] = 4;
          }
          break;

        case ElementId.C4:
          if (t > 360) {
            igniteCell(world, x, y, ElementId.C4);
          }
          break;

        case ElementId.THERMITE:
          if (t > 650 && life[idx] === 0) {
            igniteCell(world, x, y, ElementId.THERMITE);
          }
          break;

        default:
          break;
      }
    }
  }
}

function runElectricityPass(world: SimulationWorld): void {
  const { width, height, type, charge, temp } = world;

  // Stage head propagation and spark/charge reactions
  for (let y = 0; y < height; y++) {
    const rowOffset = y * width;
    for (let x = 0; x < width; x++) {
      const idx = rowOffset + x;
      const el = type[idx]! as ElementId;
      if (el === ElementId.EMPTY) continue;

      const ch = charge[idx]!;
      const isHead = ch === 6;
      const isSpark = el === ElementId.SPARK;

      if (!isHead && !isSpark) continue;

      // Check 8-connected neighbors
      for (let i = 0; i < DIRS_8.length; i++) {
        const [dx, dy] = DIRS_8[i]!;
        const nx = x + dx;
        const ny = y + dy;
        if (!world.inBounds(nx, ny)) continue;

        const nIdx = world.index(nx, ny);
        const nEl = type[nIdx]! as ElementId;

        if (isHead && isConductiveElement(nEl) && charge[nIdx] === 0) {
          charge[nIdx] = 7;
        }

        if (isSpark && isWireOrMetal(nEl) && charge[nIdx] === 0 && ch === 6) {
          charge[nIdx] = 7;
          world.audioEvents.sparkCount++;
        }

        // Spark jumping 1-cell EMPTY gap to WIRE/METAL
        if (isSpark && ch === 6 && nEl === ElementId.EMPTY) {
          const jx = nx + dx;
          const jy = ny + dy;
          if (world.inBounds(jx, jy)) {
            const jIdx = world.index(jx, jy);
            const jEl = type[jIdx]!;
            if (isWireOrMetal(jEl) && charge[jIdx] === 0) {
              charge[jIdx] = 7;
              world.audioEvents.sparkCount++;
            }
          }
        }

        if (nEl === ElementId.WATER) {
          if (isSpark || el === ElementId.WATER || isWireOrMetal(el)) {
            world.setCell(nx, ny, ElementId.HYDROGEN, { temp: Math.max(temp[nIdx]!, 35) });
            world.recordRecipe('electrolysis');
            world.audioEvents.sparkCount++;
          }
        } else if (nEl === ElementId.BRINE) {
          if (isSpark || el === ElementId.BRINE || isWireOrMetal(el)) {
            world.setCell(nx, ny, ElementId.ACID, { temp: Math.max(temp[nIdx]!, 40) });
            if (ny > 0 && type[nIdx - width] === ElementId.EMPTY) {
              world.setCell(nx, ny - 1, ElementId.HYDROGEN, { temp: 35 });
            } else {
              spawnAdjacent(world, nx, ny, ElementId.HYDROGEN, 35);
            }
            world.recordRecipe('chlor-alkali');
            world.audioEvents.sparkCount++;
          }
        } else if (nEl === ElementId.SAND) {
          world.setCell(nx, ny, ElementId.MOLTEN_GLASS, { temp: 1250 });
          world.recordRecipe('fulgurite-glass');
          world.audioEvents.sparkCount++;
        } else if (isIgnitableBySparkOrFire(nEl)) {
          igniteCell(world, nx, ny, nEl);
          world.audioEvents.sparkCount++;
        }
      }

      // If water or brine itself carries a charge === 6 head, split it cleanly
      if (el === ElementId.WATER && isHead) {
        world.setCell(x, y, ElementId.HYDROGEN, { temp: Math.max(temp[idx]!, 35) });
        world.recordRecipe('electrolysis');
        world.audioEvents.sparkCount++;
      } else if (el === ElementId.BRINE && isHead) {
        world.setCell(x, y, ElementId.ACID, { temp: Math.max(temp[idx]!, 40) });
        if (y > 0 && type[idx - width] === ElementId.EMPTY) {
          world.setCell(x, y - 1, ElementId.HYDROGEN, { temp: 35 });
        } else {
          spawnAdjacent(world, x, y, ElementId.HYDROGEN, 35);
        }
        world.recordRecipe('chlor-alkali');
        world.audioEvents.sparkCount++;
      }
    }
  }

  // Commit staged charges and decay tails
  for (let i = 0; i < world.size; i++) {
    const ch = charge[i]!;
    if (ch === 7) {
      charge[i] = 6;
    } else if (ch >= 1 && ch <= 6) {
      charge[i] = ch - 1;
    }
  }
}

function handleSolidPowderLiquidReactions(
  world: SimulationWorld,
  x: number,
  y: number,
  idx: number,
  el: ElementId,
  tickStamp: number
): boolean {
  const { type, temp, life, updatedTick } = world;

  switch (el) {
    case ElementId.SEED: {
      for (let i = 0; i < DIRS_4.length; i++) {
        const [dx, dy] = DIRS_4[i]!;
        const nx = x + dx;
        const ny = y + dy;
        if (!world.inBounds(nx, ny)) continue;
        const nIdx = world.index(nx, ny);
        const nEl = type[nIdx]!;
        if (nEl === ElementId.WATER) {
          world.setCell(x, y, ElementId.PLANT);
          world.setCell(nx, ny, ElementId.EMPTY);
          world.recordRecipe('sprout-plant');
          updatedTick[idx] = tickStamp;
          return true;
        }
        if (nEl === ElementId.FIRE || nEl === ElementId.LAVA) {
          igniteCell(world, x, y, ElementId.SEED);
          return true;
        }
      }
      break;
    }

    case ElementId.PLANT: {
      let nearAsh = false;
      let waterNeighbor: [number, number] | null = null;
      for (let i = 0; i < DIRS_4.length; i++) {
        const [dx, dy] = DIRS_4[i]!;
        const nx = x + dx;
        const ny = y + dy;
        if (!world.inBounds(nx, ny)) continue;
        const nEl = type[world.index(nx, ny)]!;
        if (nEl === ElementId.FIRE || nEl === ElementId.LAVA) {
          igniteCell(world, x, y, ElementId.PLANT);
          return true;
        }
        if (nEl === ElementId.ASH) nearAsh = true;
        if (nEl === ElementId.WATER && waterNeighbor === null) {
          waterNeighbor = [nx, ny];
        }
        if (nEl === ElementId.GUNPOWDER) {
          world.setCell(x, y, ElementId.FUSE);
          world.setCell(nx, ny, ElementId.EMPTY);
          world.recordRecipe('blast-fuse');
          updatedTick[idx] = tickStamp;
          return true;
        }
      }

      if (waterNeighbor !== null) {
        const growChance = nearAsh ? 0.55 : 0.25;
        if (Math.random() < growChance) {
          const [wx, wy] = waterNeighbor;
          // Grow upward or outward into empty space, or replace water cell
          const gx = x + (Math.random() < 0.6 ? 0 : Math.random() < 0.5 ? -1 : 1);
          const gy = y - 1;
          if (world.inBounds(gx, gy) && type[world.index(gx, gy)] === ElementId.EMPTY) {
            world.setCell(gx, gy, ElementId.PLANT);
            world.setCell(wx, wy, ElementId.EMPTY);
            updatedTick[world.index(gx, gy)] = tickStamp;
          } else {
            world.setCell(wx, wy, ElementId.PLANT);
            updatedTick[world.index(wx, wy)] = tickStamp;
          }
          world.recordRecipe('sprout-plant');
        }
      }
      break;
    }

    case ElementId.WOOD: {
      for (let i = 0; i < DIRS_4.length; i++) {
        const [dx, dy] = DIRS_4[i]!;
        const nx = x + dx;
        const ny = y + dy;
        if (!world.inBounds(nx, ny)) continue;
        const nIdx = world.index(nx, ny);
        const nEl = type[nIdx]!;
        if (nEl === ElementId.FIRE || nEl === ElementId.LAVA) {
          temp[idx] = Math.max(temp[idx]!, 320);
          break;
        }
      }
      break;
    }

    case ElementId.ASH: {
      for (let i = 0; i < DIRS_4.length; i++) {
        const [dx, dy] = DIRS_4[i]!;
        const nx = x + dx;
        const ny = y + dy;
        if (!world.inBounds(nx, ny)) continue;
        const nEl = type[world.index(nx, ny)]!;
        if (nEl === ElementId.WATER) {
          world.setCell(nx, ny, ElementId.BRINE);
          world.setCell(x, y, ElementId.EMPTY);
          world.recordRecipe('mineral-brine');
          return true;
        }
        if (nEl === ElementId.SALT) {
          world.setCell(x, y, ElementId.GUNPOWDER);
          world.setCell(nx, ny, ElementId.EMPTY);
          world.recordRecipe('black-powder');
          updatedTick[idx] = tickStamp;
          return true;
        }
      }
      break;
    }

    case ElementId.SALT: {
      for (let i = 0; i < DIRS_4.length; i++) {
        const [dx, dy] = DIRS_4[i]!;
        const nx = x + dx;
        const ny = y + dy;
        if (!world.inBounds(nx, ny)) continue;
        const nEl = type[world.index(nx, ny)]!;
        if (nEl === ElementId.ASH) {
          world.setCell(x, y, ElementId.GUNPOWDER);
          world.setCell(nx, ny, ElementId.EMPTY);
          world.recordRecipe('black-powder');
          updatedTick[idx] = tickStamp;
          return true;
        }
        if (nEl === ElementId.MOLTEN_GLASS) {
          world.setCell(nx, ny, ElementId.CRYSTAL, { temp: 65 });
          world.setCell(x, y, ElementId.EMPTY);
          world.recordRecipe('alchemical-crystal');
          world.audioEvents.crystalCount++;
          return true;
        }
        if (nEl === ElementId.ICE) {
          world.setCell(nx, ny, ElementId.BRINE, { temp: -5 });
          world.setCell(x, y, ElementId.EMPTY);
          world.recordRecipe('road-salt-melt');
          return true;
        }
      }
      break;
    }

    case ElementId.LAVA: {
      for (let i = 0; i < DIRS_4.length; i++) {
        const [dx, dy] = DIRS_4[i]!;
        const nx = x + dx;
        const ny = y + dy;
        if (!world.inBounds(nx, ny)) continue;
        const nEl = type[world.index(nx, ny)]! as ElementId;
        if (nEl === ElementId.WATER || nEl === ElementId.ICE) {
          world.setCell(x, y, ElementId.OBSIDIAN, { temp: 120 });
          world.setCell(nx, ny, ElementId.STEAM, { temp: 135 });
          world.recordRecipe('obsidian-quench');
          world.audioEvents.sizzleCount++;
          updatedTick[idx] = tickStamp;
          return true;
        }
        if (nEl === ElementId.STONE && temp[idx]! > 1300) {
          temp[world.index(nx, ny)] = Math.min(MAX_TEMP, temp[world.index(nx, ny)]! + 30);
        } else if (isIgnitableBySparkOrFire(nEl)) {
          igniteCell(world, nx, ny, nEl);
        } else if (nEl === ElementId.WOOD || nEl === ElementId.PLANT || nEl === ElementId.SEED) {
          temp[world.index(nx, ny)] = Math.max(temp[world.index(nx, ny)]!, 400);
        }
      }
      break;
    }

    case ElementId.MOLTEN_GLASS: {
      for (let i = 0; i < DIRS_4.length; i++) {
        const [dx, dy] = DIRS_4[i]!;
        const nx = x + dx;
        const ny = y + dy;
        if (!world.inBounds(nx, ny)) continue;
        const nEl = type[world.index(nx, ny)]!;
        if (nEl === ElementId.SALT) {
          world.setCell(x, y, ElementId.CRYSTAL, { temp: 65 });
          world.setCell(nx, ny, ElementId.EMPTY);
          world.recordRecipe('alchemical-crystal');
          world.audioEvents.crystalCount++;
          updatedTick[idx] = tickStamp;
          return true;
        }
      }
      break;
    }

    case ElementId.METAL: {
      for (let i = 0; i < DIRS_4.length; i++) {
        const [dx, dy] = DIRS_4[i]!;
        const nx = x + dx;
        const ny = y + dy;
        if (!world.inBounds(nx, ny)) continue;
        const nEl = type[world.index(nx, ny)]!;
        if (nEl === ElementId.BRINE || nEl === ElementId.WATER) {
          const chance = nEl === ElementId.BRINE ? 0.12 : 0.015;
          if (Math.random() < chance) {
            world.setCell(x, y, ElementId.RUST);
            if (Math.random() < 0.35) {
              world.setCell(nx, ny, ElementId.EMPTY);
            }
            world.recordRecipe('metal-corrosion');
            updatedTick[idx] = tickStamp;
            return true;
          }
        }
      }
      break;
    }

    case ElementId.RUST: {
      for (let i = 0; i < DIRS_4.length; i++) {
        const [dx, dy] = DIRS_4[i]!;
        const nx = x + dx;
        const ny = y + dy;
        if (!world.inBounds(nx, ny)) continue;
        const nEl = type[world.index(nx, ny)]!;
        if (nEl === ElementId.OIL) {
          world.setCell(x, y, ElementId.THERMITE);
          world.setCell(nx, ny, ElementId.EMPTY);
          world.recordRecipe('thermite-mix');
          updatedTick[idx] = tickStamp;
          return true;
        }
      }
      break;
    }

    case ElementId.ACID: {
      for (let i = 0; i < DIRS_4.length; i++) {
        const [dx, dy] = DIRS_4[i]!;
        const nx = x + dx;
        const ny = y + dy;
        if (!world.inBounds(nx, ny)) continue;
        const nIdx = world.index(nx, ny);
        const nEl = type[nIdx]!;
        if (nEl === ElementId.EMPTY || nEl === ElementId.ACID) continue;
        const nDef = getElementDef(nEl);
        if (
          (nDef.state === 'solid' || nDef.state === 'powder') &&
          nDef.acidResistance < 0.85
        ) {
          const dissolveChance = Math.max(0.15, (1 - nDef.acidResistance) * 0.45);
          if (Math.random() < dissolveChance) {
            world.setCell(nx, ny, ElementId.TOXIC_GAS, { temp: 40 });
            if (Math.random() < 0.65) {
              world.setCell(x, y, ElementId.EMPTY);
            }
            world.recordRecipe('acid-fumes');
            world.audioEvents.acidCount++;
            return true;
          }
        }
      }
      break;
    }

    case ElementId.CRYSTAL: {
      for (let i = 0; i < DIRS_4.length; i++) {
        const [dx, dy] = DIRS_4[i]!;
        const nx = x + dx;
        const ny = y + dy;
        if (!world.inBounds(nx, ny)) continue;
        const nEl = type[world.index(nx, ny)]!;
        if (nEl === ElementId.BRINE && Math.random() < 0.08) {
          world.setCell(nx, ny, ElementId.CRYSTAL);
          world.recordRecipe('crystal-bloom');
          world.audioEvents.crystalCount++;
          updatedTick[world.index(nx, ny)] = tickStamp;
          break;
        }
      }
      break;
    }

    case ElementId.WAX: {
      for (let i = 0; i < DIRS_4.length; i++) {
        const [dx, dy] = DIRS_4[i]!;
        const nx = x + dx;
        const ny = y + dy;
        if (!world.inBounds(nx, ny)) continue;
        const nEl = type[world.index(nx, ny)]!;
        if (nEl === ElementId.GUNPOWDER) {
          world.setCell(x, y, ElementId.C4);
          world.setCell(nx, ny, ElementId.EMPTY);
          world.recordRecipe('c4-synthesis');
          updatedTick[idx] = tickStamp;
          return true;
        }
      }
      break;
    }

    case ElementId.GUNPOWDER: {
      for (let i = 0; i < DIRS_4.length; i++) {
        const [dx, dy] = DIRS_4[i]!;
        const nx = x + dx;
        const ny = y + dy;
        if (!world.inBounds(nx, ny)) continue;
        const nEl = type[world.index(nx, ny)]!;
        if (nEl === ElementId.FIRE || nEl === ElementId.LAVA || nEl === ElementId.SPARK) {
          igniteCell(world, x, y, ElementId.GUNPOWDER);
          return true;
        }
        if (nEl === ElementId.PLANT) {
          world.setCell(nx, ny, ElementId.FUSE);
          world.setCell(x, y, ElementId.EMPTY);
          world.recordRecipe('blast-fuse');
          return true;
        }
        if (nEl === ElementId.WAX) {
          world.setCell(nx, ny, ElementId.C4);
          world.setCell(x, y, ElementId.EMPTY);
          world.recordRecipe('c4-synthesis');
          return true;
        }
      }
      break;
    }

    case ElementId.THERMITE: {
      let burning = life[idx]! > 0;
      if (!burning) {
        for (let i = 0; i < DIRS_4.length; i++) {
          const [dx, dy] = DIRS_4[i]!;
          const nx = x + dx;
          const ny = y + dy;
          if (!world.inBounds(nx, ny)) continue;
          const nEl = type[world.index(nx, ny)]!;
          if (nEl === ElementId.FIRE || nEl === ElementId.SPARK || nEl === ElementId.LAVA) {
            igniteCell(world, x, y, ElementId.THERMITE);
            burning = true;
            break;
          }
        }
      }

      if (burning) {
        temp[idx] = 2200;
        world.recordRecipe('thermite-meltdown');
        world.audioEvents.fireCount++;
        for (let i = 0; i < DIRS_4.length; i++) {
          const [dx, dy] = DIRS_4[i]!;
          const nx = x + dx;
          const ny = y + dy;
          if (!world.inBounds(nx, ny)) continue;
          const nIdx = world.index(nx, ny);
          const nEl = type[nIdx]!;
          if (nEl === ElementId.METAL || nEl === ElementId.STONE) {
            world.setCell(nx, ny, ElementId.LAVA, { temp: 1800 });
            updatedTick[nIdx] = tickStamp;
          } else if (nEl === ElementId.THERMITE && life[nIdx] === 0) {
            life[nIdx] = 18;
            temp[nIdx] = 2200;
          } else if (nEl === ElementId.EMPTY && dy <= 0 && Math.random() < 0.45) {
            world.setCell(nx, ny, ElementId.FIRE, { temp: 1400, life: 12 });
          }
        }
        const rem = life[idx]! - 1;
        life[idx] = rem;
        if (rem <= 0) {
          world.setCell(x, y, Math.random() < 0.65 ? ElementId.LAVA : ElementId.FIRE, {
            temp: 1650,
          });
          return true;
        }
      }
      break;
    }

    case ElementId.FUSE: {
      const l = life[idx]!;
      if (l === 0) {
        for (let i = 0; i < DIRS_4.length; i++) {
          const [dx, dy] = DIRS_4[i]!;
          const nx = x + dx;
          const ny = y + dy;
          if (!world.inBounds(nx, ny)) continue;
          const nEl = type[world.index(nx, ny)]!;
          if (nEl === ElementId.FIRE || nEl === ElementId.SPARK || nEl === ElementId.LAVA) {
            life[idx] = 4;
            temp[idx] = 350;
            break;
          }
        }
      } else if (l === 1) {
        for (let i = 0; i < DIRS_8.length; i++) {
          const [dx, dy] = DIRS_8[i]!;
          const nx = x + dx;
          const ny = y + dy;
          if (!world.inBounds(nx, ny)) continue;
          const nIdx = world.index(nx, ny);
          const nEl = type[nIdx]! as ElementId;
          if (nEl === ElementId.FUSE && life[nIdx] === 0) {
            life[nIdx] = 4;
          } else if (isIgnitableBySparkOrFire(nEl) && nEl !== ElementId.FUSE) {
            igniteCell(world, nx, ny, nEl);
          } else if (isWireOrMetal(nEl) && world.charge[nIdx] === 0) {
            world.charge[nIdx] = 6;
          }
        }
        world.setCell(x, y, ElementId.FIRE, { temp: 700, life: 10 });
        world.audioEvents.fireCount++;
        return true;
      } else {
        life[idx] = l - 1;
        temp[idx] = Math.max(temp[idx]!, 350);
      }
      break;
    }

    case ElementId.CLONER: {
      let target = life[idx]!;
      if (target === 0) {
        for (let i = 0; i < DIRS_4.length; i++) {
          const [dx, dy] = DIRS_4[i]!;
          const nx = x + dx;
          const ny = y + dy;
          if (!world.inBounds(nx, ny)) continue;
          const nEl = type[world.index(nx, ny)]!;
          if (
            nEl !== ElementId.EMPTY &&
            nEl !== ElementId.CLONER &&
            nEl !== ElementId.VOID
          ) {
            target = nEl;
            life[idx] = target;
            break;
          }
        }
      }
      if (target > 0) {
        for (let i = 0; i < DIRS_4.length; i++) {
          const [dx, dy] = DIRS_4[i]!;
          const nx = x + dx;
          const ny = y + dy;
          if (!world.inBounds(nx, ny)) continue;
          const nIdx = world.index(nx, ny);
          if (type[nIdx] === ElementId.EMPTY && Math.random() < 0.35) {
            world.setCell(nx, ny, target as ElementId);
            updatedTick[nIdx] = tickStamp;
          }
        }
      }
      return true;
    }

    case ElementId.VOID: {
      for (let i = 0; i < DIRS_4.length; i++) {
        const [dx, dy] = DIRS_4[i]!;
        const nx = x + dx;
        const ny = y + dy;
        if (!world.inBounds(nx, ny)) continue;
        const nIdx = world.index(nx, ny);
        const nEl = type[nIdx]!;
        if (nEl !== ElementId.EMPTY && nEl !== ElementId.VOID) {
          world.setCell(nx, ny, ElementId.EMPTY);
        }
      }
      return true;
    }

    default:
      break;
  }

  return false;
}

function canDisplaceDown(moverDef: (typeof ELEMENTS)[number], targetEl: number): boolean {
  if (targetEl === ElementId.EMPTY) return true;
  const targetDef = ELEMENTS[targetEl]!;
  if (targetDef.state === 'gas') return true;
  if (targetDef.state === 'liquid' && targetDef.density < moverDef.density) return true;
  return false;
}

function movePowderOrLiquid(
  world: SimulationWorld,
  x: number,
  y: number,
  idx: number,
  el: ElementId,
  tickStamp: number
): void {
  const { width, height, type, temp, updatedTick } = world;
  const def = ELEMENTS[el]!;

  // Softened wax drips slowly downward when > 65°C
  if (el === ElementId.WAX) {
    if (temp[idx]! <= 65 || Math.random() > 0.25) return;
    if (y + 1 < height) {
      const belowIdx = idx + width;
      if (type[belowIdx] === ElementId.EMPTY) {
        world.swapCells(idx, belowIdx);
        updatedTick[belowIdx] = tickStamp;
      }
    }
    return;
  }

  if (def.state !== 'powder' && def.state !== 'liquid') return;

  const dir = ((world.tick + x + y) & 1) === 0 ? 1 : -1;

  // Snow flutters horizontally occasionally while falling
  if (el === ElementId.SNOW && y + 1 < height && ((world.tick + x) & 3) === 0) {
    const sx = x + dir;
    if (sx >= 0 && sx < width) {
      const diagIdx = (y + 1) * width + sx;
      if (type[diagIdx] === ElementId.EMPTY) {
        world.swapCells(idx, diagIdx);
        updatedTick[diagIdx] = tickStamp;
        return;
      }
    }
  }

  // 1. Straight down
  if (y + 1 < height) {
    const belowIdx = idx + width;
    if (canDisplaceDown(def, type[belowIdx]!)) {
      world.swapCells(idx, belowIdx);
      updatedTick[belowIdx] = tickStamp;
      return;
    }

    // 2. Diagonal down (require side cell displaceable so fluids/powders don't leak through diagonal walls)
    const x1 = x + dir;
    if (x1 >= 0 && x1 < width && canDisplaceDown(def, type[idx + dir]!)) {
      const diag1 = belowIdx + dir;
      if (canDisplaceDown(def, type[diag1]!)) {
        world.swapCells(idx, diag1);
        updatedTick[diag1] = tickStamp;
        return;
      }
    }
    const x2 = x - dir;
    if (x2 >= 0 && x2 < width && canDisplaceDown(def, type[idx - dir]!)) {
      const diag2 = belowIdx - dir;
      if (canDisplaceDown(def, type[diag2]!)) {
        world.swapCells(idx, diag2);
        updatedTick[diag2] = tickStamp;
        return;
      }
    }
  }

  // 3. Liquid horizontal dispersion
  if (def.state === 'liquid' && def.dispersion > 0) {
    const rowOffset = y * width;
    const tryHorizontal = (stepDir: number): boolean => {
      let bestX = -1;
      for (let s = 1; s <= def.dispersion; s++) {
        const nx = x + stepDir * s;
        if (nx < 0 || nx >= width) break;
        const nIdx = rowOffset + nx;
        const nEl = type[nIdx]!;
        if (!canDisplaceDown(def, nEl)) break;
        bestX = nx;
        // Stop early if there is a drop right below this cell so fluid pours over edges smoothly
        if (y + 1 < height && canDisplaceDown(def, type[nIdx + width]!)) {
          break;
        }
      }
      if (bestX !== -1) {
        const targetIdx = rowOffset + bestX;
        world.swapCells(idx, targetIdx);
        updatedTick[targetIdx] = tickStamp;
        return true;
      }
      return false;
    };

    if (!tryHorizontal(dir)) {
      tryHorizontal(-dir);
    }
  }
}

function runMatterPass(world: SimulationWorld, tickStamp: number): void {
  const { width, height, type, updatedTick } = world;
  const leftToRight = (world.tick & 1) === 0;

  for (let y = height - 1; y >= 0; y--) {
    const rowOffset = y * width;
    if (leftToRight) {
      for (let x = 0; x < width; x++) {
        const idx = rowOffset + x;
        if (updatedTick[idx] === tickStamp) continue;
        const el = type[idx]! as ElementId;
        if (el === ElementId.EMPTY) continue;
        if (ELEMENTS[el]!.state === 'gas') continue;

        updatedTick[idx] = tickStamp;
        if (handleSolidPowderLiquidReactions(world, x, y, idx, el, tickStamp)) continue;
        movePowderOrLiquid(world, x, y, idx, el, tickStamp);
      }
    } else {
      for (let x = width - 1; x >= 0; x--) {
        const idx = rowOffset + x;
        if (updatedTick[idx] === tickStamp) continue;
        const el = type[idx]! as ElementId;
        if (el === ElementId.EMPTY) continue;
        if (ELEMENTS[el]!.state === 'gas') continue;

        updatedTick[idx] = tickStamp;
        if (handleSolidPowderLiquidReactions(world, x, y, idx, el, tickStamp)) continue;
        movePowderOrLiquid(world, x, y, idx, el, tickStamp);
      }
    }
  }
}

function canGasDisplace(gasDef: (typeof ELEMENTS)[number], targetEl: number): boolean {
  if (targetEl === ElementId.EMPTY) return true;
  const targetDef = ELEMENTS[targetEl]!;
  return targetDef.state === 'gas' && targetDef.density > gasDef.density;
}

function runGasPass(world: SimulationWorld, tickStamp: number): void {
  const { width, height, type, life, temp, updatedTick } = world;
  const leftToRight = (world.tick & 1) === 0;

  for (let y = 0; y < height; y++) {
    const rowOffset = y * width;
    for (let stepX = 0; stepX < width; stepX++) {
      const x = leftToRight ? stepX : width - 1 - stepX;
      const idx = rowOffset + x;
      if (updatedTick[idx] === tickStamp) continue;

      const el = type[idx]! as ElementId;
      if (el === ElementId.EMPTY) continue;
      const def = ELEMENTS[el]!;
      if (def.state !== 'gas') continue;

      updatedTick[idx] = tickStamp;

      // Finite life decay
      if (
        el === ElementId.FIRE ||
        el === ElementId.SMOKE ||
        el === ElementId.STEAM ||
        el === ElementId.TOXIC_GAS ||
        el === ElementId.SPARK
      ) {
        const l = life[idx]!;
        if (l > 0) {
          life[idx] = l - 1;
        }
        if (life[idx] === 0) {
          if (el === ElementId.FIRE) {
            if (Math.random() < 0.45) {
              world.setCell(x, y, ElementId.SMOKE, { temp: 85 });
            } else {
              world.setCell(x, y, ElementId.EMPTY, { temp: 65 });
            }
            continue;
          }
          if (el === ElementId.SMOKE || el === ElementId.TOXIC_GAS || el === ElementId.SPARK) {
            world.setCell(x, y, ElementId.EMPTY);
            continue;
          }
          // Steam handled in phase transitions once temp < 75
        }
      }

      // Gas interactions
      if (el === ElementId.FIRE) {
        world.audioEvents.fireCount++;
        for (let i = 0; i < DIRS_4.length; i++) {
          const [dx, dy] = DIRS_4[i]!;
          const nx = x + dx;
          const ny = y + dy;
          if (!world.inBounds(nx, ny)) continue;
          const nIdx = world.index(nx, ny);
          const nEl = type[nIdx]! as ElementId;
          if (nEl !== ElementId.EMPTY && nEl !== ElementId.FIRE) {
            temp[nIdx] = Math.min(MAX_TEMP, temp[nIdx]! + 45);
          }
          if (isIgnitableBySparkOrFire(nEl)) {
            igniteCell(world, nx, ny, nEl);
          } else if (
            nEl === ElementId.WOOD ||
            nEl === ElementId.PLANT ||
            nEl === ElementId.SEED
          ) {
            temp[nIdx] = Math.max(temp[nIdx]!, 320);
          } else if (nEl === ElementId.WATER && Math.random() < 0.2) {
            world.setCell(x, y, ElementId.STEAM, { temp: 105 });
            world.audioEvents.sizzleCount++;
            break;
          }
        }
        if (type[idx] !== ElementId.FIRE) continue;
      } else if (el === ElementId.HYDROGEN) {
        let ignited = false;
        for (let i = 0; i < DIRS_4.length; i++) {
          const [dx, dy] = DIRS_4[i]!;
          const nx = x + dx;
          const ny = y + dy;
          if (!world.inBounds(nx, ny)) continue;
          const nEl = type[world.index(nx, ny)]!;
          if (nEl === ElementId.FIRE || nEl === ElementId.SPARK || nEl === ElementId.LAVA) {
            igniteCell(world, x, y, ElementId.HYDROGEN);
            ignited = true;
            break;
          }
        }
        if (ignited) continue;
      }

      // Gas movement
      const dir = ((world.tick + x + y) & 1) === 0 ? 1 : -1;

      if (el === ElementId.SPARK) {
        // Spark jitters around freely
        const [dx, dy] = DIRS_8[Math.floor(Math.random() * DIRS_8.length)]!;
        const nx = x + dx;
        const ny = y + dy;
        if (world.inBounds(nx, ny)) {
          const nIdx = world.index(nx, ny);
          if (type[nIdx] === ElementId.EMPTY) {
            world.swapCells(idx, nIdx);
            updatedTick[nIdx] = tickStamp;
          }
        }
        continue;
      }

      if (y > 0) {
        const upIdx = idx - width;
        // Fire flickers diagonally slightly more often
        const preferDiag = el === ElementId.FIRE && Math.random() < 0.35;
        if (preferDiag) {
          const dx = Math.random() < 0.5 ? -1 : 1;
          const nx = x + dx;
          if (nx >= 0 && nx < width && canGasDisplace(def, type[upIdx + dx]!)) {
            world.swapCells(idx, upIdx + dx);
            updatedTick[upIdx + dx] = tickStamp;
            continue;
          }
        }

        if (canGasDisplace(def, type[upIdx]!)) {
          world.swapCells(idx, upIdx);
          updatedTick[upIdx] = tickStamp;
          continue;
        }

        const x1 = x + dir;
        if (x1 >= 0 && x1 < width && canGasDisplace(def, type[upIdx + dir]!)) {
          world.swapCells(idx, upIdx + dir);
          updatedTick[upIdx + dir] = tickStamp;
          continue;
        }

        const x2 = x - dir;
        if (x2 >= 0 && x2 < width && canGasDisplace(def, type[upIdx - dir]!)) {
          world.swapCells(idx, upIdx - dir);
          updatedTick[upIdx - dir] = tickStamp;
          continue;
        }
      }

      // Horizontal drift when blocked above
      const hx = x + dir;
      if (hx >= 0 && hx < width && canGasDisplace(def, type[rowOffset + hx]!)) {
        world.swapCells(idx, rowOffset + hx);
        updatedTick[rowOffset + hx] = tickStamp;
      } else {
        const hx2 = x - dir;
        if (hx2 >= 0 && hx2 < width && canGasDisplace(def, type[rowOffset + hx2]!)) {
          world.swapCells(idx, rowOffset + hx2);
          updatedTick[rowOffset + hx2] = tickStamp;
        }
      }
    }
  }
}

export function stepWorld(world: SimulationWorld): void {
  const tickStamp = ((world.tick + 1) & 0xffff) || 1;
  if (tickStamp === 1) {
    world.updatedTick.fill(0);
  }

  // Pass 1: Phase transitions & heat diffusion (every 2 ticks)
  runPhaseTransitions(world);
  if ((world.tick & 1) === 0) {
    runHeatDiffusion(world);
  }

  // Pass 2: Wireworld-style directional electricity
  runElectricityPass(world);

  // Pass 3: Matter movement & chemical reactions
  runMatterPass(world, tickStamp);
  runGasPass(world, tickStamp);

  world.tick++;
}

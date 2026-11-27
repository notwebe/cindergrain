import {
  AMBIENT_TEMP,
  GRID_HEIGHT,
  GRID_SIZE,
  GRID_WIDTH,
  MAX_TEMP,
  MIN_TEMP,
  type CellInfo,
  type FrameAudioEvents,
  type FrameEvents,
  type ISimulationWorld,
  type SetCellOptions,
} from './contracts';
import { ElementId, getElementDef } from './elements';

function clampTemp(value: number): number {
  if (value < MIN_TEMP) return MIN_TEMP;
  if (value > MAX_TEMP) return MAX_TEMP;
  return value;
}

function defaultLifeForElement(element: ElementId): number {
  switch (element) {
    case ElementId.SPARK:
      return 18;
    case ElementId.FIRE:
      return 25 + Math.floor(Math.random() * 35);
    case ElementId.SMOKE:
      return 90 + Math.floor(Math.random() * 90);
    case ElementId.STEAM:
      return 140 + Math.floor(Math.random() * 110);
    case ElementId.TOXIC_GAS:
      return 140 + Math.floor(Math.random() * 100);
    default:
      return 0;
  }
}

export class SimulationWorld implements ISimulationWorld {
  readonly width = GRID_WIDTH;
  readonly height = GRID_HEIGHT;
  readonly size = GRID_SIZE;

  readonly type = new Uint8Array(GRID_SIZE);
  readonly temp = new Float32Array(GRID_SIZE);
  readonly tempNext = new Float32Array(GRID_SIZE);
  readonly life = new Uint16Array(GRID_SIZE);
  readonly charge = new Uint8Array(GRID_SIZE);
  readonly colorSeed = new Uint8Array(GRID_SIZE);
  readonly updatedTick = new Uint16Array(GRID_SIZE);

  tick = 0;
  activeCount = 0;

  readonly audioEvents: FrameAudioEvents = {
    fireCount: 0,
    sizzleCount: 0,
    sparkCount: 0,
    acidCount: 0,
    explosionIntensity: 0,
    crystalCount: 0,
  };

  private readonly pendingRecipes = new Set<string>();

  constructor() {
    this.temp.fill(AMBIENT_TEMP);
    this.tempNext.fill(AMBIENT_TEMP);
  }

  inBounds(x: number, y: number): boolean {
    return x >= 0 && x < this.width && y >= 0 && y < this.height;
  }

  index(x: number, y: number): number {
    return y * this.width + x;
  }

  setCell(x: number, y: number, element: ElementId, opts?: SetCellOptions): void {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    if (!this.inBounds(ix, iy)) return;

    const idx = this.index(ix, iy);
    const prev = this.type[idx]!;
    if (prev === ElementId.EMPTY && element !== ElementId.EMPTY) {
      this.activeCount++;
    } else if (prev !== ElementId.EMPTY && element === ElementId.EMPTY) {
      if (this.activeCount > 0) this.activeCount--;
    }

    this.type[idx] = element;

    const def = getElementDef(element);
    this.temp[idx] = opts?.temp !== undefined ? clampTemp(opts.temp) : def.defaultTemp;
    this.life[idx] = opts?.life !== undefined ? opts.life : defaultLifeForElement(element);
    this.charge[idx] =
      opts?.charge !== undefined ? opts.charge : element === ElementId.SPARK ? 6 : 0;
    this.colorSeed[idx] =
      opts?.colorSeed !== undefined ? opts.colorSeed & 0xff : (Math.random() * 256) | 0;
    this.updatedTick[idx] = 0;
  }

  swapCells(i1: number, i2: number): void {
    if (i1 === i2) return;

    const tType = this.type[i1]!;
    this.type[i1] = this.type[i2]!;
    this.type[i2] = tType;

    const tTemp = this.temp[i1]!;
    this.temp[i1] = this.temp[i2]!;
    this.temp[i2] = tTemp;

    const tLife = this.life[i1]!;
    this.life[i1] = this.life[i2]!;
    this.life[i2] = tLife;

    const tCharge = this.charge[i1]!;
    this.charge[i1] = this.charge[i2]!;
    this.charge[i2] = tCharge;

    const tSeed = this.colorSeed[i1]!;
    this.colorSeed[i1] = this.colorSeed[i2]!;
    this.colorSeed[i2] = tSeed;

    const tUpdated = this.updatedTick[i1]!;
    this.updatedTick[i1] = this.updatedTick[i2]!;
    this.updatedTick[i2] = tUpdated;
  }

  clear(): void {
    this.type.fill(ElementId.EMPTY);
    this.temp.fill(AMBIENT_TEMP);
    this.tempNext.fill(AMBIENT_TEMP);
    this.life.fill(0);
    this.charge.fill(0);
    this.colorSeed.fill(0);
    this.updatedTick.fill(0);
    this.tick = 0;
    this.activeCount = 0;
    this.pendingRecipes.clear();
    this.resetAudioEvents();
  }

  getCellInfo(x: number, y: number): CellInfo | null {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    if (!this.inBounds(ix, iy)) return null;

    const idx = this.index(ix, iy);
    const element = this.type[idx]! as ElementId;
    const info: CellInfo = {
      x: ix,
      y: iy,
      element,
      temp: this.temp[idx]!,
      charge: this.charge[idx]!,
      life: this.life[idx]!,
    };
    if (element === ElementId.CLONER && info.life > 0) {
      info.clonerTarget = info.life as ElementId;
    }
    return info;
  }

  recordRecipe(recipeId: string): void {
    this.pendingRecipes.add(recipeId);
  }

  consumeEvents(): FrameEvents {
    const audio: FrameAudioEvents = { ...this.audioEvents };
    const discoveredRecipes = Array.from(this.pendingRecipes);
    this.pendingRecipes.clear();
    this.resetAudioEvents();
    return { audio, discoveredRecipes };
  }

  triggerExplosion(
    cx: number,
    cy: number,
    radius: number,
    power: number,
    fireElement: ElementId = ElementId.FIRE
  ): void {
    const r = Math.max(1, Math.ceil(radius));
    const rSq = radius * radius;
    this.audioEvents.explosionIntensity += power;
    this.audioEvents.fireCount++;

    for (let dy = -r; dy <= r; dy++) {
      const ny = cy + dy;
      if (ny < 0 || ny >= this.height) continue;

      for (let dx = -r; dx <= r; dx++) {
        const distSq = dx * dx + dy * dy;
        if (distSq > rSq) continue;

        const nx = cx + dx;
        if (nx < 0 || nx >= this.width) continue;

        const idx = this.index(nx, ny);
        const el = this.type[idx]! as ElementId;
        if (el === ElementId.OBSIDIAN || el === ElementId.CLONER || el === ElementId.VOID) {
          continue;
        }

        const dist = Math.sqrt(distSq);
        const norm = dist / Math.max(1, radius);
        const heatBoost = 400 + (1 - norm) * 1100 * power;
        const nextTemp = Math.min(MAX_TEMP, Math.max(this.temp[idx]!, heatBoost));
        this.temp[idx] = nextTemp;

        const def = getElementDef(el);

        // Fling outer powders outward before core destruction
        if (def.state === 'powder' && norm > 0.35 && dist > 0) {
          const flingDist = Math.max(1, Math.round((1 - norm) * 4 * power + 1));
          const tx = Math.round(nx + (dx / dist) * flingDist);
          const ty = Math.round(ny + (dy / dist) * flingDist - 1);
          if (this.inBounds(tx, ty)) {
            const targetIdx = this.index(tx, ty);
            if (this.type[targetIdx] === ElementId.EMPTY) {
              this.swapCells(idx, targetIdx);
              this.temp[targetIdx] = nextTemp;
              continue;
            }
          }
        }

        const isBrittle =
          el === ElementId.GLASS ||
          el === ElementId.ICE ||
          el === ElementId.PLANT ||
          el === ElementId.WOOD ||
          el === ElementId.FUSE ||
          el === ElementId.SNOW ||
          el === ElementId.WAX ||
          el === ElementId.CRYSTAL;

        const isInnerStructural =
          (el === ElementId.STONE || el === ElementId.METAL) && norm < 0.55;

        const isVolatile =
          el === ElementId.GUNPOWDER ||
          el === ElementId.C4 ||
          el === ElementId.HYDROGEN ||
          el === ElementId.OIL ||
          el === ElementId.THERMITE;

        const shouldDestroy =
          el === ElementId.EMPTY ||
          isBrittle ||
          isInnerStructural ||
          isVolatile ||
          norm < 0.65;

        if (!shouldDestroy) continue;

        if (norm < 0.52) {
          const roll = Math.random();
          if (roll < 0.72) {
            this.setCell(nx, ny, fireElement, { temp: nextTemp });
          } else if (roll < 0.85) {
            this.setCell(nx, ny, ElementId.SPARK, { temp: nextTemp, life: 10, charge: 6 });
            this.audioEvents.sparkCount++;
          } else {
            this.setCell(nx, ny, ElementId.SMOKE, { temp: Math.min(nextTemp, 320) });
          }
        } else if (norm < 0.85) {
          if (Math.random() < 0.45) {
            this.setCell(nx, ny, ElementId.SMOKE, { temp: Math.min(nextTemp, 260) });
          } else if (el !== ElementId.EMPTY) {
            this.setCell(nx, ny, ElementId.EMPTY, { temp: nextTemp });
          }
        } else if (isBrittle && Math.random() < 0.6) {
          this.setCell(nx, ny, ElementId.EMPTY, { temp: nextTemp });
        }
      }
    }
  }

  private resetAudioEvents(): void {
    this.audioEvents.fireCount = 0;
    this.audioEvents.sizzleCount = 0;
    this.audioEvents.sparkCount = 0;
    this.audioEvents.acidCount = 0;
    this.audioEvents.explosionIntensity = 0;
    this.audioEvents.crystalCount = 0;
  }
}

import { GRID_SIZE, MAX_TEMP, MIN_TEMP, type ToolMode } from './contracts';
import { ElementId } from './elements';
import type { SimulationWorld } from './world';

function paintCell(
  world: SimulationWorld,
  x: number,
  y: number,
  element: ElementId,
  replaceSolids: boolean
): void {
  if (!world.inBounds(x, y)) return;
  if (element === ElementId.EMPTY) {
    world.setCell(x, y, ElementId.EMPTY);
    return;
  }
  const idx = world.index(x, y);
  if (replaceSolids || world.type[idx] === ElementId.EMPTY) {
    world.setCell(x, y, element);
  }
}

export function applyBrushCircle(
  world: SimulationWorld,
  cx: number,
  cy: number,
  radius: number,
  element: ElementId,
  replaceSolids = false
): void {
  const r = Math.max(0, Math.floor(radius));
  if (r === 0) {
    paintCell(world, Math.round(cx), Math.round(cy), element, replaceSolids);
    return;
  }
  const rSq = radius * radius;
  const icx = Math.round(cx);
  const icy = Math.round(cy);

  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy <= rSq) {
        paintCell(world, icx + dx, icy + dy, element, replaceSolids);
      }
    }
  }
}

export function applyBrushSquare(
  world: SimulationWorld,
  cx: number,
  cy: number,
  radius: number,
  element: ElementId,
  replaceSolids = false
): void {
  const r = Math.max(0, Math.floor(radius));
  const icx = Math.round(cx);
  const icy = Math.round(cy);

  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      paintCell(world, icx + dx, icy + dy, element, replaceSolids);
    }
  }
}

export function applyBrushSpray(
  world: SimulationWorld,
  cx: number,
  cy: number,
  radius: number,
  element: ElementId,
  replaceSolids = false,
  density = 0.28
): void {
  const r = Math.max(1, Math.floor(radius));
  const rSq = r * r;
  const icx = Math.round(cx);
  const icy = Math.round(cy);

  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy <= rSq && Math.random() < density) {
        paintCell(world, icx + dx, icy + dy, element, replaceSolids);
      }
    }
  }
}

function walkLine(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  cb: (x: number, y: number) => void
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
    cb(ix0, iy0);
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

export function applyBrushLine(
  world: SimulationWorld,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  radius: number,
  element: ElementId,
  replaceSolids = false
): void {
  walkLine(x0, y0, x1, y1, (x, y) => {
    applyBrushCircle(world, x, y, radius, element, replaceSolids);
  });
}

export function applyFloodFill(
  world: SimulationWorld,
  startX: number,
  startY: number,
  element: ElementId,
  maxCells = GRID_SIZE
): number {
  const sx = Math.floor(startX);
  const sy = Math.floor(startY);
  if (!world.inBounds(sx, sy)) return 0;

  const targetType = world.type[world.index(sx, sy)]!;
  if (targetType === element) return 0;

  const visited = new Uint8Array(world.size);
  const queueX = new Int16Array(world.size);
  const queueY = new Int16Array(world.size);
  let head = 0;
  let tail = 0;

  const startIdx = world.index(sx, sy);
  visited[startIdx] = 1;
  queueX[tail] = sx;
  queueY[tail] = sy;
  tail++;

  let filled = 0;

  while (head < tail && filled < maxCells) {
    const cx = queueX[head]!;
    const cy = queueY[head]!;
    head++;

    const idx = world.index(cx, cy);
    if (world.type[idx] !== targetType) continue;

    world.setCell(cx, cy, element);
    filled++;

    if (cx > 0) {
      const nIdx = idx - 1;
      if (!visited[nIdx] && world.type[nIdx] === targetType) {
        visited[nIdx] = 1;
        queueX[tail] = cx - 1;
        queueY[tail] = cy;
        tail++;
      }
    }
    if (cx < world.width - 1) {
      const nIdx = idx + 1;
      if (!visited[nIdx] && world.type[nIdx] === targetType) {
        visited[nIdx] = 1;
        queueX[tail] = cx + 1;
        queueY[tail] = cy;
        tail++;
      }
    }
    if (cy > 0) {
      const nIdx = idx - world.width;
      if (!visited[nIdx] && world.type[nIdx] === targetType) {
        visited[nIdx] = 1;
        queueX[tail] = cx;
        queueY[tail] = cy - 1;
        tail++;
      }
    }
    if (cy < world.height - 1) {
      const nIdx = idx + world.width;
      if (!visited[nIdx] && world.type[nIdx] === targetType) {
        visited[nIdx] = 1;
        queueX[tail] = cx;
        queueY[tail] = cy + 1;
        tail++;
      }
    }
  }

  return filled;
}

export function applyThermalWand(
  world: SimulationWorld,
  cx: number,
  cy: number,
  radius: number,
  deltaTemp: number
): void {
  const r = Math.max(0, Math.floor(radius));
  const rSq = Math.max(0.5, radius * radius);
  const icx = Math.round(cx);
  const icy = Math.round(cy);

  for (let dy = -r; dy <= r; dy++) {
    const ny = icy + dy;
    if (ny < 0 || ny >= world.height) continue;

    for (let dx = -r; dx <= r; dx++) {
      const distSq = dx * dx + dy * dy;
      if (distSq > rSq) continue;
      const nx = icx + dx;
      if (nx < 0 || nx >= world.width) continue;

      const idx = world.index(nx, ny);
      const next = world.temp[idx]! + deltaTemp;
      world.temp[idx] = next < MIN_TEMP ? MIN_TEMP : next > MAX_TEMP ? MAX_TEMP : next;
    }
  }
}

export function applyToolStroke(
  world: SimulationWorld,
  tool: ToolMode,
  x: number,
  y: number,
  prevX: number | null,
  prevY: number | null,
  brushSize: number,
  element: ElementId,
  replaceSolids = false
): void {
  const sx = prevX ?? x;
  const sy = prevY ?? y;

  switch (tool) {
    case 'brush':
      applyBrushLine(world, sx, sy, x, y, brushSize, element, replaceSolids);
      break;
    case 'square':
      walkLine(sx, sy, x, y, (ix, iy) => {
        applyBrushSquare(world, ix, iy, brushSize, element, replaceSolids);
      });
      break;
    case 'line':
      applyBrushLine(world, sx, sy, x, y, brushSize, element, replaceSolids);
      break;
    case 'spray':
      walkLine(sx, sy, x, y, (ix, iy) => {
        applyBrushSpray(world, ix, iy, brushSize, element, replaceSolids);
      });
      break;
    case 'fill':
      applyFloodFill(world, x, y, element);
      break;
    case 'heat':
      walkLine(sx, sy, x, y, (ix, iy) => {
        applyThermalWand(world, ix, iy, brushSize, 120);
      });
      break;
    case 'cool':
      walkLine(sx, sy, x, y, (ix, iy) => {
        applyThermalWand(world, ix, iy, brushSize, -120);
      });
      break;
    case 'eraser':
      applyBrushLine(world, sx, sy, x, y, brushSize, ElementId.EMPTY, true);
      break;
    case 'eyedropper':
      break;
  }
}

interface WorldSnapshot {
  type: Uint8Array;
  tempQuantized: Int16Array;
  life: Uint16Array;
  charge: Uint8Array;
  colorSeed: Uint8Array;
  activeCount: number;
  tick: number;
}

export class HistoryStack {
  private readonly maxSnapshots: number;
  private readonly undoStack: WorldSnapshot[] = [];
  private readonly redoStack: WorldSnapshot[] = [];

  constructor(maxSnapshots = 15) {
    this.maxSnapshots = Math.max(1, maxSnapshots);
  }

  private capture(world: SimulationWorld): WorldSnapshot {
    const tempQuantized = new Int16Array(world.size);
    for (let i = 0; i < world.size; i++) {
      tempQuantized[i] = Math.round(world.temp[i]! * 10);
    }
    return {
      type: new Uint8Array(world.type),
      tempQuantized,
      life: new Uint16Array(world.life),
      charge: new Uint8Array(world.charge),
      colorSeed: new Uint8Array(world.colorSeed),
      activeCount: world.activeCount,
      tick: world.tick,
    };
  }

  private restore(world: SimulationWorld, snap: WorldSnapshot): void {
    world.type.set(snap.type);
    for (let i = 0; i < world.size; i++) {
      const t = snap.tempQuantized[i]! / 10;
      world.temp[i] = t;
      world.tempNext[i] = t;
    }
    world.life.set(snap.life);
    world.charge.set(snap.charge);
    world.colorSeed.set(snap.colorSeed);
    world.updatedTick.fill(0);
    world.activeCount = snap.activeCount;
    world.tick = snap.tick;
  }

  push(world: SimulationWorld): void {
    this.undoStack.push(this.capture(world));
    if (this.undoStack.length > this.maxSnapshots) {
      this.undoStack.shift();
    }
    this.redoStack.length = 0;
  }

  undo(world: SimulationWorld): boolean {
    const prev = this.undoStack.pop();
    if (!prev) return false;
    this.redoStack.push(this.capture(world));
    if (this.redoStack.length > this.maxSnapshots) {
      this.redoStack.shift();
    }
    this.restore(world, prev);
    return true;
  }

  redo(world: SimulationWorld): boolean {
    const next = this.redoStack.pop();
    if (!next) return false;
    this.undoStack.push(this.capture(world));
    if (this.undoStack.length > this.maxSnapshots) {
      this.undoStack.shift();
    }
    this.restore(world, next);
    return true;
  }

  canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  clear(): void {
    this.undoStack.length = 0;
    this.redoStack.length = 0;
  }
}

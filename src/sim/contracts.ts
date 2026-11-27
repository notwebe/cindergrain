import type { ElementId } from './elements';

export const GRID_WIDTH = 360;
export const GRID_HEIGHT = 225;
export const GRID_SIZE = GRID_WIDTH * GRID_HEIGHT;
export const AMBIENT_TEMP = 22;
export const MIN_TEMP = -210;
export const MAX_TEMP = 2500;

export type ToolMode =
  | 'brush'
  | 'square'
  | 'line'
  | 'fill'
  | 'spray'
  | 'heat'
  | 'cool'
  | 'eyedropper'
  | 'eraser';

export type GameMode = 'sandbox' | 'alchemist';

export interface FrameAudioEvents {
  fireCount: number;
  sizzleCount: number;
  sparkCount: number;
  acidCount: number;
  explosionIntensity: number;
  crystalCount: number;
}

export interface FrameEvents {
  audio: FrameAudioEvents;
  discoveredRecipes: string[];
}

export interface CellInfo {
  x: number;
  y: number;
  element: ElementId;
  temp: number;
  charge: number;
  life: number;
  clonerTarget?: ElementId;
}

export interface SetCellOptions {
  temp?: number;
  life?: number;
  charge?: number;
  colorSeed?: number;
}

export interface ISimulationWorld {
  readonly width: number;
  readonly height: number;
  readonly size: number;
  readonly type: Uint8Array;
  readonly temp: Float32Array;
  readonly tempNext: Float32Array;
  readonly life: Uint16Array;
  readonly charge: Uint8Array;
  readonly colorSeed: Uint8Array;
  readonly updatedTick: Uint16Array;
  tick: number;
  activeCount: number;
  inBounds(x: number, y: number): boolean;
  index(x: number, y: number): number;
  setCell(x: number, y: number, element: ElementId, opts?: SetCellOptions): void;
  swapCells(i1: number, i2: number): void;
  clear(): void;
  getCellInfo(x: number, y: number): CellInfo | null;
  recordRecipe(recipeId: string): void;
  consumeEvents(): FrameEvents;
  triggerExplosion(
    cx: number,
    cy: number,
    radius: number,
    power: number,
    fireElement?: ElementId
  ): void;
}

export interface RenderOptions {
  thermalVision: boolean;
  bloomEnabled: boolean;
  tick: number;
}

export interface CursorPreview {
  x: number;
  y: number;
  visible: boolean;
  tool: ToolMode;
  brushSize: number;
  element: ElementId;
  lineStart: { x: number; y: number } | null;
}

export type BlueprintRun = [number, number, number, number, number];

export interface BlueprintData {
  version: 1;
  name: string;
  width: number;
  height: number;
  createdAt: number;
  runs: BlueprintRun[];
}

export interface SaveSlot {
  slotIndex: number;
  name: string;
  updatedAt: number;
  thumbnail: string;
  blueprint: BlueprintData;
}

export interface PresetDef {
  id: string;
  name: string;
  subtitle: string;
  description: string;
  accent: string;
  build: (world: ISimulationWorld) => void;
}

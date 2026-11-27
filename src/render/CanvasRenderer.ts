import {
  ELEMENT_COUNT,
  ElementId,
  ELEMENTS,
  getElementDef,
} from '../sim/elements';
import {
  type CursorPreview,
  GRID_HEIGHT,
  GRID_WIDTH,
  type ISimulationWorld,
  MAX_TEMP,
  MIN_TEMP,
  type RenderOptions,
} from '../sim/contracts';

const BLOOM_WIDTH = Math.floor(GRID_WIDTH / 2);
const BLOOM_HEIGHT = Math.floor(GRID_HEIGHT / 2);
const THERMAL_LUT_SIZE = 256;
const SIN_LUT_SIZE = 256;

interface ThermalStop {
  temp: number;
  rgb: readonly [number, number, number];
}

const THERMAL_STOPS: readonly ThermalStop[] = [
  { temp: MIN_TEMP, rgb: [48, 22, 148] }, // -210°C deep cryo indigo
  { temp: -120, rgb: [34, 212, 255] }, // cryo cyan
  { temp: 22, rgb: [22, 48, 108] }, // 22°C cool obsidian blue
  { temp: 180, rgb: [138, 24, 86] }, // warm magenta-crimson
  { temp: 460, rgb: [224, 42, 34] }, // crimson
  { temp: 1000, rgb: [255, 168, 26] }, // bright amber
  { temp: 1800, rgb: [255, 234, 134] }, // yellow-white
  { temp: MAX_TEMP, rgb: [255, 255, 255] }, // 2500°C incandescent white
];

function clampByte(v: number): number {
  return v <= 0 ? 0 : v >= 255 ? 255 : v | 0;
}

function packAbgr(r: number, g: number, b: number, a = 255): number {
  return (
    ((clampByte(a) << 24) |
      (clampByte(b) << 16) |
      (clampByte(g) << 8) |
      clampByte(r)) >>>
    0
  );
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function sampleThermalStop(temp: number): [number, number, number] {
  const first = THERMAL_STOPS[0]!;
  if (temp <= first.temp) {
    return [first.rgb[0], first.rgb[1], first.rgb[2]];
  }
  const last = THERMAL_STOPS[THERMAL_STOPS.length - 1]!;
  if (temp >= last.temp) {
    return [last.rgb[0], last.rgb[1], last.rgb[2]];
  }

  for (let i = 0; i < THERMAL_STOPS.length - 1; i++) {
    const a = THERMAL_STOPS[i]!;
    const b = THERMAL_STOPS[i + 1]!;
    if (temp >= a.temp && temp <= b.temp) {
      const span = b.temp - a.temp || 1;
      const t = (temp - a.temp) / span;
      return [
        Math.round(lerp(a.rgb[0], b.rgb[0], t)),
        Math.round(lerp(a.rgb[1], b.rgb[1], t)),
        Math.round(lerp(a.rgb[2], b.rgb[2], t)),
      ];
    }
  }
  return [last.rgb[0], last.rgb[1], last.rgb[2]];
}

/**
 * Renders the Cindergrain cellular grid, half-res emissive bloom pass,
 * cursor overlay, and PNG/thumbnail exports.
 */
export class CanvasRenderer {
  private readonly colorLut: Uint32Array;
  private readonly thermalLut: Uint32Array;
  private readonly thermalEmptyLut: Uint32Array;
  private readonly sinLut: Float32Array;
  private readonly emissiveFlag: Uint8Array;
  private readonly emissiveColor: Uint32Array;
  private readonly emissiveIntensity: Float32Array;

  private primaryImageData: ImageData | null = null;
  private primaryPixels: Uint32Array | null = null;
  private bloomImageData: ImageData | null = null;
  private bloomPixels: Uint32Array | null = null;

  constructor() {
    this.colorLut = new Uint32Array(ELEMENT_COUNT * 16);
    this.thermalLut = new Uint32Array(THERMAL_LUT_SIZE);
    this.thermalEmptyLut = new Uint32Array(THERMAL_LUT_SIZE);
    this.sinLut = new Float32Array(SIN_LUT_SIZE);
    this.emissiveFlag = new Uint8Array(ELEMENT_COUNT);
    this.emissiveColor = new Uint32Array(ELEMENT_COUNT);
    this.emissiveIntensity = new Float32Array(ELEMENT_COUNT);

    this.buildColorLut();
    this.buildThermalLut();
    this.buildSinLut();

    if (typeof ImageData !== 'undefined') {
      this.primaryImageData = new ImageData(GRID_WIDTH, GRID_HEIGHT);
      this.primaryPixels = new Uint32Array(this.primaryImageData.data.buffer);
      this.bloomImageData = new ImageData(BLOOM_WIDTH, BLOOM_HEIGHT);
      this.bloomPixels = new Uint32Array(this.bloomImageData.data.buffer);
    }
  }

  private buildColorLut(): void {
    for (let id = 0; id < ELEMENT_COUNT; id++) {
      const def = ELEMENTS[id] ?? getElementDef(0);
      const [br, bg, bb] = def.baseColor;
      const variance = def.colorVariance;

      if (def.emissive) {
        this.emissiveFlag[id] = 1;
        this.emissiveColor[id] = packAbgr(
          def.emissive.color[0],
          def.emissive.color[1],
          def.emissive.color[2],
          255
        );
        this.emissiveIntensity[id] = def.emissive.intensity;
      }

      for (let seed = 0; seed < 16; seed++) {
        // Deterministic hash across channels within [-variance, +variance]
        const h1 = ((seed * 73 + id * 37) & 31) / 31 - 0.5;
        const h2 = ((seed * 137 + id * 53) & 31) / 31 - 0.5;
        const h3 = ((seed * 193 + id * 97) & 31) / 31 - 0.5;
        const lumaShift = (seed / 15 - 0.5) * 2 * variance * 0.72;
        const r = br + lumaShift + h1 * variance * 0.55;
        const g = bg + lumaShift + h2 * variance * 0.55;
        const b = bb + lumaShift + h3 * variance * 0.55;
        this.colorLut[(id << 4) | seed] = packAbgr(r, g, b, 255);
      }
    }
  }

  private buildThermalLut(): void {
    const tempSpan = MAX_TEMP - MIN_TEMP;
    for (let i = 0; i < THERMAL_LUT_SIZE; i++) {
      const temp = MIN_TEMP + (i / (THERMAL_LUT_SIZE - 1)) * tempSpan;
      const [r, g, b] = sampleThermalStop(temp);
      this.thermalLut[i] = packAbgr(r, g, b, 255);
      // Slightly dimmer for EMPTY air so solids and plumes remain legible
      this.thermalEmptyLut[i] = packAbgr(
        r * 0.42 + 4,
        g * 0.42 + 4,
        b * 0.42 + 8,
        255
      );
    }
  }

  private buildSinLut(): void {
    for (let i = 0; i < SIN_LUT_SIZE; i++) {
      this.sinLut[i] = Math.sin((i / SIN_LUT_SIZE) * Math.PI * 2);
    }
  }

  private ensurePrimaryBuffer(ctx: CanvasRenderingContext2D): Uint32Array {
    if (!this.primaryImageData || !this.primaryPixels) {
      this.primaryImageData = ctx.createImageData(GRID_WIDTH, GRID_HEIGHT);
      this.primaryPixels = new Uint32Array(this.primaryImageData.data.buffer);
    }
    return this.primaryPixels;
  }

  private ensureBloomBuffer(ctx: CanvasRenderingContext2D): Uint32Array {
    if (!this.bloomImageData || !this.bloomPixels) {
      this.bloomImageData = ctx.createImageData(BLOOM_WIDTH, BLOOM_HEIGHT);
      this.bloomPixels = new Uint32Array(this.bloomImageData.data.buffer);
    }
    return this.bloomPixels;
  }

  private splatBloom(
    bloomPixels: Uint32Array,
    bx: number,
    by: number,
    r: number,
    g: number,
    b: number,
    strength: number
  ): void {
    const idx = by * BLOOM_WIDTH + bx;
    const addR = clampByte(r * strength);
    const addG = clampByte(g * strength);
    const addB = clampByte(b * strength);
    const addA = clampByte(255 * Math.min(1, strength));

    const existing = bloomPixels[idx] ?? 0;
    const er = existing & 0xff;
    const eg = (existing >>> 8) & 0xff;
    const eb = (existing >>> 16) & 0xff;
    const ea = (existing >>> 24) & 0xff;

    bloomPixels[idx] = packAbgr(
      Math.max(er, addR),
      Math.max(eg, addG),
      Math.max(eb, addB),
      Math.max(ea, addA)
    );
  }

  public renderFrame(
    world: ISimulationWorld,
    primaryCtx: CanvasRenderingContext2D,
    bloomCtx: CanvasRenderingContext2D | null,
    options: RenderOptions
  ): void {
    const pixels = this.ensurePrimaryBuffer(primaryCtx);
    const { type, temp, life, charge, colorSeed } = world;
    const size = Math.min(world.size, GRID_WIDTH * GRID_HEIGHT);
    const tick = options.tick;
    const thermal = options.thermalVision;

    const doBloom = Boolean(bloomCtx && options.bloomEnabled);
    let bloomPixels: Uint32Array | null = null;
    if (doBloom && bloomCtx) {
      bloomPixels = this.ensureBloomBuffer(bloomCtx);
      bloomPixels.fill(0);
    } else if (bloomCtx && !options.bloomEnabled) {
      bloomCtx.clearRect(0, 0, BLOOM_WIDTH, BLOOM_HEIGHT);
    }

    const tempSpanInv = (THERMAL_LUT_SIZE - 1) / (MAX_TEMP - MIN_TEMP);
    const sinLut = this.sinLut;
    const lut = this.colorLut;
    const thermalLut = this.thermalLut;
    const thermalEmptyLut = this.thermalEmptyLut;
    const emptyColor = lut[0] ?? packAbgr(9, 10, 15, 255);

    for (let i = 0; i < size; i++) {
      const el = type[i] ?? 0;
      const cellTemp = temp[i] ?? 22;

      if (thermal) {
        let norm = ((cellTemp - MIN_TEMP) * tempSpanInv) | 0;
        if (norm < 0) norm = 0;
        else if (norm >= THERMAL_LUT_SIZE) norm = THERMAL_LUT_SIZE - 1;
        pixels[i] =
          el === ElementId.EMPTY
            ? (thermalEmptyLut[norm] ?? 0)
            : (thermalLut[norm] ?? 0);

        if (bloomPixels && el !== ElementId.EMPTY && cellTemp > 500) {
          const x = i % GRID_WIDTH;
          const y = (i / GRID_WIDTH) | 0;
          const bx = x >> 1;
          const by = Math.min(BLOOM_HEIGHT - 1, y >> 1);
          const c = pixels[i] ?? 0;
          const strength = Math.min(1, (cellTemp - 500) / 1400) * 0.75;
          this.splatBloom(
            bloomPixels,
            bx,
            by,
            c & 0xff,
            (c >>> 8) & 0xff,
            (c >>> 16) & 0xff,
            strength
          );
        }
        continue;
      }

      if (el === ElementId.EMPTY) {
        pixels[i] = emptyColor;
        continue;
      }

      const seed = colorSeed[i] ?? 0;
      const baseAbgr = lut[((el < ELEMENT_COUNT ? el : 0) << 4) | (seed & 15)]!;
      let r = baseAbgr & 0xff;
      let g = (baseAbgr >>> 8) & 0xff;
      let b = (baseAbgr >>> 16) & 0xff;

      const x = i % GRID_WIDTH;
      const y = (i / GRID_WIDTH) | 0;
      const cellCharge = charge[i] ?? 0;
      const cellLife = life[i] ?? 0;

      // Dynamic element polish
      if (
        el === ElementId.WATER ||
        el === ElementId.BRINE ||
        el === ElementId.ACID
      ) {
        const wave =
          sinLut[(tick * 3 + seed * 7 + x * 5 + y * 3) & (SIN_LUT_SIZE - 1)]!;
        if (el === ElementId.ACID) {
          const delta = wave * 24;
          r += delta * 0.4;
          g += delta * 0.9;
          b += delta * 0.2;
        } else {
          const shimmer = wave * 15 + (wave > 0.78 ? 22 : 0);
          r += shimmer * 0.45;
          g += shimmer * 0.8;
          b += shimmer;
        }
      } else if (el === ElementId.FIRE) {
        const flicker =
          sinLut[(tick * 11 + seed * 13 + x * 7 + y * 9) & (SIN_LUT_SIZE - 1)]!;
        const heatRatio = Math.min(1, Math.max(0, cellLife / 45));
        const core = heatRatio * 0.7 + (flicker * 0.5 + 0.5) * 0.3;
        r = 210 + core * 45;
        g = 48 + core * 175;
        b = 12 + Math.max(0, core - 0.55) * 260;
      } else if (el === ElementId.LAVA) {
        const pulse =
          sinLut[(tick * 2 + seed * 9 + x * 4 + y * 4) & (SIN_LUT_SIZE - 1)]!;
        const crust = (seed & 7) === 0 && cellTemp < 1150 ? 0.55 : 1.0;
        r = (225 + pulse * 30) * crust;
        g = (72 + pulse * 54 + Math.max(0, cellTemp - 1300) * 0.08) * crust;
        b = (16 + Math.max(0, pulse) * 32) * crust;
      } else if (el === ElementId.MOLTEN_GLASS) {
        const pulse =
          sinLut[(tick * 3 + seed * 5 + x * 3 + y * 3) & (SIN_LUT_SIZE - 1)]!;
        r = 250 + pulse * 5;
        g = 158 + pulse * 44;
        b = 48 + Math.max(0, pulse) * 76;
      } else if (el === ElementId.CLONER) {
        const pulse =
          sinLut[(tick * 4 + seed * 3 + x * 2 + y * 2) & (SIN_LUT_SIZE - 1)]! *
            0.5 +
          0.5;
        r = 185 + pulse * 55;
        g = 48 + pulse * 38;
        b = 215 + pulse * 40;

        if (cellLife > 0 && cellLife < ELEMENT_COUNT) {
          const targetAbgr = lut[(cellLife << 4) | (seed & 15)]!;
          const tr = targetAbgr & 0xff;
          const tg = (targetAbgr >>> 8) & 0xff;
          const tb = (targetAbgr >>> 16) & 0xff;

          const isInterior =
            x > 0 &&
            x < GRID_WIDTH - 1 &&
            y > 0 &&
            y < GRID_HEIGHT - 1 &&
            type[i - 1] === ElementId.CLONER &&
            type[i + 1] === ElementId.CLONER &&
            type[i - GRID_WIDTH] === ElementId.CLONER &&
            type[i + GRID_WIDTH] === ElementId.CLONER;

          const mix = isInterior ? 0.58 : 0.3;
          r = lerp(r, tr, mix);
          g = lerp(g, tg, mix);
          b = lerp(b, tb, mix);
        }
      } else if (el === ElementId.CRYSTAL) {
        const glint =
          sinLut[(tick * 2 + seed * 11 + x * 6 + y * 5) & (SIN_LUT_SIZE - 1)]!;
        if (glint > 0.72) {
          r += 48;
          g += 54;
          b += 35;
        }
      } else if (
        cellTemp > 450 &&
        el < ELEMENT_COUNT &&
        this.emissiveFlag[el] === 0
      ) {
        // Hot non-emissive solids/powders glow dull red -> bright orange -> white-hot
        const tGlow = Math.min(1, (cellTemp - 450) / 1450);
        let gr: number;
        let gg: number;
        let gb: number;
        if (tGlow < 0.35) {
          const k = tGlow / 0.35;
          gr = lerp(140, 235, k);
          gg = lerp(24, 72, k);
          gb = lerp(18, 22, k);
        } else if (tGlow < 0.75) {
          const k = (tGlow - 0.35) / 0.4;
          gr = lerp(235, 255, k);
          gg = lerp(72, 185, k);
          gb = lerp(22, 68, k);
        } else {
          const k = (tGlow - 0.75) / 0.25;
          gr = 255;
          gg = lerp(185, 252, k);
          gb = lerp(68, 235, k);
        }
        const blend = 0.32 + tGlow * 0.63;
        r = lerp(r, gr, blend);
        g = lerp(g, gg, blend);
        b = lerp(b, gb, blend);
      }

      // Wireworld-style electrical charge visualization
      if (
        cellCharge > 0 &&
        (el === ElementId.WIRE ||
          el === ElementId.METAL ||
          el === ElementId.WATER ||
          el === ElementId.BRINE ||
          el === ElementId.SPARK)
      ) {
        if (cellCharge >= 6) {
          r = 190;
          g = 250;
          b = 255;
        } else {
          // 1..5 fading cyan -> amber pulse tail
          const tailT = (cellCharge - 1) / 4; // 0 at charge=1, 1 at charge=5
          const tailR = lerp(225, 86, tailT);
          const tailG = lerp(128, 228, tailT);
          const tailB = lerp(38, 255, tailT);
          const mix = 0.45 + tailT * 0.48;
          r = lerp(r, tailR, mix);
          g = lerp(g, tailG, mix);
          b = lerp(b, tailB, mix);
        }
      }

      pixels[i] = packAbgr(r, g, b, 255);

      if (bloomPixels) {
        const isEmissive = el < ELEMENT_COUNT && this.emissiveFlag[el] === 1;
        const isCharged = cellCharge >= 4;
        const isHot = cellTemp > 500;

        if (isEmissive || isCharged || isHot) {
          const bx = x >> 1;
          const by = Math.min(BLOOM_HEIGHT - 1, y >> 1);
          let br = r;
          let bg = g;
          let bb = b;
          let strength = 0;

          if (isEmissive) {
            const ec = this.emissiveColor[el]!;
            const ei = this.emissiveIntensity[el]!;
            br = ec & 0xff;
            bg = (ec >>> 8) & 0xff;
            bb = (ec >>> 16) & 0xff;
            strength = ei * 0.85;
          }
          if (isCharged) {
            br = cellCharge >= 6 ? 175 : 95;
            bg = 240;
            bb = 255;
            strength = Math.max(strength, cellCharge >= 6 ? 0.95 : 0.65);
          }
          if (isHot) {
            const hotStrength = Math.min(0.85, ((cellTemp - 500) / 1400) * 0.85);
            if (hotStrength > strength) {
              br = r;
              bg = g;
              bb = b;
              strength = hotStrength;
            }
          }

          if (strength > 0.02) {
            this.splatBloom(bloomPixels, bx, by, br, bg, bb, strength);
          }
        }
      }
    }

    if (this.primaryImageData) {
      primaryCtx.putImageData(this.primaryImageData, 0, 0);
    }
    if (doBloom && bloomCtx && this.bloomImageData) {
      bloomCtx.putImageData(this.bloomImageData, 0, 0);
    }
  }

  public renderOverlay(
    overlayCtx: CanvasRenderingContext2D,
    preview: CursorPreview
  ): void {
    const width = overlayCtx.canvas?.width ?? GRID_WIDTH;
    const height = overlayCtx.canvas?.height ?? GRID_HEIGHT;
    overlayCtx.clearRect(0, 0, width, height);

    if (!preview.visible) {
      return;
    }

    const cx = preview.x + 0.5;
    const cy = preview.y + 0.5;
    const radius = Math.max(0.75, preview.brushSize);

    overlayCtx.save();
    overlayCtx.lineWidth = 1;

    switch (preview.tool) {
      case 'fill':
      case 'eyedropper': {
        overlayCtx.strokeStyle =
          preview.tool === 'eyedropper'
            ? 'rgba(56, 189, 248, 0.95)'
            : 'rgba(251, 191, 36, 0.95)';
        overlayCtx.beginPath();
        overlayCtx.moveTo(cx - 5, cy);
        overlayCtx.lineTo(cx - 1.5, cy);
        overlayCtx.moveTo(cx + 1.5, cy);
        overlayCtx.lineTo(cx + 5, cy);
        overlayCtx.moveTo(cx, cy - 5);
        overlayCtx.lineTo(cx, cy - 1.5);
        overlayCtx.moveTo(cx, cy + 1.5);
        overlayCtx.lineTo(cx, cy + 5);
        overlayCtx.stroke();
        break;
      }
      case 'square': {
        const half = Math.max(1, preview.brushSize);
        overlayCtx.strokeStyle = 'rgba(248, 250, 252, 0.85)';
        overlayCtx.strokeRect(
          preview.x - half + 0.5,
          preview.y - half + 0.5,
          half * 2,
          half * 2
        );
        break;
      }
      case 'line': {
        if (preview.lineStart) {
          const sx = preview.lineStart.x + 0.5;
          const sy = preview.lineStart.y + 0.5;
          overlayCtx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
          overlayCtx.lineWidth = Math.max(1, preview.brushSize * 1.6);
          overlayCtx.lineCap = 'round';
          overlayCtx.beginPath();
          overlayCtx.moveTo(sx, sy);
          overlayCtx.lineTo(cx, cy);
          overlayCtx.stroke();

          overlayCtx.lineWidth = 1;
          overlayCtx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
          overlayCtx.setLineDash([2, 2]);
          overlayCtx.beginPath();
          overlayCtx.moveTo(sx, sy);
          overlayCtx.lineTo(cx, cy);
          overlayCtx.stroke();
          overlayCtx.setLineDash([]);

          overlayCtx.beginPath();
          overlayCtx.arc(sx, sy, radius, 0, Math.PI * 2);
          overlayCtx.stroke();
        }
        overlayCtx.strokeStyle = 'rgba(251, 191, 36, 0.95)';
        overlayCtx.beginPath();
        overlayCtx.arc(cx, cy, radius, 0, Math.PI * 2);
        overlayCtx.stroke();
        break;
      }
      case 'heat': {
        overlayCtx.fillStyle = 'rgba(249, 115, 22, 0.14)';
        overlayCtx.strokeStyle = 'rgba(251, 191, 36, 0.92)';
        overlayCtx.beginPath();
        overlayCtx.arc(cx, cy, radius, 0, Math.PI * 2);
        overlayCtx.fill();
        overlayCtx.stroke();

        overlayCtx.strokeStyle = 'rgba(249, 115, 22, 0.45)';
        overlayCtx.beginPath();
        overlayCtx.arc(cx, cy, radius + 2.5, 0, Math.PI * 2);
        overlayCtx.stroke();
        break;
      }
      case 'cool': {
        overlayCtx.fillStyle = 'rgba(56, 189, 248, 0.14)';
        overlayCtx.strokeStyle = 'rgba(103, 232, 249, 0.92)';
        overlayCtx.beginPath();
        overlayCtx.arc(cx, cy, radius, 0, Math.PI * 2);
        overlayCtx.fill();
        overlayCtx.stroke();

        overlayCtx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
        overlayCtx.beginPath();
        overlayCtx.arc(cx, cy, radius + 2.5, 0, Math.PI * 2);
        overlayCtx.stroke();
        break;
      }
      case 'eraser': {
        overlayCtx.strokeStyle = 'rgba(248, 113, 113, 0.9)';
        overlayCtx.beginPath();
        overlayCtx.arc(cx, cy, radius, 0, Math.PI * 2);
        overlayCtx.stroke();
        break;
      }
      case 'spray':
      case 'brush':
      default: {
        const def = getElementDef(preview.element);
        const [er, eg, eb] = def.baseColor;
        overlayCtx.strokeStyle = `rgba(${er}, ${eg}, ${eb}, 0.65)`;
        overlayCtx.lineWidth = 1.5;
        overlayCtx.beginPath();
        overlayCtx.arc(cx, cy, radius, 0, Math.PI * 2);
        overlayCtx.stroke();

        overlayCtx.strokeStyle = 'rgba(248, 250, 252, 0.88)';
        overlayCtx.lineWidth = 1;
        overlayCtx.beginPath();
        overlayCtx.arc(cx, cy, radius, 0, Math.PI * 2);
        overlayCtx.stroke();
        break;
      }
    }

    overlayCtx.restore();
  }

  public exportPngDataUrl(
    primaryCanvas: HTMLCanvasElement,
    bloomCanvas: HTMLCanvasElement | null,
    bloomEnabled: boolean,
    scale = 3
  ): string {
    const out = document.createElement('canvas');
    out.width = primaryCanvas.width * scale;
    out.height = primaryCanvas.height * scale;

    const ctx = out.getContext('2d');
    if (!ctx) {
      return '';
    }

    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(primaryCanvas, 0, 0, out.width, out.height);

    if (bloomEnabled && bloomCanvas) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.filter = 'blur(12px) saturate(1.3)';
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(bloomCanvas, 0, 0, out.width, out.height);
      ctx.restore();
    }

    return out.toDataURL('image/png');
  }

  public createThumbnailDataUrl(primaryCanvas: HTMLCanvasElement): string {
    const thumb = document.createElement('canvas');
    thumb.width = 160;
    thumb.height = 100;

    const ctx = thumb.getContext('2d');
    if (!ctx) {
      return '';
    }

    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(primaryCanvas, 0, 0, thumb.width, thumb.height);
    return thumb.toDataURL('image/png');
  }
}

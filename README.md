# Cindergrain

A 60 FPS falling-sand alchemy & sparks sandbox with **35 elements**, real-time **heat diffusion & phase transitions**, **Wireworld-style directional electricity**, GPU-composited **emissive bloom**, **Thermal Vision**, procedural **Web Audio SFX**, and a **26-recipe Alchemy Discovery Codex**.

## Features

- **35 Elements Across 5 Categories**:
  - **Powders**: Sand, Seed, Ash, Salt, Snow, Rust, Gunpowder, Thermite
  - **Liquids**: Water, Oil, Brine, Acid, Lava, Molten Glass, Liquid N2
  - **Solids**: Stone, Wood, Metal, Plant, Ice, Glass, Obsidian, Wax, Crystal
  - **Gases & Energy**: Fire, Smoke, Steam, Hydrogen, Toxic Gas, Spark
  - **Circuits & Lab Utilities**: Wire, Fuse, C4, Cloner, Void
- **Alchemy Discovery Codex & Alchemist Mode**: Tracks **26 named transmutations** across 5 tiers with live Discovery Toasts. Play in **Free Sandbox** (all elements unlocked) or switch to **Alchemist Mode** (start with 10 Primordials + Cloner/Void and unlock the remaining 23 elements via live reactions and phase shifts).
- **Thermal Physics & Thermal Vision**: Per-cell double-buffered heat conduction (`-210°C` to `2500°C`), melting/freezing/boiling/auto-ignition, Heat & Cool Wands, and a 256-step infrared false-color **Thermal Vision** overlay.
- **Wireworld Sparks & Shockwaves**: Directional electrical pulses along Copper Wire & Metal, 1-cell spark arcs, electrolysis, fulgurite glass, timed Fuses, and radial shockwave explosions (`Gunpowder`, `C4`, `Hydrogen`).
- **Dual-Canvas Emissive Bloom & Procedural Audio**: Crisp `360 × 225` pixel buffer paired with a half-res GPU-blurred bloom pass and zero-asset Web Audio synthesis (fire crackle, sizzle/acid fizz, spark zaps, sub-bass blasts, and discovery chimes).
- **Pro Tools, Presets & Vault**: 9 tools (Brush, Square, Line, Flood Fill, Spray, Heat Wand, Cool Wand, Eyedropper, Eraser), Overwrite Solids toggle, 15-level Undo/Redo, **5 starter dioramas** (*Alchemist's Crucible*, *Volcanic Island*, *Spark Detonator*, *Acid Foundry*, *Cryo Terrarium*), 4 local Save Slots, 3× PNG Snapshot export with glow, and `.cinder.json` blueprint import/export.

## Controls & Shortcuts

| Input | Action |
| :--- | :--- |
| **Left Drag** | Paint active tool (`Line` previews on drag; `Fill` floods on click) |
| **Right Drag** | Instant Eraser |
| **`Alt + Click`** | Eyedropper sample element |
| **Scroll Wheel** / `[` `]` | Adjust brush size (`1–24`) |
| `Space` | Play / Pause simulation |
| `.` | Single-step forward |
| `C` | Clear chamber (undoable) |
| `T` | Toggle Thermal Vision |
| `B` | Toggle Emissive Bloom |
| `M` | Mute / Unmute Web Audio SFX |
| `E` / `I` | Select Eraser / Eyedropper |
| `Ctrl+Z` / `Ctrl+Y` | Undo / Redo (`Ctrl+Shift+Z` also Redo) |
| `Escape` | Close Codex, Presets, or Vault drawer/modal |

## Quick Start

```bash
bun install
bun run dev
```

### Scripts

```bash
bun test           # Run physics, codex reachability DAG, and serialization tests
bun run typecheck  # Strict TypeScript check (tsc --noEmit)
bun run build      # Typecheck + production Vite bundle
```

## Tech Stack

- **UI**: React 19, TypeScript, Tailwind CSS v4, Lucide Icons
- **Engine**: Pure framework-free TypeScript (`Uint8Array` / `Float32Array` / `Uint16Array` Structure-of-Arrays)
- **Rendering & Audio**: Dual-Canvas2D (Pixel + Emissive Bloom + Cursor Overlay) & Procedural Web Audio API
- **Tooling**: Bun & Vite

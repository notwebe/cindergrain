# Cindergrain

Cindergrain is a 60 FPS falling-sand sandbox in the browser. It simulates 35 elements, heat transfer, electric circuits, blast waves, glow effects, and 26 alchemy reactions.

## Features

### Elements (35 total in 5 groups)

- **Powders (8)**: Sand, Seed, Ash, Salt, Snow, Rust, Gunpowder, and Thermite.
- **Liquids (7)**: Water, Oil, Brine, Acid, Lava, Molten Glass, and Liquid N2.
- **Solids (9)**: Stone, Wood, Metal, Plant, Ice, Glass, Obsidian, Wax, and Crystal.
- **Gases and Energy (6)**: Fire, Smoke, Steam, Hydrogen, Toxic Gas, and Spark.
- **Circuits and Lab Tools (5)**: Wire, Fuse, C4, Cloner, and Void.

### Discovery Codex and Alchemist Mode

- The simulation tracks 26 reactions across 5 tiers and shows a notification for each new discovery.
- In **Sandbox Mode**, all 35 elements are available at once.
- In **Alchemist Mode**, you start with 10 base elements and 2 lab tools (`Cloner` and `Void`). You unlock the other 23 elements through live reactions and temperature changes.

### Heat Simulation and Thermal Vision

- Every cell holds a temperature from `-210°C` to `2500°C` and transfers heat to adjacent cells.
- Materials melt, freeze, boil, condense, and ignite at set temperature limits.
- Use the **Heat Wand** and **Cool Wand** to change cell temperatures directly.
- Turn on **Thermal Vision** to view a color heat map of the chamber.

### Electric Circuits and Explosions

- Electric pulses travel in one direction along `Wire` and `Metal` using Wireworld rules.
- `Spark` jumps across 1-cell air gaps, splits `Water` into `Hydrogen`, turns `Brine` into `Acid`, and melts `Sand` into `Molten Glass`.
- `Fuse` burns steadily to ignite `Gunpowder`, `Hydrogen`, and `C4` with blast waves.

### Visual Glow and Sound

- The primary canvas renders a `360 × 225` pixel grid. A second canvas adds a soft glow to fire, lava, sparks, acid, and crystals.
- The Web Audio engine generates sound effects in real time without external audio files. It plays fire crackle, acid hiss, electric zaps, explosions, and discovery chimes.

### Tools, Preset Scenes, and Vault

- Draw with 9 tools: Brush, Square, Line, Flood Fill, Spray, Heat Wand, Cool Wand, Eyedropper, and Eraser.
- Turn **Overwrite Solids** on or off to protect walls while you pour liquids.
- Undo or redo up to 15 actions.
- Load 5 starter scenes: *Alchemist's Crucible*, *Volcanic Island*, *Spark Detonator*, *Acid Foundry*, and *Cryo Terrarium*.
- Save up to 4 scenes in the local **Vault**, export 3× PNG images with glow, or import and export `.cinder.json` blueprints.

## Controls and Shortcuts

| Input | Action |
| :--- | :--- |
| **Left Drag** | Paint with the active tool (`Line` shows a preview on drag; `Fill` floods the area on click). |
| **Right Drag** | Erase cells directly. |
| **`Alt + Click`** | Sample the element under the pointer. |
| **Scroll Wheel** or `[` `]` | Change the brush size (`1–24`). |
| `Space` | Start or pause the simulation. |
| `.` | Advance the simulation by one step. |
| `C` | Clear the chamber. |
| `T` | Turn Thermal Vision on or off. |
| `B` | Turn the glow effect on or off. |
| `M` | Mute or unmute the audio. |
| `E` / `I` | Select the Eraser or Eyedropper tool. |
| `Ctrl+Z` / `Ctrl+Y` | Undo or redo the last action (`Ctrl+Shift+Z` also redoes). |
| `Escape` | Close the open drawer or modal. |

## Quick Start

1. Install the dependencies:

   ```bash
   bun install
   ```

2. Start the development server:

   ```bash
   bun run dev
   ```

### Available Commands

```bash
bun test           # Run physics, recipe graph, and serialization tests
bun run typecheck  # Run strict TypeScript type checks
bun run build      # Check types and build the production bundle
```

## Tech Stack

- **Interface**: React 19, TypeScript, Tailwind CSS v4, and Lucide Icons.
- **Simulation Engine**: Standalone TypeScript with TypedArrays (`Uint8Array`, `Float32Array`, and `Uint16Array`).
- **Graphics and Audio**: Dual Canvas2D layers and the Web Audio API.
- **Build Tools**: Bun and Vite.

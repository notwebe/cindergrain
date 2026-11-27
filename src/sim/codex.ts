import { ElementId, LAB_UTILITY_IDS, PRIMORDIAL_IDS } from './elements';

export interface RecipeDef {
  id: string;
  name: string;
  tier: 1 | 2 | 3 | 4 | 5;
  inputs: string[];
  inputElementIds?: ElementId[];
  outputs: ElementId[];
  hint: string;
  description: string;
}

export const RECIPES: readonly RecipeDef[] = [
  // Tier 1 — Foundational Transmutations
  {
    id: 'sprout-plant',
    name: 'Botanical Awakening',
    tier: 1,
    inputs: ['Seed', 'Water'],
    inputElementIds: [ElementId.SEED, ElementId.WATER],
    outputs: [ElementId.PLANT],
    hint: 'Nourish a dormant seed with water to awaken living greenery.',
    description: 'Seeds drink surrounding moisture and sprout into climbing organic vines.',
  },
  {
    id: 'wood-burn',
    name: 'Carbon Reduction',
    tier: 1,
    inputs: ['Wood / Plant', 'Fire'],
    inputElementIds: [ElementId.WOOD, ElementId.FIRE],
    outputs: [ElementId.SMOKE, ElementId.ASH],
    hint: 'Set wood or foliage ablaze to gather fine mineral residue and smoke.',
    description: 'Combustion reduces organic matter into rising smoke and settled ash.',
  },
  {
    id: 'water-boil',
    name: 'Vaporization',
    tier: 1,
    inputs: ['Water', 'Heat (>100°C)'],
    inputElementIds: [ElementId.WATER],
    outputs: [ElementId.STEAM],
    hint: 'Heat water past its boiling threshold with Fire, Lava, or the Heat Wand.',
    description: 'Thermal energy turns liquid water into buoyant billowing steam.',
  },
  {
    id: 'water-freeze',
    name: 'Crystalline Frost',
    tier: 1,
    inputs: ['Water', 'Cold (<0°C)'],
    inputElementIds: [ElementId.WATER],
    outputs: [ElementId.ICE],
    hint: 'Chill water below freezing with the Cool Wand or cryogenic fluids.',
    description: 'Sub-zero cooling locks water molecules into solid ice.',
  },
  {
    id: 'stone-melt',
    name: 'Magmatic Liquefaction',
    tier: 1,
    inputs: ['Stone', 'Heat (>1200°C)'],
    inputElementIds: [ElementId.STONE],
    outputs: [ElementId.LAVA],
    hint: 'Apply extreme heat (>1200°C) directly to solid stone.',
    description: 'Intense thermal flux melts bedrock into glowing incandescent lava.',
  },
  {
    id: 'fulgurite-glass',
    name: 'Fulgurite Fusion',
    tier: 1,
    inputs: ['Sand', 'Spark / Heat (>1100°C)'],
    inputElementIds: [ElementId.SAND, ElementId.SPARK],
    outputs: [ElementId.MOLTEN_GLASS],
    hint: 'Strike sand with an electric spark or superheat it past 1100°C.',
    description: 'Silica grains fuse instantly into glowing molten glass.',
  },
  {
    id: 'electrolysis',
    name: 'Spark Electrolysis',
    tier: 1,
    inputs: ['Water', 'Spark'],
    inputElementIds: [ElementId.WATER, ElementId.SPARK],
    outputs: [ElementId.HYDROGEN],
    hint: 'Discharge electrical sparks directly into pure water.',
    description: 'High-voltage current splits water into ultra-light explosive hydrogen gas.',
  },
  {
    id: 'oil-solidify',
    name: 'Paraffin Congealing',
    tier: 1,
    inputs: ['Oil', 'Cold (<-15°C)'],
    inputElementIds: [ElementId.OIL],
    outputs: [ElementId.WAX],
    hint: 'Freeze liquid oil well below zero using the Cool Wand or Liquid N2.',
    description: 'Cold hydrocarbon chains solidify into malleable waxy blocks.',
  },

  // Tier 2 — Secondary Alchemy
  {
    id: 'steam-snow',
    name: 'Alpine Precipitation',
    tier: 2,
    inputs: ['Steam', 'Cold (<0°C)'],
    inputElementIds: [ElementId.STEAM],
    outputs: [ElementId.SNOW],
    hint: 'Freeze rising steam clouds in mid-air before they condense.',
    description: 'Sub-zero vapor crystallizes directly into drifting snowflakes.',
  },
  {
    id: 'obsidian-quench',
    name: 'Volcanic Quench',
    tier: 2,
    inputs: ['Lava', 'Water / Ice'],
    inputElementIds: [ElementId.LAVA, ElementId.WATER],
    outputs: [ElementId.OBSIDIAN, ElementId.STEAM],
    hint: 'Pour water or drop ice onto molten lava to flash-quench it.',
    description: 'Rapid cooling vitrifies lava into blast-proof obsidian and bursts of steam.',
  },
  {
    id: 'glass-anneal',
    name: 'Silica Annealing',
    tier: 2,
    inputs: ['Molten Glass', 'Cooling (<600°C)'],
    inputElementIds: [ElementId.MOLTEN_GLASS],
    outputs: [ElementId.GLASS],
    hint: 'Allow molten glass to cool below 600°C naturally or with the Cool Wand.',
    description: 'Cooling liquid silica solidifies into acid-proof laboratory glass.',
  },
  {
    id: 'mineral-brine',
    name: 'Alkaline Leaching',
    tier: 2,
    inputs: ['Ash', 'Water'],
    inputElementIds: [ElementId.ASH, ElementId.WATER],
    outputs: [ElementId.BRINE],
    hint: 'Wash wood ash into water to dissolve its mineral salts.',
    description: 'Ash infuses water with dissolved salts, producing dense conductive brine.',
  },
  {
    id: 'cryo-condense',
    name: 'Cryogenic Condensation',
    tier: 2,
    inputs: ['Ice', 'Deep Cold (<-140°C)'],
    inputElementIds: [ElementId.ICE],
    outputs: [ElementId.LIQUID_NITROGEN],
    hint: 'Subject solid ice to relentless Cool Wand chill below -140°C.',
    description: 'Extreme cryogenic cooling yields ultra-frigid Liquid N2.',
  },
  {
    id: 'metal-corrosion',
    name: 'Galvanic Oxidation',
    tier: 2,
    inputs: ['Metal', 'Brine / Water'],
    inputElementIds: [ElementId.METAL, ElementId.BRINE],
    outputs: [ElementId.RUST],
    hint: 'Expose bare metal to brine (or prolonged water) to corrode its surface.',
    description: 'Electrolytes oxidize metal into flaky reddish-brown rust powder.',
  },
  {
    id: 'hydrogen-blast',
    name: 'Hydrogen Ignition',
    tier: 2,
    inputs: ['Hydrogen', 'Fire / Spark'],
    inputElementIds: [ElementId.HYDROGEN, ElementId.FIRE],
    outputs: [ElementId.FIRE, ElementId.STEAM],
    hint: 'Ignite trapped hydrogen gas with a spark or open flame.',
    description: 'Hydrogen combusts violently in a concussive flash, leaving hot steam.',
  },

  // Tier 3 — Mineral & Reagent Synthesis
  {
    id: 'brine-evaporate',
    name: 'Solar Panning',
    tier: 3,
    inputs: ['Brine', 'Heat (>100°C)'],
    inputElementIds: [ElementId.BRINE],
    outputs: [ElementId.SALT, ElementId.STEAM],
    hint: 'Boil off brine to crystallize the dissolved mineral grains left behind.',
    description: 'Evaporation separates brine into rising steam and pure white salt.',
  },
  {
    id: 'chlor-alkali',
    name: 'Chlor-Alkali Cell',
    tier: 3,
    inputs: ['Brine', 'Spark'],
    inputElementIds: [ElementId.BRINE, ElementId.SPARK],
    outputs: [ElementId.ACID, ElementId.HYDROGEN],
    hint: 'Pass an electric spark through concentrated brine.',
    description: 'High-voltage electrolysis turns brine into corrosive acid and hydrogen.',
  },
  {
    id: 'thermite-mix',
    name: 'Aluminothermic Blend',
    tier: 3,
    inputs: ['Rust', 'Oil'],
    inputElementIds: [ElementId.RUST, ElementId.OIL],
    outputs: [ElementId.THERMITE],
    hint: 'Bind iron rust flakes together using liquid oil.',
    description: 'Rust suspended in oil forms volatile high-temperature thermite.',
  },
  {
    id: 'road-salt-melt',
    name: 'Cryoscopic Thaw',
    tier: 3,
    inputs: ['Salt', 'Ice'],
    inputElementIds: [ElementId.SALT, ElementId.ICE],
    outputs: [ElementId.BRINE],
    hint: 'Sprinkle mineral salt onto solid ice to depress its freezing point.',
    description: 'Salt melts ice on contact, pooling into cold liquid brine.',
  },

  // Tier 4 — Advanced Alchemy & Pyrotechnics
  {
    id: 'acid-fumes',
    name: 'Caustic Dissolution',
    tier: 4,
    inputs: ['Acid', 'Stone / Metal / Wood'],
    inputElementIds: [ElementId.ACID, ElementId.STONE],
    outputs: [ElementId.TOXIC_GAS],
    hint: 'Drop corrosive acid onto dissolvable stone, metal, or wood.',
    description: 'Acid eats through solids while off-gassing rising emerald toxic fumes.',
  },
  {
    id: 'black-powder',
    name: 'Black Powder Mill',
    tier: 4,
    inputs: ['Salt', 'Ash'],
    inputElementIds: [ElementId.SALT, ElementId.ASH],
    outputs: [ElementId.GUNPOWDER],
    hint: 'Grind mineral salt together with charred ash.',
    description: 'Mineral oxidizers and carbon ash combine into explosive gunpowder.',
  },
  {
    id: 'alchemical-crystal',
    name: 'Vitreous Gemcraft',
    tier: 4,
    inputs: ['Salt', 'Molten Glass'],
    inputElementIds: [ElementId.SALT, ElementId.MOLTEN_GLASS],
    outputs: [ElementId.CRYSTAL],
    hint: 'Drop mineral salt directly into glowing molten glass.',
    description: 'Doping molten silica with salt nucleates luminous amethyst crystals.',
  },
  {
    id: 'crystal-bloom',
    name: 'Brine Crystallization',
    tier: 4,
    inputs: ['Crystal', 'Brine'],
    inputElementIds: [ElementId.CRYSTAL, ElementId.BRINE],
    outputs: [ElementId.CRYSTAL],
    hint: 'Submerge a seed crystal inside mineral brine to watch it grow.',
    description: 'Crystals draw minerals from adjacent brine to propagate new facets.',
  },
  {
    id: 'thermite-meltdown',
    name: 'Thermite Lance',
    tier: 4,
    inputs: ['Thermite', 'Fire / Spark'],
    inputElementIds: [ElementId.THERMITE, ElementId.FIRE],
    outputs: [ElementId.LAVA, ElementId.FIRE],
    hint: 'Ignite thermite with a flame or spark atop metal or stone.',
    description: 'Exothermic reaction reaches 2200°C, liquefying nearby metal and stone.',
  },

  // Tier 5 — Masterwork Ordnance
  {
    id: 'blast-fuse',
    name: 'Pyrotechnic Cord',
    tier: 5,
    inputs: ['Plant', 'Gunpowder'],
    inputElementIds: [ElementId.PLANT, ElementId.GUNPOWDER],
    outputs: [ElementId.FUSE],
    hint: 'Coat living plant fibers with loose gunpowder.',
    description: 'Impregnating plant matter with gunpowder creates a slow-burning fuse.',
  },
  {
    id: 'c4-synthesis',
    name: 'Plasticized Charge',
    tier: 5,
    inputs: ['Wax', 'Gunpowder'],
    inputElementIds: [ElementId.WAX, ElementId.GUNPOWDER],
    outputs: [ElementId.C4],
    hint: 'Knead solid wax together with gunpowder for a stable shaped charge.',
    description: 'Wax stabilizes gunpowder into high-yield C4 detonated by sparks.',
  },
] as const;

export const RECIPE_BY_ID: ReadonlyMap<string, RecipeDef> = new Map(
  RECIPES.map((recipe) => [recipe.id, recipe])
);

export function getUnlockedElementIds(discoveredRecipeIds: Iterable<string>): Set<ElementId> {
  const unlocked = new Set<ElementId>([...PRIMORDIAL_IDS, ...LAB_UTILITY_IDS]);
  for (const recipeId of discoveredRecipeIds) {
    const recipe = RECIPE_BY_ID.get(recipeId);
    if (!recipe) continue;
    for (const outId of recipe.outputs) {
      unlocked.add(outId);
    }
  }
  return unlocked;
}

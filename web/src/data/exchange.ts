/**
 * Species Research Credit (SRC) exchange (Spec 02). Each species' SRC buys only that species' parts.
 * Standard components open at RL 3 (uncommon) and RL 4 (rare); rare organs and very rare parts need RL 5,
 * so no rare organ can be exchanged before RL 5. Costs follow the spec examples.
 */
export const SRC = {
  /** Successful standard hunt. */
  perHunt: 1,
  /** Successful Alpha or Mutated hunt (M11.3), paid to the base species. */
  perVariantHunt: 2,
  /** One part-objective bonus per hunt: every part of the target broken. */
  allParts: 1,
} as const;

export interface ExchangeEntry {
  species: string;
  itemId: string;
  src: number;
  rl: number;
  /** Rare organ: always RL 5. */
  organ?: boolean;
  /** Mutated special (M11.3): also needs this variant discovered. */
  variant?: string;
}

const UNCOMMON = { src: 3, rl: 3 };
const RARE_PART = { src: 8, rl: 4 };
const RARE_ORGAN = { src: 8, rl: 5, organ: true };
const VERY_RARE = { src: 20, rl: 5, organ: true };
/** Spec 02: mutated special, 16 SRC at RL 5 plus discovery of the variant. */
const MUTATED_SPECIAL = { src: 16, rl: 5, organ: true };

export const EXCHANGE: ExchangeEntry[] = [
  { species: 'hexstalker', itemId: 'razor_talon', ...UNCOMMON },
  { species: 'hexstalker', itemId: 'reinforced_chitin', ...UNCOMMON },
  { species: 'hexstalker', itemId: 'optical_membrane', ...UNCOMMON },
  { species: 'hexstalker', itemId: 'pristine_scythe', ...RARE_PART },
  { species: 'hexstalker', itemId: 'phase_membrane', ...RARE_PART },
  { species: 'hexstalker', itemId: 'phase_lens', ...RARE_ORGAN },
  { species: 'hexstalker', itemId: 'neural_core', ...VERY_RARE },
  { species: 'hexstalker', itemId: 'mutated_neural_core', ...MUTATED_SPECIAL, variant: 'hexstalker_mutated' },
  { species: 'rifthound', itemId: 'rift_fang', ...UNCOMMON },
  { species: 'rifthound', itemId: 'rift_sinew', ...UNCOMMON },
  { species: 'rifthound', itemId: 'rift_gland', ...RARE_ORGAN },
  { species: 'glasswraith', itemId: 'prism_fragment', ...UNCOMMON },
  { species: 'glasswraith', itemId: 'mirror_fin', ...UNCOMMON },
  { species: 'glasswraith', itemId: 'veil_silk', ...UNCOMMON },
  { species: 'glasswraith', itemId: 'wraith_prism', ...RARE_ORGAN },
  { species: 'mirebelcher', itemId: 'acid_sac', ...UNCOMMON },
  { species: 'mirebelcher', itemId: 'bile_gland', ...UNCOMMON },
  { species: 'mirebelcher', itemId: 'rust_shell', ...UNCOMMON },
  { species: 'mirebelcher', itemId: 'mire_pearl', ...RARE_ORGAN },
  { species: 'sporemother', itemId: 'veil_spore', ...UNCOMMON },
  { species: 'sporemother', itemId: 'brood_pod', ...UNCOMMON },
  { species: 'sporemother', itemId: 'tendril_fiber', ...UNCOMMON },
  { species: 'sporemother', itemId: 'mycelial_heart', ...RARE_ORGAN },
  { species: 'guttermaw', itemId: 'grinder_tooth', ...UNCOMMON },
  { species: 'guttermaw', itemId: 'bellow_membrane', ...UNCOMMON },
  { species: 'guttermaw', itemId: 'digging_claw', ...UNCOMMON },
  { species: 'guttermaw', itemId: 'sump_plate', ...UNCOMMON },
  { species: 'guttermaw', itemId: 'maw_heart', ...RARE_ORGAN },
  { species: 'ashcrawler', itemId: 'cinder_gland', ...UNCOMMON },
  { species: 'ashcrawler', itemId: 'vent_chimney', ...UNCOMMON },
  { species: 'ashcrawler', itemId: 'slag_club', ...UNCOMMON },
  { species: 'ashcrawler', itemId: 'ember_heart', ...RARE_ORGAN },
  { species: 'ironmaw', itemId: 'mandible_shard', ...UNCOMMON },
  { species: 'ironmaw', itemId: 'ram_plate', ...UNCOMMON },
  { species: 'ironmaw', itemId: 'greave_bolt', ...UNCOMMON },
  { species: 'ironmaw', itemId: 'siege_shell', ...UNCOMMON },
  { species: 'ironmaw', itemId: 'furnace_core', ...RARE_ORGAN },
  { species: 'voltshrike', itemId: 'coil_filament', ...UNCOMMON },
  { species: 'voltshrike', itemId: 'arc_talon', ...UNCOMMON },
  { species: 'voltshrike', itemId: 'capacitor_cell', ...UNCOMMON },
  { species: 'voltshrike', itemId: 'storm_heart', ...RARE_ORGAN },
  { species: 'glasswraith', itemId: 'mutated_heart_prism', ...MUTATED_SPECIAL, variant: 'glasswraith_mutated' },
];

/** Save flag set the first time a hunter sights a variant. */
export const variantFlag = (alienId: string) => `variant.discovered.${alienId}`;

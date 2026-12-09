import type { ItemId } from './items';

/**
 * A reward opportunity is earned by a specific event during a hunt.
 * Each opportunity draws from its own table, at most once per hunt.
 */
export type RewardOpportunity = 'completion' | 'elimination' | 'capture' | `partBreak:${string}` | `partSever:${string}` | `optional:${string}`
  /** The second target of a double threat (M11.4b) has its own exclusive carve and capture pools. */
  | 'elimination:second' | 'capture:second';

/** One independent roll: `chance` (0..1] to receive quantityMin..quantityMax of the item. */
export interface WeightedDrop {
  itemId: ItemId;
  chance: number;
  quantityMin: number;
  quantityMax: number;
  /** A rare extra on top of the guaranteed drop. Shown as "bonus" in the notebook. */
  bonus?: boolean;
}

export interface RewardTable {
  id: string;
  opportunity: RewardOpportunity;
  label: string;
  credits: number;
  rolls: WeightedDrop[];
  /** Kept only so results rolled by older builds still display. No contract uses it. */
  legacy?: boolean;
}

const g = (itemId: ItemId, n: number): WeightedDrop => ({ itemId, chance: 1, quantityMin: n, quantityMax: n });
const bonus = (itemId: ItemId, chance: number): WeightedDrop => ({ itemId, chance, quantityMin: 1, quantityMax: 1, bonus: true });

// Hexstalker tables follow Spec 02 (proposed balancing, approved by Dennis 2026-10-22).
// Credits are provisional until the economy simulation.
export const REWARD_TABLES: RewardTable[] = [
  {
    id: 'hx2_completion', opportunity: 'completion', label: 'Contract completion', credits: 800,
    rolls: [g('hex_chitin', 3), bonus('razor_talon', 0.5), bonus('neural_core', 0.03)],
  },
  {
    id: 'hx2_elimination', opportunity: 'elimination', label: 'Elimination carve', credits: 0,
    rolls: [g('hex_chitin', 2), bonus('optical_membrane', 0.25)],
  },
  // Capture (M11.1): exclusive with elimination. Spec 02 values for Hexstalker; others provisional.
  {
    id: 'hx2_capture', opportunity: 'capture', label: 'Capture', credits: 0,
    rolls: [g('preserved_neural_tissue', 1), bonus('intact_optical_membrane', 0.35)],
  },
  {
    id: 'hx2_crest_break', opportunity: 'partBreak:crest', label: 'Optical crest broken', credits: 100,
    rolls: [g('optical_fragment', 2), bonus('phase_lens', 0.12)],
  },
  {
    id: 'hx2_scythe_l_sever', opportunity: 'partSever:scythe_l', label: 'Left scythe severed', credits: 100,
    rolls: [g('scythe_shard', 1), bonus('pristine_scythe', 0.07)],
  },
  {
    id: 'hx2_scythe_r_sever', opportunity: 'partSever:scythe_r', label: 'Right scythe severed', credits: 100,
    rolls: [g('scythe_shard', 1), bonus('pristine_scythe', 0.07)],
  },
  {
    id: 'hx2_plating_break', opportunity: 'partBreak:plating', label: 'Rear plating broken', credits: 100,
    rolls: [g('reinforced_chitin', 2), bonus('phase_membrane', 0.15)],
  },
  {
    id: 'hx_no_downs', opportunity: 'optional:noDowns', label: 'No incapacitations', credits: 150,
    rolls: [g('hex_chitin', 1)],
  },
  // Rifthound (RF-002). Provisional values in the Spec 02 shape: guaranteed fragment + tagged bonus.
  {
    id: 'rf_completion', opportunity: 'completion', label: 'Contract completion', credits: 500,
    rolls: [g('rift_hide', 3), bonus('rift_fang', 0.45), bonus('rift_gland', 0.04)],
  },
  {
    id: 'rf_elimination', opportunity: 'elimination', label: 'Elimination carve', credits: 0,
    rolls: [g('rift_hide', 2), bonus('rift_sinew', 0.25)],
  },
  {
    id: 'rf_capture', opportunity: 'capture', label: 'Capture', credits: 0,
    rolls: [g('preserved_rift_marrow', 1), bonus('rift_fang', 0.35)],
  },
  {
    id: 'rf_jaw_break', opportunity: 'partBreak:jaw', label: 'Split jaw broken', credits: 80,
    rolls: [g('rift_fang', 1), bonus('rift_gland', 0.1)],
  },
  {
    id: 'rf_quills_break', opportunity: 'partBreak:quills', label: 'Dorsal quills broken', credits: 80,
    rolls: [g('rift_quill', 2), bonus('rift_gland', 0.08)],
  },
  {
    id: 'rf_haunch_break', opportunity: 'partBreak:haunches', label: 'Hind haunches broken', credits: 80,
    rolls: [g('rift_sinew', 2), bonus('rift_gland', 0.1)],
  },
  {
    id: 'rf_no_downs', opportunity: 'optional:noDowns', label: 'No incapacitations', credits: 100,
    rolls: [g('rift_hide', 1)],
  },
  // Glasswraith (GW-004)
  {
    id: 'gw_completion', opportunity: 'completion', label: 'Contract completion', credits: 650,
    rolls: [g('glass_shard', 3), bonus('veil_silk', 0.4), bonus('wraith_prism', 0.04)],
  },
  {
    id: 'gw_elimination', opportunity: 'elimination', label: 'Elimination carve', credits: 0,
    rolls: [g('glass_shard', 2), bonus('prism_fragment', 0.25)],
  },
  {
    id: 'gw_capture', opportunity: 'capture', label: 'Capture', credits: 0,
    rolls: [g('living_veil_strand', 1), bonus('veil_silk', 0.35)],
  },
  {
    id: 'gw_prism_break', opportunity: 'partBreak:prism', label: 'Heart prism cracked', credits: 90,
    rolls: [g('prism_fragment', 2), bonus('wraith_prism', 0.12)],
  },
  {
    id: 'gw_fins_break', opportunity: 'partBreak:fins', label: 'Mirror fins broken', credits: 90,
    rolls: [g('mirror_fin', 2), bonus('wraith_prism', 0.08)],
  },
  {
    id: 'gw_shroud_sever', opportunity: 'partSever:shroud', label: 'Veil shroud torn off', credits: 90,
    rolls: [g('veil_silk', 1), bonus('wraith_prism', 0.1)],
  },
  {
    id: 'gw_no_downs', opportunity: 'optional:noDowns', label: 'No incapacitations', credits: 120,
    rolls: [g('glass_shard', 1)],
  },
  // Voltshrike (VS-006 and the Chapter 1 story fight, M12.2). Proposals.
  {
    id: 'vs_completion', opportunity: 'completion', label: 'Contract completion', credits: 900,
    rolls: [g('storm_plume', 3), bonus('capacitor_cell', 0.4), bonus('storm_heart', 0.04)],
  },
  {
    id: 'vs_elimination', opportunity: 'elimination', label: 'Elimination carve', credits: 0,
    rolls: [g('storm_plume', 2), bonus('arc_talon', 0.25)],
  },
  {
    id: 'vs_capture', opportunity: 'capture', label: 'Capture', credits: 0,
    rolls: [g('living_capacitor', 1), bonus('coil_filament', 0.35)],
  },
  {
    id: 'vs_crest_break', opportunity: 'partBreak:crest', label: 'Coil crest broken', credits: 100,
    rolls: [g('coil_filament', 2), bonus('storm_heart', 0.12)],
  },
  {
    id: 'vs_wings_break', opportunity: 'partBreak:wings', label: 'Storm wings broken', credits: 100,
    rolls: [g('storm_plume', 3), bonus('storm_heart', 0.08)],
  },
  {
    id: 'vs_talons_sever', opportunity: 'partSever:talons', label: 'Shock talons severed', credits: 100,
    rolls: [g('arc_talon', 2), bonus('storm_heart', 0.1)],
  },
  {
    id: 'vs_capacitor_break', opportunity: 'partBreak:capacitor', label: 'Tail capacitor broken', credits: 100,
    rolls: [g('capacitor_cell', 2), bonus('storm_heart', 0.1)],
  },
  {
    id: 'vs_no_downs', opportunity: 'optional:noDowns', label: 'No incapacitations', credits: 150,
    rolls: [g('storm_plume', 1)],
  },
  // Mirebelcher (MB-011, Ch2.2). Proposals.
  {
    id: 'mb_completion', opportunity: 'completion', label: 'Contract completion', credits: 800,
    rolls: [g('mire_hide', 3), bonus('acid_sac', 0.4), bonus('mire_pearl', 0.04)],
  },
  {
    id: 'mb_elimination', opportunity: 'elimination', label: 'Elimination carve', credits: 0,
    rolls: [g('mire_hide', 2), bonus('rust_shell', 0.25)],
  },
  {
    id: 'mb_capture', opportunity: 'capture', label: 'Capture', credits: 0,
    rolls: [g('living_bile_culture', 1), bonus('bile_gland', 0.35)],
  },
  {
    id: 'mb_sacs_break', opportunity: 'partBreak:sacs', label: 'Acid sacs burst', credits: 100,
    rolls: [g('acid_sac', 2), bonus('mire_pearl', 0.1)],
  },
  {
    id: 'mb_throat_break', opportunity: 'partBreak:throat', label: 'Belch throat broken', credits: 100,
    rolls: [g('bile_gland', 2), bonus('mire_pearl', 0.08)],
  },
  {
    id: 'mb_shell_break', opportunity: 'partBreak:shell', label: 'Rust shell cracked', credits: 100,
    rolls: [g('rust_shell', 2), bonus('mire_pearl', 0.1)],
  },
  {
    id: 'mb_no_downs', opportunity: 'optional:noDowns', label: 'No incapacitations', credits: 150,
    rolls: [g('mire_hide', 1)],
  },
  // Sporemother (SM-013, Ch2.3). Proposals.
  {
    id: 'sm_completion', opportunity: 'completion', label: 'Contract completion', credits: 1000,
    rolls: [g('spore_cap', 3), bonus('veil_spore', 0.4), bonus('mycelial_heart', 0.04)],
  },
  {
    id: 'sm_elimination', opportunity: 'elimination', label: 'Elimination carve', credits: 0,
    rolls: [g('spore_cap', 2), bonus('tendril_fiber', 0.25)],
  },
  {
    id: 'sm_capture', opportunity: 'capture', label: 'Capture', credits: 0,
    rolls: [g('living_spore_colony', 1), bonus('brood_pod', 0.35)],
  },
  {
    id: 'sm_crown_break', opportunity: 'partBreak:crown', label: 'Spore crown broken', credits: 120,
    rolls: [g('veil_spore', 2), bonus('mycelial_heart', 0.1)],
  },
  {
    id: 'sm_pods_break', opportunity: 'partBreak:pods', label: 'Brood pods broken', credits: 120,
    rolls: [g('brood_pod', 2), bonus('mycelial_heart', 0.08)],
  },
  {
    id: 'sm_tendrils_sever', opportunity: 'partSever:tendrils', label: 'Feeding tendrils severed', credits: 120,
    rolls: [g('tendril_fiber', 2), bonus('mycelial_heart', 0.1)],
  },
  {
    id: 'sm_veil_break', opportunity: 'partBreak:veil', label: 'Veil membrane torn', credits: 120,
    rolls: [g('veil_spore', 1), g('spore_cap', 2), bonus('mycelial_heart', 0.12)],
  },
  {
    id: 'sm_no_downs', opportunity: 'optional:noDowns', label: 'No incapacitations', credits: 180,
    rolls: [g('spore_cap', 1)],
  },
  // Guttermaw (GM-014, Ch2.4). Proposals.
  {
    id: 'gm_completion', opportunity: 'completion', label: 'Contract completion', credits: 1300,
    rolls: [g('maw_hide', 4), bonus('sump_plate', 0.4), bonus('maw_heart', 0.05)],
  },
  {
    id: 'gm_elimination', opportunity: 'elimination', label: 'Elimination carve', credits: 0,
    rolls: [g('maw_hide', 2), bonus('grinder_tooth', 0.25)],
  },
  {
    id: 'gm_capture', opportunity: 'capture', label: 'Capture', credits: 0,
    rolls: [g('living_maw_gland', 1), bonus('bellow_membrane', 0.35)],
  },
  {
    id: 'gm_jaw_break', opportunity: 'partBreak:jaw', label: 'Grinder jaw broken', credits: 150,
    rolls: [g('grinder_tooth', 2), bonus('maw_heart', 0.1)],
  },
  {
    id: 'gm_sac_break', opportunity: 'partBreak:sac', label: 'Bellow sac burst', credits: 150,
    rolls: [g('bellow_membrane', 2), bonus('maw_heart', 0.08)],
  },
  {
    id: 'gm_claws_sever', opportunity: 'partSever:claws', label: 'Digging claws severed', credits: 150,
    rolls: [g('digging_claw', 2), bonus('maw_heart', 0.1)],
  },
  {
    id: 'gm_hide_break', opportunity: 'partBreak:hide', label: 'Sump hide cracked', credits: 150,
    rolls: [g('sump_plate', 2), bonus('maw_heart', 0.1)],
  },
  {
    id: 'gm_no_downs', opportunity: 'optional:noDowns', label: 'No incapacitations', credits: 200,
    rolls: [g('maw_hide', 2)],
  },
  {
    id: 'ac_completion', opportunity: 'completion', label: 'Contract completion', credits: 1350,
    rolls: [g('ash_scale', 4), bonus('cinder_gland', 0.4), bonus('ember_heart', 0.05)],
  },
  {
    id: 'ac_elimination', opportunity: 'elimination', label: 'Elimination carve', credits: 0,
    rolls: [g('ash_scale', 2), bonus('vent_chimney', 0.25)],
  },
  {
    id: 'ac_capture', opportunity: 'capture', label: 'Capture', credits: 0,
    rolls: [g('living_cinder_sac', 1), bonus('cinder_gland', 0.35)],
  },
  {
    id: 'ac_glands_break', opportunity: 'partBreak:glands', label: 'Cinder glands burst', credits: 160,
    rolls: [g('cinder_gland', 2), bonus('ember_heart', 0.08)],
  },
  {
    id: 'ac_vents_break', opportunity: 'partBreak:vents', label: 'Ash vents broken', credits: 160,
    rolls: [g('vent_chimney', 2), bonus('ember_heart', 0.12)],
  },
  {
    id: 'ac_tail_sever', opportunity: 'partSever:tail', label: 'Slag tail severed', credits: 160,
    rolls: [g('slag_club', 2), bonus('ember_heart', 0.08)],
  },
  {
    id: 'ac_no_downs', opportunity: 'optional:noDowns', label: 'No incapacitations', credits: 200,
    rolls: [g('ash_scale', 2)],
  },
  {
    id: 'im_completion', opportunity: 'completion', label: 'Contract completion', credits: 1500,
    rolls: [g('iron_hide', 4), bonus('siege_shell', 0.4), bonus('furnace_core', 0.05)],
  },
  {
    id: 'im_elimination', opportunity: 'elimination', label: 'Elimination carve', credits: 0,
    rolls: [g('iron_hide', 2), bonus('mandible_shard', 0.25)],
  },
  {
    id: 'im_capture', opportunity: 'capture', label: 'Capture', credits: 0,
    rolls: [g('living_iron_marrow', 1), bonus('greave_bolt', 0.35)],
  },
  {
    id: 'im_mandibles_break', opportunity: 'partBreak:mandibles', label: 'Scrap mandibles broken', credits: 170,
    rolls: [g('mandible_shard', 2), bonus('furnace_core', 0.08)],
  },
  {
    id: 'im_ram_break', opportunity: 'partBreak:ram', label: 'Ram plate broken', credits: 170,
    rolls: [g('ram_plate', 2), bonus('furnace_core', 0.1)],
  },
  {
    id: 'im_legs_break', opportunity: 'partBreak:legs', label: 'Leg armor broken', credits: 170,
    rolls: [g('greave_bolt', 2), bonus('furnace_core', 0.08)],
  },
  {
    id: 'im_shell_break', opportunity: 'partBreak:shell', label: 'Siege shell cracked', credits: 170,
    rolls: [g('siege_shell', 2), bonus('furnace_core', 0.12)],
  },
  {
    id: 'im_no_downs', opportunity: 'optional:noDowns', label: 'No incapacitations', credits: 220,
    rolls: [g('iron_hide', 2)],
  },
  {
    // One-time story payout: enough for a first Voltshrike piece without a repeat hunt.
    id: 'st1_completion', opportunity: 'completion', label: 'Chapter 1 complete', credits: 1500,
    rolls: [g('storm_plume', 4), g('coil_filament', 1), g('capacitor_cell', 1)],
  },
  {
    id: 'st2_completion', opportunity: 'completion', label: 'Chapter 2 complete', credits: 2000,
    rolls: [g('maw_hide', 5), g('sump_plate', 1), g('grinder_tooth', 2)],
  },
  // Variants (M11.3). Proposals: about 2x the standard credits, a variant-only material and a rare bonus.
  {
    id: 'rfa_completion', opportunity: 'completion', label: 'Contract completion', credits: 1100,
    rolls: [g('rift_hide', 4), g('alpha_rift_mane', 1), bonus('rift_gland', 0.12), bonus('alpha_rift_heart', 0.05)],
  },
  {
    id: 'rfa_elimination', opportunity: 'elimination', label: 'Elimination carve', credits: 0,
    rolls: [g('rift_sinew', 2), bonus('alpha_rift_mane', 0.3)],
  },
  {
    id: 'rfa_no_downs', opportunity: 'optional:noDowns', label: 'No incapacitations', credits: 200,
    rolls: [g('rift_fang', 1)],
  },
  {
    id: 'gwm_completion', opportunity: 'completion', label: 'Contract completion', credits: 1400,
    rolls: [g('glass_shard', 4), g('bloom_crystal', 1), bonus('wraith_prism', 0.1), bonus('mutated_heart_prism', 0.04)],
  },
  {
    id: 'gwm_elimination', opportunity: 'elimination', label: 'Elimination carve', credits: 0,
    rolls: [g('prism_fragment', 2), bonus('bloom_crystal', 0.3)],
  },
  {
    id: 'gwm_no_downs', opportunity: 'optional:noDowns', label: 'No incapacitations', credits: 250,
    rolls: [g('veil_silk', 1)],
  },
  {
    id: 'hxa_completion', opportunity: 'completion', label: 'Contract completion', credits: 1700,
    rolls: [g('hex_chitin', 4), g('alpha_scythe_edge', 1), bonus('pristine_scythe', 0.12), bonus('alpha_neural_core', 0.05)],
  },
  {
    id: 'hxa_elimination', opportunity: 'elimination', label: 'Elimination carve', credits: 0,
    rolls: [g('reinforced_chitin', 2), bonus('alpha_scythe_edge', 0.3)],
  },
  {
    id: 'hxa_no_downs', opportunity: 'optional:noDowns', label: 'No incapacitations', credits: 300,
    rolls: [g('razor_talon', 1)],
  },
  {
    id: 'hxm_completion', opportunity: 'completion', label: 'Contract completion', credits: 2000,
    rolls: [g('hex_chitin', 4), g('static_ganglion', 1), bonus('neural_core', 0.1), bonus('mutated_neural_core', 0.04)],
  },
  {
    id: 'hxm_elimination', opportunity: 'elimination', label: 'Elimination carve', credits: 0,
    rolls: [g('reinforced_chitin', 2), bonus('static_ganglion', 0.3)],
  },
  {
    id: 'hxm_no_downs', opportunity: 'optional:noDowns', label: 'No incapacitations', credits: 350,
    rolls: [g('phase_membrane', 1)],
  },
  // Double threat (M11.4b) DT-501: Rifthound first, Glasswraith second. Proposals.
  {
    id: 'dt_completion', opportunity: 'completion', label: 'Contract completion', credits: 1400,
    rolls: [g('rift_hide', 3), g('glass_shard', 3), bonus('rift_gland', 0.06), bonus('wraith_prism', 0.06)],
  },
  {
    id: 'dt_gw_elimination', opportunity: 'elimination:second', label: 'Glasswraith carve', credits: 0,
    rolls: [g('glass_shard', 2), bonus('prism_fragment', 0.25)],
  },
  {
    id: 'dt_gw_capture', opportunity: 'capture:second', label: 'Glasswraith capture', credits: 0,
    rolls: [g('living_veil_strand', 1), bonus('veil_silk', 0.35)],
  },
  {
    id: 'dt_no_downs', opportunity: 'optional:noDowns', label: 'No incapacitations', credits: 250,
    rolls: [g('rift_fang', 1), g('mirror_fin', 1)],
  },
  // v0.1–0.3 Hexstalker tables. Unused by contracts; results already rolled with them keep displaying.
  {
    id: 'hx_completion', opportunity: 'completion', label: 'Contract completion', credits: 300, legacy: true,
    rolls: [
      { itemId: 'hex_chitin', chance: 1, quantityMin: 2, quantityMax: 4 },
      { itemId: 'razor_talon', chance: 0.55, quantityMin: 1, quantityMax: 1 },
      { itemId: 'neural_core', chance: 0.03, quantityMin: 1, quantityMax: 1 },
    ],
  },
  {
    id: 'hx_crest_break', opportunity: 'partBreak:crest', label: 'Optical crest broken', credits: 80, legacy: true,
    rolls: [
      { itemId: 'optical_membrane', chance: 0.3, quantityMin: 1, quantityMax: 1 },
      { itemId: 'phase_lens', chance: 0.12, quantityMin: 1, quantityMax: 1 },
    ],
  },
  {
    id: 'hx_blade_sever', opportunity: 'partSever:blade', label: 'Blade arm severed', credits: 120, legacy: true,
    rolls: [
      { itemId: 'scythe_shard', chance: 1, quantityMin: 2, quantityMax: 3 },
      { itemId: 'pristine_scythe', chance: 0.07, quantityMin: 1, quantityMax: 1 },
    ],
  },
];

export const REWARD_TABLES_BY_ID: Record<string, RewardTable> = Object.fromEntries(
  REWARD_TABLES.map((t) => [t.id, t]),
);

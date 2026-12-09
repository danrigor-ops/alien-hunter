import type { ItemId } from './items';

export interface Recipe {
  id: string;
  outputItemId: ItemId;
  outputQty: number;
  materials: Record<ItemId, number>;
  credits: number;
  /** Where the hunter can farm the inputs. */
  source: string;
  /** Shown instead of the output name when two recipes make the same item. */
  label?: string;
  /** Older recipe kept so nothing already farmed for it is wasted. */
  legacy?: boolean;
}

export const RECIPES: Recipe[] = [
  {
    // Gathering (M10.2): a free way to restock that does not need a hunt.
    id: 'field_medgel', outputItemId: 'medgel', outputQty: 2, label: 'Field Medgel',
    materials: { glowmoss: 2, coolant_gel: 1 }, credits: 0, source: 'Gathered in Neon Core',
  },
  {
    id: 'shock_trap', outputItemId: 'shock_trap', outputQty: 1, label: 'Shock Trap',
    materials: { copper_coil: 2, scrap_alloy: 1 }, credits: 60, source: 'Gathered in Neon Core',
  },
  {
    id: 'gravity_snare', outputItemId: 'gravity_snare', outputQty: 1, label: 'Gravity Snare',
    materials: { coolant_gel: 2, scrap_alloy: 1 }, credits: 80, source: 'Gathered in Neon Core',
  },
  {
    id: 'talon_edge', outputItemId: 'talon_edge', outputQty: 1,
    materials: { hex_chitin: 4, razor_talon: 2 }, credits: 250, source: 'HX-017',
  },
  {
    id: 'chitin_plate', outputItemId: 'chitin_plate', outputQty: 1,
    materials: { hex_chitin: 8, scythe_shard: 2 }, credits: 300, source: 'HX-017',
  },
  {
    id: 'stalker_visor', outputItemId: 'stalker_visor', outputQty: 1,
    materials: { optical_membrane: 2, phase_lens: 1 }, credits: 350, source: 'HX-017 (break the crest)',
  },
  {
    // Spec 02 first T3 signature weapon: upgrades the MK-II Mono Blade (Talon Edge), no Neural Core.
    id: 'hex_phase_blade_t3', outputItemId: 'hex_phase_blade', outputQty: 1,
    materials: { talon_edge: 1, hex_chitin: 8, razor_talon: 3, scythe_shard: 2, phase_lens: 1 }, credits: 6000,
    source: 'HX-017 (break the crest for the lens, sever scythes for fragments)',
  },
  {
    id: 'hex_plate_rig', outputItemId: 'hex_plate_rig', outputQty: 1,
    materials: { reinforced_chitin: 4, phase_membrane: 1, hex_chitin: 6 }, credits: 2500,
    source: 'HX-017 (break the rear plating)',
  },
  {
    id: 'riftfang_coat', outputItemId: 'riftfang_coat', outputQty: 1,
    materials: { rift_hide: 6, rift_fang: 2, rift_sinew: 2 }, credits: 1500,
    source: 'RF-002 (break the jaw and haunches)',
  },
  {
    // Rifthound signature Twin Razors (T2). Upgrades the starter pair.
    id: 'rift_razors', outputItemId: 'rift_razors', outputQty: 1,
    materials: { salvage_razors: 1, rift_fang: 3, rift_quill: 2, rift_sinew: 2 }, credits: 1600,
    source: 'RF-002 (break the jaw for fangs, the haunches for sinew)',
  },
  {
    // Guild-engineered branches: no current species has a hammer or lance signature (Spec: engineered
    // branch for classes with few signatures). Built from common parts of all three hunts.
    id: 'guild_hammer', outputItemId: 'guild_hammer', outputQty: 1,
    materials: { salvage_hammer: 1, hex_chitin: 6, rift_hide: 4, glass_shard: 2 }, credits: 1800,
    source: 'Guild engineering (HX-017, RF-002, GW-004 common parts)',
  },
  {
    id: 'guild_lance', outputItemId: 'guild_lance', outputQty: 1,
    materials: { salvage_lance: 1, hex_chitin: 4, rift_sinew: 2, mirror_fin: 1 }, credits: 1800,
    source: 'Guild engineering (HX-017, RF-002, GW-004 parts)',
  },
  {
    id: 'guild_greatsword', outputItemId: 'guild_greatsword', outputQty: 1,
    materials: { salvage_greatsword: 1, hex_chitin: 6, scythe_shard: 2, rift_hide: 3 }, credits: 1800,
    source: 'Guild engineering (HX-017 scythe fragments, RF-002 hide)',
  },
  {
    // Glasswraith signature Rail Rifle (T2). Upgrades the starter rifle.
    id: 'wraith_rifle', outputItemId: 'wraith_rifle', outputQty: 1,
    materials: { salvage_rifle: 1, glass_shard: 4, prism_fragment: 2, mirror_fin: 1 }, credits: 1800,
    source: 'GW-004 (crack the prism, break the fins)',
  },
  {
    id: 'guild_caster', outputItemId: 'guild_caster', outputQty: 1,
    materials: { salvage_caster: 1, rift_quill: 3, rift_hide: 2, glass_shard: 2 }, credits: 1800,
    source: 'Guild engineering (RF-002 quills and hide, GW-004 glass)',
  },
  {
    id: 'prism_visor', outputItemId: 'prism_visor', outputQty: 1,
    materials: { glass_shard: 4, prism_fragment: 3, mirror_fin: 1 }, credits: 1800,
    source: 'GW-004 (crack the prism, break the fins)',
  },
  {
    // Voltshrike signature Mono Blade (T2, M12.2). Upgrades the starter blade.
    id: 'stormtalon_blade', outputItemId: 'stormtalon_blade', outputQty: 1,
    materials: { salvage_blade: 1, arc_talon: 3, coil_filament: 2, storm_plume: 4 }, credits: 1800,
    source: 'VS-006 (sever the talons, break the crest)',
  },
  {
    id: 'shrike_mantle', outputItemId: 'shrike_mantle', outputQty: 1,
    materials: { storm_plume: 6, capacitor_cell: 2, arc_talon: 1 }, credits: 1600,
    source: 'VS-006 (break the tail capacitor)',
  },
  {
    // Mirebelcher signature Bio-Caster (T2, Ch2.2). Upgrades the starter caster.
    id: 'mire_caster', outputItemId: 'mire_caster', outputQty: 1,
    materials: { salvage_caster: 1, acid_sac: 3, bile_gland: 2, mire_hide: 4 }, credits: 1700,
    source: 'MB-011 (burst the sacs, break the throat)',
  },
  {
    id: 'mire_waders', outputItemId: 'mire_waders', outputQty: 1,
    materials: { rust_shell: 3, mire_hide: 4, acid_sac: 1 }, credits: 1200,
    source: 'MB-011 (crack the rust shell)',
  },
  {
    // Sporemother Bio-Caster (T3, Ch2.3). Upgrades the Mirebelch Caster.
    id: 'brood_caster', outputItemId: 'brood_caster', outputQty: 1,
    materials: { mire_caster: 1, tendril_fiber: 3, brood_pod: 2, veil_spore: 2, mycelial_heart: 1 }, credits: 3200,
    source: 'SM-013 (sever the tendrils, break the pods and crown; the heart is rare)',
  },
  {
    id: 'sporeveil_hood', outputItemId: 'sporeveil_hood', outputQty: 1,
    materials: { veil_spore: 2, spore_cap: 5, tendril_fiber: 1 }, credits: 1400,
    source: 'SM-013 (break the crown)',
  },
  {
    // Guttermaw signature Impact Hammer (T3, Ch2.4). Upgrades the Guild Breaker MK-II.
    id: 'gutcrusher', outputItemId: 'gutcrusher', outputQty: 1,
    materials: { guild_hammer: 1, grinder_tooth: 3, sump_plate: 2, digging_claw: 2, maw_heart: 1 }, credits: 3600,
    source: 'GM-014 (break the jaw and hide, sever the claws; the heart is rare)',
  },
  {
    id: 'maw_hauberk', outputItemId: 'maw_hauberk', outputQty: 1,
    materials: { sump_plate: 3, bellow_membrane: 2, maw_hide: 6 }, credits: 2400,
    source: 'GM-014 (crack the hide, burst the bellow sac)',
  },
  {
    id: 'siegebreaker', outputItemId: 'siegebreaker', outputQty: 1,
    materials: { gutcrusher: 1, ram_plate: 3, mandible_shard: 2, greave_bolt: 2, furnace_core: 1 }, credits: 4400,
    source: 'IM-015 (break the ram, mandibles and leg armor; the core is rare)',
  },
  {
    id: 'ironclad_carapace', outputItemId: 'ironclad_carapace', outputQty: 1,
    materials: { siege_shell: 3, greave_bolt: 2, iron_hide: 6 }, credits: 3000,
    source: 'IM-015 (crack the siege shell, break the leg armor)',
  },
  {
    id: 'cinder_rifle', outputItemId: 'cinder_rifle', outputQty: 1,
    materials: { wraith_rifle: 1, vent_chimney: 3, cinder_gland: 2, slag_club: 2, ember_heart: 1 }, credits: 4000,
    source: 'AC-016 (break the vents and glands, sever the tail; the heart is rare)',
  },
  {
    id: 'ashweave_gauntlets', outputItemId: 'ashweave_gauntlets', outputQty: 1,
    materials: { cinder_gland: 2, ash_scale: 5 }, credits: 1600,
    source: 'AC-016 (break the cinder glands)',
  },
  // M8.4 armor sets. Each piece costs less than a chest or weapon upgrade.
  {
    id: 'hex_gauntlets', outputItemId: 'hex_gauntlets', outputQty: 1,
    materials: { hex_chitin: 4, razor_talon: 1 }, credits: 400, source: 'HX-017',
  },
  {
    id: 'hex_belt', outputItemId: 'hex_belt', outputQty: 1,
    materials: { hex_chitin: 3, scythe_shard: 1 }, credits: 350, source: 'HX-017',
  },
  {
    id: 'hex_greaves', outputItemId: 'hex_greaves', outputQty: 1,
    materials: { hex_chitin: 4, reinforced_chitin: 2 }, credits: 500, source: 'HX-017 (break the rear plating)',
  },
  {
    id: 'riftfang_mask', outputItemId: 'riftfang_mask', outputQty: 1,
    materials: { rift_hide: 3, rift_fang: 2 }, credits: 600, source: 'RF-002 (break the jaw)',
  },
  {
    id: 'rift_bracers', outputItemId: 'rift_bracers', outputQty: 1,
    materials: { rift_hide: 3, rift_sinew: 1 }, credits: 450, source: 'RF-002 (break the haunches)',
  },
  {
    id: 'rift_belt', outputItemId: 'rift_belt', outputQty: 1,
    materials: { rift_hide: 2, rift_quill: 3 }, credits: 400, source: 'RF-002 (break the quills)',
  },
  {
    id: 'rift_boots', outputItemId: 'rift_boots', outputQty: 1,
    materials: { rift_hide: 4, rift_sinew: 1, rift_fang: 1 }, credits: 500, source: 'RF-002',
  },
  {
    id: 'veil_mantle', outputItemId: 'veil_mantle', outputQty: 1,
    materials: { veil_silk: 3, glass_shard: 4, prism_fragment: 1 }, credits: 1400, source: 'GW-004 (sever the shroud)',
  },
  {
    id: 'glass_gauntlets', outputItemId: 'glass_gauntlets', outputQty: 1,
    materials: { glass_shard: 4, mirror_fin: 1 }, credits: 450, source: 'GW-004 (break the fins)',
  },
  {
    id: 'veil_sash', outputItemId: 'veil_sash', outputQty: 1,
    materials: { veil_silk: 2, glass_shard: 2 }, credits: 400, source: 'GW-004 (sever the shroud)',
  },
  {
    id: 'glass_greaves', outputItemId: 'glass_greaves', outputQty: 1,
    materials: { glass_shard: 5, prism_fragment: 1 }, credits: 500, source: 'GW-004',
  },
  // M8.5 augments.
  {
    id: 'phase_optic', outputItemId: 'phase_optic', outputQty: 1,
    materials: { optical_membrane: 2, phase_lens: 1 }, credits: 900, source: 'HX-017 (break the crest)',
  },
  {
    id: 'prism_optic', outputItemId: 'prism_optic', outputQty: 1,
    materials: { prism_fragment: 2, glass_shard: 3 }, credits: 800, source: 'GW-004 (crack the prism)',
  },
  {
    id: 'sinew_servos', outputItemId: 'sinew_servos', outputQty: 1,
    materials: { rift_sinew: 2, rift_hide: 3 }, credits: 700, source: 'RF-002 (break the haunches)',
  },
  {
    id: 'talon_tendons', outputItemId: 'talon_tendons', outputQty: 1,
    materials: { razor_talon: 2, hex_chitin: 4 }, credits: 700, source: 'HX-017',
  },
  {
    id: 'reflex_link', outputItemId: 'reflex_link', outputQty: 1,
    materials: { mirror_fin: 1, glass_shard: 3 }, credits: 800, source: 'GW-004 (break the fins)',
  },
  {
    id: 'focus_core', outputItemId: 'focus_core', outputQty: 1,
    materials: { phase_membrane: 1, hex_chitin: 3 }, credits: 900, source: 'HX-017 (break the rear plating)',
  },
  {
    id: 'pack_gland', outputItemId: 'pack_gland', outputQty: 1,
    materials: { rift_gland: 1, rift_hide: 2 }, credits: 800, source: 'RF-002 (rare from part breaks)',
  },
  {
    id: 'adrenal_culture', outputItemId: 'adrenal_culture', outputQty: 1,
    materials: { veil_silk: 1, rift_quill: 3 }, credits: 700, source: 'GW-004 shroud and RF-002 quills',
  },
  {
    id: 'hex_phase_blade', outputItemId: 'hex_phase_blade', outputQty: 1, legacy: true,
    label: 'Phase Blade (old formula)',
    materials: { razor_talon: 6, optical_membrane: 3, pristine_scythe: 2, neural_core: 1 }, credits: 1200,
    source: 'HX-017 (old recipe, kept for materials already farmed)',
  },
  {
    id: 'medgel_pack', outputItemId: 'medgel', outputQty: 2,
    materials: { hex_chitin: 1 }, credits: 20, source: 'HX-017',
  },
];

export const RECIPES_BY_ID: Record<string, Recipe> = Object.fromEntries(RECIPES.map((r) => [r.id, r]));

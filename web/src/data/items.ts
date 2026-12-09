import type { WeaponClassId } from './weapons';

export type ItemId = string;
export type Rarity = 'common' | 'uncommon' | 'rare' | 'very_rare';
export type GearSlot = 'weapon' | 'head' | 'body' | 'arms' | 'waist' | 'legs';
/** The five armor slots, head to toe (M8.4). */
export const ARMOR_SLOTS = ['head', 'body', 'arms', 'waist', 'legs'] as const;
export type ArmorSlot = (typeof ARMOR_SLOTS)[number];
export const GEAR_SLOTS: GearSlot[] = ['weapon', ...ARMOR_SLOTS];
export const SLOT_NAMES: Record<GearSlot, string> = { weapon: 'Weapon', head: 'Head', body: 'Chest', arms: 'Arms', waist: 'Waist', legs: 'Legs' };

/** Augment categories (Blueprint: optic, motor, neural, bio). Any augment fits any slot. */
export type AugmentCategory = 'optic' | 'motor' | 'neural' | 'bio';
/** Base augment slots; a fourth Guild unlock is proposed for later. */
export const AUGMENT_SLOTS = 3;
export const AUGMENT_CATEGORY_COLORS: Record<AugmentCategory, string> = {
  optic: '#3ff0ff', motor: '#ffb03b', neural: '#ff4fd8', bio: '#5cff9d',
};

export interface GearStats {
  attack?: number;
  defense?: number;
  maxHp?: number;
  /** Multiplier applied to damage dealt to breakable parts. */
  partDamageMult?: number;
  /** Lets the hunter see a cloaked alien's outline. */
  revealCloak?: boolean;
  /** Marks mirror decoys so the real target stands out. */
  revealDecoys?: boolean;
  /** Acid cannot corrode the wearer (Ch2.2). */
  corrosionResist?: boolean;
  /** Statuses (corrosion, spores) last half as long (Ch2.3). */
  statusGuard?: boolean;
  /** A bellow cannot stun the wearer (Ch2.4). */
  stunResist?: boolean;
  /** Hits do not knock the wearer back or break their combo (Ch3.2). */
  steadfast?: boolean;
  /** The wearer cannot be set Burning (Ch3.3). */
  burnResist?: boolean;
  // Augment effects (M8.5). Multipliers stack by multiplying.
  moveSpeedMult?: number;
  dodgeCostMult?: number;
  /** Extra invulnerable time on a dodge, in ms. */
  dodgeIframeMs?: number;
  skillCostMult?: number;
  staminaRegenMult?: number;
  healMult?: number;
}

export interface ItemDef {
  id: ItemId;
  name: string;
  kind: 'material' | 'consumable' | 'gear' | 'augment';
  rarity: Rarity;
  description: string;
  slot?: GearSlot;
  stats?: GearStats;
  /** Augments only. */
  category?: AugmentCategory;
  /** Weapons only: which class of moves it uses. */
  weaponClass?: WeaponClassId;
  /** Key used by the sprite generator to pick the visual variant. */
  look?: string;
  /** Sell price in credits for duplicates (materials only). */
  value?: number;
}

const list: ItemDef[] = [
  // Materials
  { id: 'hex_chitin', name: 'Hex Chitin', kind: 'material', rarity: 'common', value: 15,
    description: 'Hexagonal shell plating. Light, tough and faintly warm.' },
  { id: 'razor_talon', name: 'Razor Talon', kind: 'material', rarity: 'uncommon', value: 40,
    description: 'A serrated foreclaw that still hums with stored charge.' },
  { id: 'scythe_shard', name: 'Scythe Fragment', kind: 'material', rarity: 'common', value: 25,
    description: 'A splinter of a severed scythe arm. Holds an edge forever.' },
  { id: 'optical_fragment', name: 'Optical Fragment', kind: 'material', rarity: 'common', value: 20,
    description: 'A shard of crest membrane that still bends light a little.' },
  { id: 'reinforced_chitin', name: 'Reinforced Chitin', kind: 'material', rarity: 'uncommon', value: 45,
    description: 'Layered rear plating, fused with machine-grown ceramic.' },
  { id: 'phase_membrane', name: 'Phase Membrane', kind: 'material', rarity: 'rare', value: 160,
    description: 'The film under the rear plating. It flickers half out of this world.' },
  { id: 'optical_membrane', name: 'Optical Membrane', kind: 'material', rarity: 'uncommon', value: 60,
    description: 'Light-bending tissue peeled from a broken optical crest.' },
  { id: 'phase_lens', name: 'Phase Lens', kind: 'material', rarity: 'rare', value: 150,
    description: 'A crest lens that sees half a second into the Veil.' },
  { id: 'pristine_scythe', name: 'Pristine Scythe', kind: 'material', rarity: 'rare', value: 220,
    description: 'An unbroken blade arm. Severing one cleanly is a hunter\'s boast.' },
  { id: 'neural_core', name: 'Neural Core', kind: 'material', rarity: 'very_rare', value: 600,
    description: 'The Hexstalker\'s machine-grown brain. Almost never survives the hunt.' },
  // Rifthound (Broodkin)
  { id: 'rift_hide', name: 'Rift Hide', kind: 'material', rarity: 'common', value: 12,
    description: 'Short bristled hide that sheds rain like oil.' },
  { id: 'rift_fang', name: 'Rift Fang', kind: 'material', rarity: 'uncommon', value: 35,
    description: 'A hooked fang from the split jaw. Still sharp enough to cut glass.' },
  { id: 'rift_quill', name: 'Rift Quill', kind: 'material', rarity: 'common', value: 18,
    description: 'A barbed dorsal quill. Light, hollow and very stiff.' },
  { id: 'rift_sinew', name: 'Haunch Sinew', kind: 'material', rarity: 'uncommon', value: 40,
    description: 'Spring-tight tendon from the hind legs that power its leaps.' },
  { id: 'rift_gland', name: 'Pack Gland', kind: 'material', rarity: 'rare', value: 140,
    description: 'The scent gland that keeps a Rifthound pack in step.' },
  // Glasswraith (Veilborn)
  { id: 'glass_shard', name: 'Wraith Glass', kind: 'material', rarity: 'common', value: 14,
    description: 'Cold, curved glass that was part of something alive a moment ago.' },
  { id: 'prism_fragment', name: 'Prism Fragment', kind: 'material', rarity: 'uncommon', value: 45,
    description: 'A splinter of the heart prism. Splits light into colours that do not exist.' },
  { id: 'mirror_fin', name: 'Mirror Fin', kind: 'material', rarity: 'uncommon', value: 40,
    description: 'A thin reflective fin. Your face in it is a half-second late.' },
  { id: 'veil_silk', name: 'Veil Silk', kind: 'material', rarity: 'uncommon', value: 50,
    description: 'Gauzy shroud tissue that drifts even when the air is still.' },
  { id: 'wraith_prism', name: 'Intact Wraith Prism', kind: 'material', rarity: 'rare', value: 180,
    description: 'A whole heart prism. It still throws reflections of the place it came from.' },
  // Voltshrike (Synthera, M12.2). Placeholder icons.
  { id: 'storm_plume', name: 'Storm Plume', kind: 'material', rarity: 'common', value: 14,
    description: 'A stiff feather of wire and keratin. It crackles when you brush it.' },
  { id: 'coil_filament', name: 'Coil Filament', kind: 'material', rarity: 'uncommon', value: 45,
    description: 'Copper winding from the crest, grown rather than wound.' },
  { id: 'arc_talon', name: 'Arc Talon', kind: 'material', rarity: 'uncommon', value: 45,
    description: 'A hooked talon that still stings the hand holding it.' },
  { id: 'capacitor_cell', name: 'Capacitor Cell', kind: 'material', rarity: 'uncommon', value: 50,
    description: 'A storage cell from the tail capacitor. Half alive, half Grid 7.' },
  { id: 'storm_heart', name: 'Storm Heart', kind: 'material', rarity: 'rare', value: 200,
    description: 'The organ that charges the capacitor. It hums at the frequency of the city grid.' },
  // Mirebelcher (Broodkin, Ch2.2). Placeholder icons.
  { id: 'mire_hide', name: 'Mire Hide', kind: 'material', rarity: 'common', value: 14,
    description: 'Slick, pitted skin that never quite dries. Smells of the drains.' },
  { id: 'acid_sac', name: 'Acid Sac', kind: 'material', rarity: 'uncommon', value: 45,
    description: 'A sealed bladder of corrosive bile. Handle by the stalk.' },
  { id: 'bile_gland', name: 'Bile Gland', kind: 'material', rarity: 'uncommon', value: 45,
    description: 'The throat gland that pressurises its belch. Still twitches.' },
  { id: 'rust_shell', name: 'Rust Shell Plate', kind: 'material', rarity: 'uncommon', value: 50,
    description: 'Shell grown from scavenged iron. Acid runs off it without biting.' },
  { id: 'mire_pearl', name: 'Mire Pearl', kind: 'material', rarity: 'rare', value: 200,
    description: 'A green pearl that forms round swallowed metal. It neutralises acid it touches.' },
  // Sporemother (Veilborn, Ch2.3). Placeholder icons.
  { id: 'spore_cap', name: 'Spore Cap', kind: 'material', rarity: 'common', value: 16,
    description: 'A rubbery cap the size of a fist. Squeeze it and it sighs violet dust.' },
  { id: 'veil_spore', name: 'Veil Spore', kind: 'material', rarity: 'uncommon', value: 50,
    description: 'Crown spores that flicker in and out of sight. Keep them sealed.' },
  { id: 'brood_pod', name: 'Brood Pod', kind: 'material', rarity: 'uncommon', value: 45,
    description: 'An unopened pod from its flank. Something inside still drifts.' },
  { id: 'tendril_fiber', name: 'Tendril Fiber', kind: 'material', rarity: 'uncommon', value: 45,
    description: 'Tough feeding fiber. Pulls tight when it gets warm.' },
  { id: 'mycelial_heart', name: 'Mycelial Heart', kind: 'material', rarity: 'rare', value: 220,
    description: 'A knot of living mycelium that pulses slowly. Status effects slide off whoever carries it.' },
  // Guttermaw (Broodkin, Ch2.4). Placeholder icons.
  { id: 'maw_hide', name: 'Maw Hide', kind: 'material', rarity: 'common', value: 18,
    description: 'Thick, rubbery hide scarred by years of scraping through pipes.' },
  { id: 'grinder_tooth', name: 'Grinder Tooth', kind: 'material', rarity: 'uncommon', value: 55,
    description: 'A flat molar the size of a brick. It has ground through rebar.' },
  { id: 'bellow_membrane', name: 'Bellow Membrane', kind: 'material', rarity: 'uncommon', value: 55,
    description: 'Taut membrane from the bellow sac. Tap it and your ears ring.' },
  { id: 'digging_claw', name: 'Digging Claw', kind: 'material', rarity: 'uncommon', value: 55,
    description: 'A spade-shaped claw worn smooth by concrete.' },
  { id: 'sump_plate', name: 'Sump Plate', kind: 'material', rarity: 'uncommon', value: 60,
    description: 'Hide plate hardened by sewer minerals. Heavy, and nearly bulletproof.' },
  { id: 'maw_heart', name: 'Maw Heart', kind: 'material', rarity: 'rare', value: 260,
    description: 'A slow, enormous heart. It beats once every few seconds and the floor feels it.' },
  { id: 'iron_hide', name: 'Iron Hide', kind: 'material', rarity: 'common', value: 20,
    description: 'Hide grown through with rusted wire and bolts. It sparks when you cut it.' },
  { id: 'mandible_shard', name: 'Mandible Shard', kind: 'material', rarity: 'uncommon', value: 60,
    description: 'A sliver of scrap mandible. Its edge was once a car door.' },
  { id: 'ram_plate', name: 'Ram Plate', kind: 'material', rarity: 'uncommon', value: 60,
    description: 'Layered brow plate, dented by a hundred walls and still in one piece.' },
  { id: 'greave_bolt', name: 'Greave Bolt', kind: 'material', rarity: 'uncommon', value: 60,
    description: 'A bolt as thick as a thumb, grown into the leg armor like bone.' },
  { id: 'siege_shell', name: 'Siege Shell', kind: 'material', rarity: 'uncommon', value: 65,
    description: 'A riveted shell segment. Heavy enough that it hurts to carry.' },
  { id: 'furnace_core', name: 'Furnace Core', kind: 'material', rarity: 'rare', value: 280,
    description: 'The Ironmaw\'s furnace organ. It is still warm, and it smells of the smelters.' },
  { id: 'ash_scale', name: 'Ash Scale', kind: 'material', rarity: 'common', value: 20,
    description: 'A grey scale that crumbles to warm ash at the edges.' },
  { id: 'cinder_gland', name: 'Cinder Gland', kind: 'material', rarity: 'uncommon', value: 60,
    description: 'A throat gland packed with glowing grit. Keep it away from your pack.' },
  { id: 'vent_chimney', name: 'Vent Chimney', kind: 'material', rarity: 'uncommon', value: 60,
    description: 'A hollow spine vent, sooted black inside. Air whistles through it.' },
  { id: 'slag_club', name: 'Slag Club', kind: 'material', rarity: 'uncommon', value: 60,
    description: 'The fused slag knot from the end of its tail. Heavy as a brick.' },
  { id: 'ember_heart', name: 'Ember Heart', kind: 'material', rarity: 'rare', value: 270,
    description: 'A heart that never stops smouldering. It lights the inside of your hand red.' },
  // Gathered in free roam and on hunts (M10.2). Placeholder icons.
  { id: 'scrap_alloy', name: 'Scrap Alloy', kind: 'material', rarity: 'common', value: 8,
    description: 'Bent panels and bolts from the street. The Guild buys it by the kilo.' },
  { id: 'copper_coil', name: 'Copper Coil', kind: 'material', rarity: 'common', value: 12,
    description: 'Salvaged winding from a dead transformer. Still warm.' },
  { id: 'glowmoss', name: 'Glowmoss', kind: 'material', rarity: 'common', value: 10,
    description: 'Moss that grew under neon until it learned to glow. Medics brew it into gel.' },
  { id: 'coolant_gel', name: 'Coolant Gel', kind: 'material', rarity: 'uncommon', value: 20,
    description: 'Blue gel from leaking cooling lines. A stable base for field medgels.' },
  // Capture-only materials (M11.1). Kept for selected advanced recipes.
  { id: 'preserved_neural_tissue', name: 'Preserved Neural Tissue', kind: 'material', rarity: 'rare', value: 120,
    description: 'Live Hexstalker nerve tissue, sealed at capture. Only a captured Hexstalker gives it.' },
  { id: 'intact_optical_membrane', name: 'Intact Optical Membrane', kind: 'material', rarity: 'rare', value: 110,
    description: 'A whole crest membrane, lifted from a living Hexstalker. Capture only.' },
  { id: 'preserved_rift_marrow', name: 'Preserved Rift Marrow', kind: 'material', rarity: 'rare', value: 100,
    description: 'Marrow drawn from a contained Rifthound. Capture only.' },
  { id: 'living_capacitor', name: 'Living Capacitor', kind: 'material', rarity: 'rare', value: 120,
    description: 'A capacitor sac drawn from a contained Voltshrike, still holding its charge. Capture only.' },
  { id: 'living_bile_culture', name: 'Living Bile Culture', kind: 'material', rarity: 'rare', value: 120,
    description: 'A sealed jar of live bile drawn from a contained Mirebelcher. Capture only.' },
  { id: 'living_spore_colony', name: 'Living Spore Colony', kind: 'material', rarity: 'rare', value: 130,
    description: 'A sealed dish of breathing spores from a contained Sporemother. Capture only.' },
  { id: 'living_maw_gland', name: 'Living Maw Gland', kind: 'material', rarity: 'rare', value: 150,
    description: 'The vibration-sensing gland from a contained Guttermaw, still twitching at footsteps. Capture only.' },
  { id: 'living_iron_marrow', name: 'Living Iron Marrow', kind: 'material', rarity: 'rare', value: 160,
    description: 'Magnetised marrow drawn from a contained Ironmaw. Iron filings creep toward the jar. Capture only.' },
  { id: 'living_cinder_sac', name: 'Living Cinder Sac', kind: 'material', rarity: 'rare', value: 150,
    description: 'A live cinder sac drawn from a contained Ashcrawler, glowing in a sealed flask. Capture only.' },
  { id: 'living_veil_strand', name: 'Living Veil Strand', kind: 'material', rarity: 'rare', value: 110,
    description: 'A strand of veil that still shimmers, taken from a contained Glasswraith. Capture only.' },
  // Variant materials (M11.3). Placeholder icons. Crafting uses arrive with the T4 variant branches.
  { id: 'alpha_rift_mane', name: 'Alpha Rift Mane', kind: 'material', rarity: 'uncommon', value: 70,
    description: 'Thick bristles from a pack leader\'s neck. Only an Alpha Rifthound grows them.' },
  { id: 'alpha_rift_heart', name: 'Pack Leader Heart', kind: 'material', rarity: 'rare', value: 260,
    description: 'Still beating faintly. The Riftlings follow its rhythm.' },
  { id: 'bloom_crystal', name: 'Bloom Crystal', kind: 'material', rarity: 'uncommon', value: 85,
    description: 'Pink crystal seeded by a Mutated Glasswraith. Warm to the touch.' },
  { id: 'mutated_heart_prism', name: 'Mutated Heart Prism', kind: 'material', rarity: 'rare', value: 320,
    description: 'A heart prism grown through with pink crystal. It bends light into knots.' },
  { id: 'alpha_scythe_edge', name: 'Alpha Scythe Edge', kind: 'material', rarity: 'uncommon', value: 90,
    description: 'A scythe edge honed by a thousand cuts. Only an Alpha Hexstalker keeps one this sharp.' },
  { id: 'alpha_neural_core', name: 'Alpha Neural Core', kind: 'material', rarity: 'rare', value: 340,
    description: 'Dense neural tissue that coordinates two blades at once.' },
  { id: 'static_ganglion', name: 'Static Ganglion', kind: 'material', rarity: 'uncommon', value: 95,
    description: 'A nerve knot that crackles with stored charge. From a Mutated Hexstalker.' },
  { id: 'mutated_neural_core', name: 'Mutated Neural Core', kind: 'material', rarity: 'rare', value: 380,
    description: 'A neural core fused with grid copper. It hums at mains frequency.' },
  // Consumables
  { id: 'shock_trap', name: 'Shock Trap', kind: 'consumable', rarity: 'uncommon', value: 40,
    description: 'Lay it in the target\'s path; it pins Rifthounds and Hexstalkers in a shock field. Up to 2 per hunt.' },
  { id: 'gravity_snare', name: 'Gravity Snare', kind: 'consumable', rarity: 'uncommon', value: 50,
    description: 'A gravity well that holds phasing bodies: Glasswraiths and Hexstalkers. Up to 2 per hunt.' },
  { id: 'medgel', name: 'Medgel', kind: 'consumable', rarity: 'common', value: 10,
    description: 'Restores 45 HP. Up to 3 can be carried into a hunt.' },
  // Gear
  { id: 'salvage_blade', name: 'Salvage Blade', kind: 'gear', slot: 'weapon', rarity: 'common',
    stats: { attack: 22 }, look: 'salvage', weaponClass: 'mono_blade',
    description: 'Starter blade cut from rail scrap. Reliable, unremarkable.' },
  { id: 'talon_edge', name: 'Talon Edge', kind: 'gear', slot: 'weapon', rarity: 'uncommon',
    stats: { attack: 30 }, look: 'talon', weaponClass: 'mono_blade',
    description: 'Mono Blade MK-II. Razor talons bound to a chitin spine. Bites deeper.' },
  { id: 'hex_phase_blade', name: 'Hexstalker Phase Blade', kind: 'gear', slot: 'weapon', rarity: 'very_rare',
    stats: { attack: 42, partDamageMult: 1.5 }, look: 'phase', weaponClass: 'mono_blade',
    description: 'Phases through shell to cut what lies beneath. Part damage x1.5.' },
  { id: 'salvage_razors', name: 'Salvage Razors', kind: 'gear', slot: 'weapon', rarity: 'common',
    stats: { attack: 22 }, look: 'razors', weaponClass: 'twin_razors',
    description: 'Twin Razors. A matched pair of sharpened rail clips. Guild issue.' },
  { id: 'salvage_hammer', name: 'Salvage Breaker', kind: 'gear', slot: 'weapon', rarity: 'common',
    stats: { attack: 24 }, look: 'hammer', weaponClass: 'impact_hammer',
    description: 'Impact Hammer. A rail coupling welded to a pipe. Slow, and it hurts.' },
  { id: 'guild_hammer', name: 'Guild Breaker MK-II', kind: 'gear', slot: 'weapon', rarity: 'uncommon',
    stats: { attack: 32 }, look: 'guild_hammer', weaponClass: 'impact_hammer',
    description: 'Impact Hammer MK-II. Guild-engineered, chitin-faced head with a kinetic core.' },
  { id: 'salvage_lance', name: 'Salvage Lance', kind: 'gear', slot: 'weapon', rarity: 'common',
    stats: { attack: 22 }, look: 'lance', weaponClass: 'mag_lance',
    description: 'Mag Lance. A charged rail spike on a long haft. Keeps teeth at a distance.' },
  { id: 'guild_lance', name: 'Guild Coil Lance MK-II', kind: 'gear', slot: 'weapon', rarity: 'uncommon',
    stats: { attack: 30 }, look: 'guild_lance', weaponClass: 'mag_lance',
    description: 'Mag Lance MK-II. Guild-engineered coil haft with a mirror-glass tip.' },
  { id: 'salvage_greatsword', name: 'Salvage Greatblade', kind: 'gear', slot: 'weapon', rarity: 'common',
    stats: { attack: 24 }, look: 'greatsword', weaponClass: 'great_sword',
    description: 'Great Sword. A slab of rail track ground to an edge. Needs both hands and a wide berth.' },
  { id: 'guild_greatsword', name: 'Guild Cleaver MK-II', kind: 'gear', slot: 'weapon', rarity: 'uncommon',
    stats: { attack: 32 }, look: 'guild_greatsword', weaponClass: 'great_sword',
    description: 'Great Sword MK-II. Guild-engineered, chitin-backed blade with a scythe-steel edge.' },
  { id: 'salvage_rifle', name: 'Salvage Rail Rifle', kind: 'gear', slot: 'weapon', rarity: 'common',
    stats: { attack: 22 }, look: 'rifle', weaponClass: 'rail_rifle',
    description: 'Rail Rifle. A coil gun stripped from a transit turret. Six rounds, then reload.' },
  { id: 'wraith_rifle', name: 'Wraithglass Rail Rifle', kind: 'gear', slot: 'weapon', rarity: 'uncommon',
    stats: { attack: 30 }, look: 'wraith_rifle', weaponClass: 'rail_rifle',
    description: 'Rail Rifle MK-II. Glasswraith prism optics focus every round.' },
  { id: 'cinder_rifle', name: 'Cinder Rail Rifle', kind: 'gear', slot: 'weapon', rarity: 'rare',
    stats: { attack: 38 }, look: 'cinder_rifle', weaponClass: 'rail_rifle',
    description: 'Rail Rifle MK-III. Vent chimneys cool the rails and an ember heart heats every round.' },
  { id: 'salvage_caster', name: 'Salvage Bio-Caster', kind: 'gear', slot: 'weapon', rarity: 'common',
    stats: { attack: 22 }, look: 'caster', weaponClass: 'bio_caster',
    description: 'Bio-Caster. A pressurised culture flask on a grip. Three charges that grow back.' },
  { id: 'guild_caster', name: 'Guild Bio-Caster MK-II', kind: 'gear', slot: 'weapon', rarity: 'uncommon',
    stats: { attack: 30 }, look: 'guild_caster', weaponClass: 'bio_caster',
    description: 'Bio-Caster MK-II. Guild-engineered, quill-needle nozzle and a hardier culture.' },
  { id: 'mire_caster', name: 'Mirebelch Caster', kind: 'gear', slot: 'weapon', rarity: 'uncommon',
    stats: { attack: 32 }, look: 'mire_caster', weaponClass: 'bio_caster',
    description: 'Bio-Caster MK-II. An acid sac flask on a shell-plate grip. The Mirebelcher signature.' },
  { id: 'brood_caster', name: 'Broodbloom Caster', kind: 'gear', slot: 'weapon', rarity: 'rare',
    stats: { attack: 38 }, look: 'brood_caster', weaponClass: 'bio_caster',
    description: 'Bio-Caster MK-III. A living spore culture fed through a tendril coil. Upgrades the Mirebelch Caster.' },
  { id: 'siegebreaker', name: 'Siegebreaker', kind: 'gear', slot: 'weapon', rarity: 'rare',
    stats: { attack: 46 }, look: 'siegebreaker', weaponClass: 'impact_hammer',
    description: 'A ram plate forged onto a Gutcrusher haft, with a furnace core in the head. It rings like a bell on every hit.' },
  { id: 'gutcrusher', name: 'Gutcrusher', kind: 'gear', slot: 'weapon', rarity: 'rare',
    stats: { attack: 40 }, look: 'gutcrusher', weaponClass: 'impact_hammer',
    description: 'Impact Hammer MK-III. Grinder teeth set in a sump-plate head. The Guttermaw signature.' },
  { id: 'rift_razors', name: 'Riftfang Razors', kind: 'gear', slot: 'weapon', rarity: 'uncommon',
    stats: { attack: 30 }, look: 'rift_razors', weaponClass: 'twin_razors',
    description: 'Twin Razors MK-II. Rifthound fangs set in sinew-wrapped grips.' },
  { id: 'stormtalon_blade', name: 'Stormtalon Blade', kind: 'gear', slot: 'weapon', rarity: 'uncommon',
    stats: { attack: 32 }, look: 'storm', weaponClass: 'mono_blade',
    description: 'Mono Blade MK-II. Arc talons along a coil-wound spine. The Voltshrike signature.' },
  { id: 'cyan_visor', name: 'Cyan Visor Helm', kind: 'gear', slot: 'head', rarity: 'common',
    stats: { defense: 5 }, look: 'cyan',
    description: 'Guild-issue helmet with a cyan HUD visor.' },
  { id: 'stalker_visor', name: 'Stalker Visor', kind: 'gear', slot: 'head', rarity: 'rare',
    stats: { defense: 15, revealCloak: true }, look: 'stalker',
    description: 'Membrane-lined visor. Reveals cloaked aliens as a magenta outline.' },
  { id: 'prism_visor', name: 'Prism Visor', kind: 'gear', slot: 'head', rarity: 'uncommon',
    stats: { defense: 10, revealDecoys: true }, look: 'prism',
    description: 'Wraith-glass lenses. Mirror decoys show up cracked and grey.' },
  { id: 'street_jacket', name: 'Street Jacket', kind: 'gear', slot: 'body', rarity: 'common',
    stats: { defense: 0 }, look: 'jacket',
    description: 'Armored weave jacket. Better than nothing, barely.' },
  { id: 'chitin_plate', name: 'Chitin Plate Rig', kind: 'gear', slot: 'body', rarity: 'uncommon',
    stats: { defense: 25, maxHp: 25 }, look: 'chitin',
    description: 'Hex chitin plates riveted over a hunter rig. +25 max HP.' },
  { id: 'riftfang_coat', name: 'Riftfang Coat', kind: 'gear', slot: 'body', rarity: 'uncommon',
    stats: { defense: 20, maxHp: 15 }, look: 'riftfang',
    description: 'Rift hide over sinew-laced padding, fangs riveted at the collar. +15 max HP.' },
  { id: 'shrike_mantle', name: 'Shrike Mantle', kind: 'gear', slot: 'body', rarity: 'uncommon',
    stats: { defense: 22, maxHp: 10 }, look: 'shrike',
    description: 'Storm plumes over capacitor-cell plates. +10 max HP.' },
  { id: 'sporeveil_hood', name: 'Sporeveil Hood', kind: 'gear', slot: 'head', rarity: 'uncommon',
    stats: { defense: 14, statusGuard: true }, look: 'spore',
    description: 'A veil membrane hood with a spore-cap filter. Every status on you wears off twice as fast.' },
  { id: 'mire_waders', name: 'Mire Waders', kind: 'gear', slot: 'legs', rarity: 'uncommon',
    stats: { defense: 12, corrosionResist: true }, look: 'mire',
    description: 'Rust-shell greaves over sealed hide. Acid cannot corrode you while you wear them.' },
  { id: 'maw_hauberk', name: 'Maw Hauberk', kind: 'gear', slot: 'body', rarity: 'rare',
    stats: { defense: 30, maxHp: 20, stunResist: true }, look: 'maw',
    description: 'Sump plates over bellow-membrane padding that soaks up sound. A bellow cannot stagger you. +20 max HP.' },
  { id: 'ashweave_gauntlets', name: 'Ashweave Gauntlets', kind: 'gear', slot: 'arms', rarity: 'uncommon',
    stats: { defense: 16, burnResist: true }, look: 'ash',
    description: 'Ash-scale gloves lined with cinder-gland fibre. Fire cannot catch on you while you wear them.' },
  { id: 'ironclad_carapace', name: 'Ironclad Carapace', kind: 'gear', slot: 'body', rarity: 'rare',
    stats: { defense: 42, maxHp: 25, steadfast: true }, look: 'iron',
    description: 'Siege shell segments bolted over a padded frame. Heavy armor: hits no longer knock you back or break your combo. +25 max HP.' },
  { id: 'hex_plate_rig', name: 'Hexplate Rig', kind: 'gear', slot: 'body', rarity: 'rare',
    stats: { defense: 40, maxHp: 35 }, look: 'chitin',
    description: 'Reinforced rear plating layered over phase membrane. +35 max HP.' },
  // M8.4 Guild-issue starters for the three new slots. No defense; they set the default look.
  { id: 'guild_gloves', name: 'Guild Gloves', kind: 'gear', slot: 'arms', rarity: 'common',
    stats: { defense: 0 }, look: 'guild',
    description: 'Padded work gloves. They keep the grip dry.' },
  { id: 'guild_belt', name: 'Guild Belt', kind: 'gear', slot: 'waist', rarity: 'common',
    stats: { defense: 0 }, look: 'guild',
    description: 'Webbing belt with a cyan clasp and two empty pouches.' },
  { id: 'guild_boots', name: 'Guild Boots', kind: 'gear', slot: 'legs', rarity: 'common',
    stats: { defense: 0 }, look: 'guild',
    description: 'Street trousers and steel-capped boots.' },
  // Hexstalker set (head and chest already exist: Stalker Visor, Chitin Plate Rig).
  { id: 'hex_gauntlets', name: 'Hex Gauntlets', kind: 'gear', slot: 'arms', rarity: 'uncommon',
    stats: { defense: 6 }, look: 'hex',
    description: 'Chitin bracers with talon-edge knuckles.' },
  { id: 'hex_belt', name: 'Hex Tasset Belt', kind: 'gear', slot: 'waist', rarity: 'uncommon',
    stats: { defense: 5 }, look: 'hex',
    description: 'Overlapping hex plates hung from a lime-clasped belt.' },
  { id: 'hex_greaves', name: 'Hex Greaves', kind: 'gear', slot: 'legs', rarity: 'uncommon',
    stats: { defense: 8, maxHp: 10 }, look: 'hex',
    description: 'Reinforced chitin over the shins and knees. +10 max HP.' },
  // Rifthound set (chest already exists: Riftfang Coat).
  { id: 'riftfang_mask', name: 'Riftfang Mask', kind: 'gear', slot: 'head', rarity: 'uncommon',
    stats: { defense: 10 }, look: 'rift',
    description: 'Hide helm with fang ears and an amber visor.' },
  { id: 'rift_bracers', name: 'Rift Bracers', kind: 'gear', slot: 'arms', rarity: 'uncommon',
    stats: { defense: 6 }, look: 'rift',
    description: 'Sinew-laced hide wraps with bone guards.' },
  { id: 'rift_belt', name: 'Pack Belt', kind: 'gear', slot: 'waist', rarity: 'uncommon',
    stats: { defense: 5, maxHp: 10 }, look: 'rift',
    description: 'Hide belt with quill tassets. +10 max HP.' },
  { id: 'rift_boots', name: 'Rift Runners', kind: 'gear', slot: 'legs', rarity: 'uncommon',
    stats: { defense: 8 }, look: 'rift',
    description: 'Hide leggings with bone knee caps.' },
  // Glasswraith set (head already exists: Prism Visor).
  { id: 'veil_mantle', name: 'Veil Mantle', kind: 'gear', slot: 'body', rarity: 'uncommon',
    stats: { defense: 20, maxHp: 10 }, look: 'glass',
    description: 'Veil silk over wraith-glass scales. +10 max HP.' },
  { id: 'glass_gauntlets', name: 'Glass Gauntlets', kind: 'gear', slot: 'arms', rarity: 'uncommon',
    stats: { defense: 6 }, look: 'glass',
    description: 'Clear glass bracers that ring when struck.' },
  { id: 'veil_sash', name: 'Veil Sash', kind: 'gear', slot: 'waist', rarity: 'uncommon',
    stats: { defense: 5 }, look: 'glass',
    description: 'A silk sash with mirror-fin tassets.' },
  { id: 'glass_greaves', name: 'Glass Greaves', kind: 'gear', slot: 'legs', rarity: 'uncommon',
    stats: { defense: 8 }, look: 'glass',
    description: 'Wraith-glass shin plates over dark leggings.' },
  // M8.5 augments: two per category, crafted from the three species built so far. Values are proposals.
  { id: 'phase_optic', name: 'Phase Optic', kind: 'augment', category: 'optic', rarity: 'rare',
    stats: { revealCloak: true },
    description: 'A crest lens grafted behind the eye. See cloaked aliens without the Stalker Visor.' },
  { id: 'prism_optic', name: 'Prism Optic', kind: 'augment', category: 'optic', rarity: 'uncommon',
    stats: { revealDecoys: true },
    description: 'Wraith-glass filter. Mirror decoys look cracked, whatever helmet you wear.' },
  { id: 'sinew_servos', name: 'Sinew Servos', kind: 'augment', category: 'motor', rarity: 'uncommon',
    stats: { moveSpeedMult: 1.08 },
    description: 'Rifthound sinew wound into the leg servos. Move 8% faster.' },
  { id: 'talon_tendons', name: 'Talon Tendons', kind: 'augment', category: 'motor', rarity: 'uncommon',
    stats: { dodgeCostMult: 0.8 },
    description: 'Spring-loaded tendons. Dodges cost 20% less stamina.' },
  { id: 'reflex_link', name: 'Reflex Link', kind: 'augment', category: 'neural', rarity: 'uncommon',
    stats: { dodgeIframeMs: 60 },
    description: 'Mirror-fin relay on the spine. Dodges stay untouchable 0.06 s longer.' },
  { id: 'focus_core', name: 'Focus Core', kind: 'augment', category: 'neural', rarity: 'rare',
    stats: { skillCostMult: 0.8 },
    description: 'Phase membrane over the motor cortex. Weapon skills cost 20% less stamina.' },
  { id: 'pack_gland', name: 'Pack Gland Graft', kind: 'augment', category: 'bio', rarity: 'rare',
    stats: { healMult: 1.3 },
    description: 'A Rifthound pack gland boosts healing. Medgels heal 30% more.' },
  { id: 'adrenal_culture', name: 'Adrenal Culture', kind: 'augment', category: 'bio', rarity: 'uncommon',
    stats: { staminaRegenMult: 1.2 },
    description: 'Veil silk culture in the bloodstream. Stamina refills 20% faster.' },
];

export const ITEMS: Record<ItemId, ItemDef> = Object.fromEntries(list.map((i) => [i.id, i]));

export function itemName(id: ItemId): string {
  return ITEMS[id]?.name ?? id;
}

export const RARITY_COLORS: Record<Rarity, string> = {
  common: '#c9d1e8',
  uncommon: '#5cff9d',
  rare: '#3ff0ff',
  very_rare: '#ff4fd8',
};

import type { Site } from './regions';
import type { ModifierId } from './modifiers';

export interface ContractDefinition {
  id: string;
  title: string;
  zoneId: string;
  zoneName: string;
  threatTier: number;
  /** Hunter Rank this contract is pitched at. A recommendation, never a gate (Spec 03). */
  recommendedHr: number;
  /** HRXP paid for clearing it. */
  hrXp: number;
  targetAlienId: string;
  /** Every Guild contract is. A one-time story mission (M12.2) is not. */
  repeatable: boolean;
  /** One-time story mission (M12.2): gone from the board once cleared. The species keeps a repeatable Guild contract. */
  story?: boolean;
  /** Cutscene played the first time the target is sighted in this contract (story missions). Skippable. */
  cinematic?: string;
  /** Flags required before the contract appears as available. */
  unlockConditions: string[];
  /**
   * Hard gate for optional variant hunts (M11.3): Hunter Rank and research level on the base species.
   * Interim stand-in for the spec's chapter and licence gates until M12 adds them.
   */
  gate?: { hr: number; rl: number };
  objective: string;
  bonuses: { id: string; label: string }[];
  rewardTableIds: string[];
  briefing: string;
  /** Contract exists in data but its content is not built yet. */
  comingSoon?: boolean;
  /** False when the client wants the target dead: capture is not paid (M11.1). Default true. */
  allowCapture?: boolean;
  /** Double threat (M11.4b): a second target in the same hunt, with its own lair. Its part ids must differ from the first's. */
  second?: { alienId: string; lairSite: Site };
  /** Mission modifiers the hunter may opt into (M11.4). None on the tutorial. */
  modifiers?: ModifierId[];
  /** Allowed incapacitations before the hunt fails. */
  maxDowns: number;
  /** Flags set the first time this contract is cleared. */
  onClearFlags?: string[];
  /** What each track sign reads when inspected, in map order (track1, track2). */
  tracks: string[];
  /** Where each track sits, in the same order as `tracks` (M10 area networks). */
  trackSites: Site[];
  /** Where the target waits, hidden, when the hunt starts. */
  lairSite: Site;
  /** The tutorial hunt: the target stays hidden until the tracks are read. */
  tutorialTracks?: boolean;
  /** Shown in the hunt's opening banner. */
  intro: string;
}

export const CONTRACTS: ContractDefinition[] = [
  {
    id: 'HX-017',
    title: 'Ghost in the Rails',
    zoneId: 'ghost_rail',
    zoneName: 'Ghost Rail',
    threatTier: 2,
    recommendedHr: 1,
    hrXp: 80,
    targetAlienId: 'hexstalker',
    repeatable: true,
    unlockConditions: [],
    onClearFlags: ['tutorial.hexstalker.completed'],
    objective: 'Eliminate the Hexstalker',
    bonuses: [
      { id: 'partBreak:crest', label: 'Break the optical crest' },
      { id: 'partSever:scythe_l', label: 'Sever the left scythe' },
      { id: 'partSever:scythe_r', label: 'Sever the right scythe' },
      { id: 'partBreak:plating', label: 'Break the rear plating' },
      { id: 'optional:noDowns', label: 'No incapacitations' },
    ],
    rewardTableIds: ['hx2_completion', 'hx2_elimination', 'hx2_capture', 'hx2_crest_break', 'hx2_scythe_l_sever', 'hx2_scythe_r_sever', 'hx2_plating_break', 'hx_no_downs'],
    briefing:
      'Night crews on the abandoned Ghost Rail line keep vanishing between stations. ' +
      'Something tall and bladed is wearing the tunnel lights like a coat. ' +
      'Read its tracks, force it out of hiding, and bring back what you can carve off it.',
    maxDowns: 2,
    tutorialTracks: true,
    trackSites: [{ area: 'training_sector', point: 'track1' }, { area: 'training_sector', point: 'track2' }],
    lairSite: { area: 'training_sector', point: 'lair' },
    tracks: [
      'Acidic residue and claw gouges. Something heavy dragged itself east along the rails.',
      'Fresh scythe marks on the platform edge. The air shimmers. It is close.',
    ],
    intro: 'Find its tracks. Break its parts, bring it down.',
  },
  {
    id: 'RF-002',
    title: 'Teeth in the Rainmarket',
    zoneId: 'neon_core',
    zoneName: 'Neon Core',
    threatTier: 1,
    recommendedHr: 2,
    hrXp: 100,
    targetAlienId: 'rifthound',
    repeatable: true,
    unlockConditions: ['tutorial.hexstalker.completed'],
    objective: 'Eliminate the Rifthound',
    bonuses: [
      { id: 'partBreak:jaw', label: 'Break the split jaw' },
      { id: 'partBreak:quills', label: 'Break the dorsal quills' },
      { id: 'partBreak:haunches', label: 'Break the hind haunches' },
      { id: 'optional:noDowns', label: 'No incapacitations' },
    ],
    rewardTableIds: ['rf_completion', 'rf_elimination', 'rf_capture', 'rf_jaw_break', 'rf_quills_break', 'rf_haunch_break', 'rf_no_downs'],
    briefing:
      'Stall owners in the Rainmarket hear claws on the awnings every night, and couriers have stopped coming back. ' +
      'A Rifthound has split off from its pack and claimed the streets east of the market. It leaps from above and spits quills. ' +
      'Break its haunches and it stays on the ground.',
    modifiers: ['storm', 'frenzy', 'lean', 'rush'],
    maxDowns: 2,
    tracks: [
      'Shredded awning and long claw drags. It jumped from up there.',
      'Quills stuck in a holo-kiosk, still wet. It is heading east, toward the power junction.',
    ],
    trackSites: [{ area: 'rainmarket_alley', point: 'clue' }, { area: 'holo_plaza', point: 'clue' }],
    lairSite: { area: 'power_junction', point: 'den' },
    intro: 'It hunts from the rooftops. Watch for its landing circle.',
  },
  {
    id: 'GW-004',
    title: 'Glass in the Rain',
    zoneId: 'neon_core',
    zoneName: 'Neon Core',
    threatTier: 2,
    recommendedHr: 3,
    hrXp: 120,
    targetAlienId: 'glasswraith',
    repeatable: true,
    unlockConditions: ['tutorial.hexstalker.completed'],
    objective: 'Eliminate the Glasswraith',
    bonuses: [
      { id: 'partBreak:prism', label: 'Crack the heart prism' },
      { id: 'partBreak:fins', label: 'Break the mirror fins' },
      { id: 'partSever:shroud', label: 'Tear off the veil shroud' },
      { id: 'optional:noDowns', label: 'No incapacitations' },
    ],
    rewardTableIds: ['gw_completion', 'gw_elimination', 'gw_capture', 'gw_prism_break', 'gw_fins_break', 'gw_shroud_sever', 'gw_no_downs'],
    briefing:
      'Shoppers in the Rainmarket keep seeing a tall figure reflected in shop windows that is not there when they turn. ' +
      'It is a Glasswraith. It burns with focused light from a distance and hides among copies of itself. ' +
      'The copies cast no shadow. It was last seen climbing to the rooftops.',
    modifiers: ['storm', 'frenzy', 'lean', 'rush'],
    maxDowns: 2,
    tracks: [
      'A planter\'s glass cover cracked from the inside, in a perfect star.',
      'The bridge glass reflects something that is not standing on it. It went on toward the Observatory.',
    ],
    trackSites: [{ area: 'rooftop_gardens', point: 'clue' }, { area: 'skybridge', point: 'clue' }],
    lairSite: { area: 'corporate_observatory', point: 'den' },
    intro: 'It keeps its distance. Close in, and look for the one with a shadow.',
  },
  // ---------- Voltshrike (M12.2) ----------
  {
    // Chapter 1 finale: the first, one-time Voltshrike fight.
    id: 'ST-101',
    title: 'City of Teeth',
    zoneId: 'neon_core',
    zoneName: 'Neon Core',
    threatTier: 3,
    recommendedHr: 3,
    hrXp: 200,
    targetAlienId: 'voltshrike',
    repeatable: false,
    story: true,
    cinematic: 'ch1_voltshrike_reveal',
    unlockConditions: ['story.ch1.finale_open'],
    objective: 'Bring down the Voltshrike at Grid 7',
    bonuses: [
      { id: 'partBreak:crest', label: 'Break the coil crest' },
      { id: 'partBreak:wings', label: 'Break the storm wings' },
      { id: 'partSever:talons', label: 'Sever the shock talons' },
      { id: 'partBreak:capacitor', label: 'Break the tail capacitor' },
      { id: 'optional:noDowns', label: 'No incapacitations' },
    ],
    rewardTableIds: ['st1_completion', 'vs_elimination', 'vs_capture', 'vs_crest_break', 'vs_wings_break', 'vs_talons_sever', 'vs_capacitor_break', 'vs_no_downs'],
    briefing:
      'Every lure broadcast in the relay logs ends at the Grid 7 power junction, and the blackouts there have a shape now: wings. ' +
      'Something big has nested on the transformers and the lure is feeding it. Voss wants it brought down before Helix can claim it. ' +
      'Break the crest to silence its lightning. Story mission: plays once; the Guild posts a repeatable contract afterwards.',
    maxDowns: 3,
    tracks: [
      'Scorched rooftops in a straight line, like something ran a current across them.',
      'Every holo-sign on the plaza is dead, and the dust on them is magnetised. It went east, to Grid 7.',
    ],
    trackSites: [{ area: 'rainmarket_alley', point: 'clue' }, { area: 'holo_plaza', point: 'clue' }],
    lairSite: { area: 'power_junction', point: 'den' },
    intro: 'Grid 7 is screaming. Find what is feeding on it.',
  },
  {
    id: 'VS-006',
    title: 'Storm over Grid 7',
    zoneId: 'neon_core',
    zoneName: 'Neon Core',
    threatTier: 3,
    recommendedHr: 4,
    hrXp: 150,
    targetAlienId: 'voltshrike',
    repeatable: true,
    unlockConditions: ['story.chapter_1.completed'],
    objective: 'Eliminate the Voltshrike',
    bonuses: [
      { id: 'partBreak:crest', label: 'Break the coil crest' },
      { id: 'partBreak:wings', label: 'Break the storm wings' },
      { id: 'partSever:talons', label: 'Sever the shock talons' },
      { id: 'partBreak:capacitor', label: 'Break the tail capacitor' },
      { id: 'optional:noDowns', label: 'No incapacitations' },
    ],
    rewardTableIds: ['vs_completion', 'vs_elimination', 'vs_capture', 'vs_crest_break', 'vs_wings_break', 'vs_talons_sever', 'vs_capacitor_break', 'vs_no_downs'],
    briefing:
      'Grid 7 keeps drawing them in. Another Voltshrike has nested on the transformer banks, and the night crews refuse to go near. ' +
      'It fights from the middle distance with lightning, dives in straight lines and discharges its tail capacitor up close.',
    modifiers: ['storm', 'frenzy', 'lean', 'rush'],
    maxDowns: 2,
    tracks: [
      'Burn marks in a straight line across the rooftops.',
      'Dead holo-signs, magnetised dust. It is nesting at Grid 7.',
    ],
    trackSites: [{ area: 'rainmarket_alley', point: 'clue' }, { area: 'holo_plaza', point: 'clue' }],
    lairSite: { area: 'power_junction', point: 'den' },
    intro: 'Watch the lines: they turn white just before it strikes.',
  },
  // ---------- Rust Warrens (Ch2.2) ----------
  {
    id: 'MB-011',
    title: 'Something in the Drains',
    zoneId: 'rust_warrens',
    zoneName: 'Rust Warrens',
    threatTier: 2,
    recommendedHr: 4,
    hrXp: 140,
    targetAlienId: 'mirebelcher',
    repeatable: true,
    unlockConditions: ['story.chapter_1.completed'],
    objective: 'Eliminate the Mirebelcher',
    bonuses: [
      { id: 'partBreak:sacs', label: 'Burst the acid sacs' },
      { id: 'partBreak:throat', label: 'Break the belch throat' },
      { id: 'partBreak:shell', label: 'Crack the rust shell' },
      { id: 'optional:noDowns', label: 'No incapacitations' },
    ],
    rewardTableIds: ['mb_completion', 'mb_elimination', 'mb_capture', 'mb_sacs_break', 'mb_throat_break', 'mb_shell_break', 'mb_no_downs'],
    briefing:
      'Lower Market traders say the drains are eating their stock: crates dissolved overnight, rails gone soft as wax. ' +
      'Something big is squatting in the Drainage Canal. It sprays acid and lobs bile from the middle distance. ' +
      'Acid corrodes armor, so you take more damage until it wears off.',
    modifiers: ['storm', 'frenzy', 'lean', 'rush'],
    maxDowns: 2,
    tracks: [
      'Melted crates and a trail of green slime toward the drains.',
      'Pitted railings, eaten through. It came up out of the canal here.',
    ],
    trackSites: [{ area: 'lower_market', point: 'clue' }, { area: 'residential_blocks', point: 'clue' }],
    lairSite: { area: 'drainage_canal', point: 'den' },
    intro: 'Green puddles corrode you. Do not stand in them.',
  },
  {
    id: 'SM-013',
    title: 'The Nursery Breathes',
    zoneId: 'rust_warrens',
    zoneName: 'Rust Warrens',
    threatTier: 3,
    recommendedHr: 5,
    hrXp: 180,
    targetAlienId: 'sporemother',
    repeatable: true,
    unlockConditions: ['story.chapter_1.completed'],
    objective: 'Eliminate the Sporemother',
    bonuses: [
      { id: 'partBreak:crown', label: 'Break the spore crown' },
      { id: 'partBreak:pods', label: 'Break the brood pods' },
      { id: 'partSever:tendrils', label: 'Sever the feeding tendrils' },
      { id: 'partBreak:veil', label: 'Tear the veil membrane' },
      { id: 'optional:noDowns', label: 'No incapacitations' },
    ],
    rewardTableIds: ['sm_completion', 'sm_elimination', 'sm_capture', 'sm_crown_break', 'sm_pods_break', 'sm_tendrils_sever', 'sm_veil_break', 'sm_no_downs'],
    briefing:
      'The old hydroponics floor is breathing. Residents of Block 14 cough violet and sleep through their alarms. ' +
      'Something large has rooted in the Spore Nursery. It is slow, but its spores leave you Spored: stamina comes back slowly. ' +
      'It steps through the veil when pressed.',
    modifiers: ['storm', 'frenzy', 'lean', 'rush'],
    maxDowns: 2,
    tracks: [
      'Violet dust on the canal railings, thick as frost.',
      'Fungus pushing through the clinic floor tiles, all leaning one way.',
    ],
    trackSites: [{ area: 'drainage_canal', point: 'clue' }, { area: 'abandoned_clinic', point: 'clue' }],
    lairSite: { area: 'spore_nursery', point: 'den' },
    intro: 'Violet clouds sap your stamina. Keep your rolls for the big swings.',
  },
  {
    id: 'GM-014',
    title: 'The Floor Is Listening',
    zoneId: 'rust_warrens',
    zoneName: 'Rust Warrens',
    threatTier: 3,
    recommendedHr: 6,
    hrXp: 220,
    targetAlienId: 'guttermaw',
    repeatable: true,
    // The Guild posts it once Chapter 2's story mission has broken the nest.
    unlockConditions: ['story.chapter_2.completed'],
    objective: 'Eliminate the Guttermaw',
    bonuses: [
      { id: 'partBreak:jaw', label: 'Break the grinder jaw' },
      { id: 'partBreak:sac', label: 'Burst the bellow sac' },
      { id: 'partSever:claws', label: 'Sever the digging claws' },
      { id: 'partBreak:hide', label: 'Crack the sump hide' },
      { id: 'optional:noDowns', label: 'No incapacitations' },
    ],
    rewardTableIds: ['gm_completion', 'gm_elimination', 'gm_capture', 'gm_jaw_break', 'gm_sac_break', 'gm_claws_sever', 'gm_hide_break', 'gm_no_downs'],
    briefing:
      'Whole floors of Block 14 are sinking. The thing under the Warrens is big enough to swallow a lift car, and it hunts by feel: ' +
      'underground it follows your footsteps, so stand still when the floor starts to shake. Its bellow stuns anyone without sonic dampers.',
    modifiers: ['storm', 'frenzy', 'lean', 'rush'],
    maxDowns: 2,
    tracks: [
      'A trench torn through the clinic floor, tiles pushed up in a ridge.',
      'Bent sewer grates, all bent upward from below.',
    ],
    trackSites: [{ area: 'abandoned_clinic', point: 'clue' }, { area: 'spore_nursery', point: 'clue' }],
    lairSite: { area: 'guttermaw_nest', point: 'den' },
    intro: 'When the floor shakes, stop moving.',
  },
  {
    // Chapter 2 finale: the first, one-time Guttermaw fight.
    id: 'ST-201',
    title: 'Beneath the Skin',
    zoneId: 'rust_warrens',
    zoneName: 'Rust Warrens',
    threatTier: 3,
    recommendedHr: 5,
    hrXp: 260,
    targetAlienId: 'guttermaw',
    repeatable: false,
    story: true,
    cinematic: 'ch2_guttermaw_reveal',
    unlockConditions: ['story.ch2.finale_open'],
    objective: 'Break through the Guttermaw Nest',
    bonuses: [
      { id: 'partBreak:jaw', label: 'Break the grinder jaw' },
      { id: 'partBreak:sac', label: 'Burst the bellow sac' },
      { id: 'partSever:claws', label: 'Sever the digging claws' },
      { id: 'partBreak:hide', label: 'Crack the sump hide' },
      { id: 'optional:noDowns', label: 'No incapacitations' },
    ],
    rewardTableIds: ['st2_completion', 'gm_elimination', 'gm_capture', 'gm_jaw_break', 'gm_sac_break', 'gm_claws_sever', 'gm_hide_break', 'gm_no_downs'],
    briefing:
      'Every Helix tag in the Warrens points at one place: the Guttermaw Nest, sitting on the door to Site Kappa. ' +
      'Aegis has the Warrens under quarantine and Voss wants the nest broken before Strake decides to burn it with you inside. ' +
      'It hunts by vibration: when the floor shakes, stop moving. Story mission: plays once; the Guild posts a repeatable contract afterwards.',
    maxDowns: 3,
    tracks: [
      'Helix tags torn out of the clinic walls, still blinking, all facing the same way: down.',
      'The nursery floor has sunk a full metre in a straight line toward the nest.',
    ],
    trackSites: [{ area: 'abandoned_clinic', point: 'clue' }, { area: 'spore_nursery', point: 'clue' }],
    lairSite: { area: 'guttermaw_nest', point: 'den' },
    intro: 'Site Kappa is behind the nest. The floor is listening.',
  },
  {
    id: 'IM-015',
    title: 'Iron in the Yard',
    zoneId: 'the_spill',
    zoneName: 'The Spill',
    threatTier: 4,
    recommendedHr: 7,
    hrXp: 260,
    targetAlienId: 'ironmaw',
    repeatable: true,
    unlockConditions: ['story.chapter_2.completed'],
    objective: 'Eliminate the Ironmaw',
    bonuses: [
      { id: 'partBreak:mandibles', label: 'Break the scrap mandibles' },
      { id: 'partBreak:ram', label: 'Break the ram plate' },
      { id: 'partBreak:legs', label: 'Break the leg armor' },
      { id: 'partBreak:shell', label: 'Crack the siege shell' },
      { id: 'optional:noDowns', label: 'No incapacitations' },
    ],
    rewardTableIds: ['im_completion', 'im_elimination', 'im_capture', 'im_mandibles_break', 'im_ram_break', 'im_legs_break', 'im_shell_break', 'im_no_downs'],
    briefing:
      'Crane crews in The Spill say something is ramming the magnet towers down, one a night. It wears scrap like armor, ' +
      'and a blade just skids off its body until the shell on its back is cracked. Its charge runs dead straight: lure it into a wall.',
    modifiers: ['storm', 'frenzy', 'lean', 'rush'],
    maxDowns: 2,
    tracks: [
      'A crushed car, folded in half from one side. Something hit it at speed.',
      'Furnace-warm footprints in the slag, pressed deep. Whatever made them is heavy.',
    ],
    trackSites: [{ area: 'scrap_entrance', point: 'clue' }, { area: 'smelter_yard', point: 'clue' }],
    lairSite: { area: 'magnet_crane_field', point: 'den' },
    intro: 'The body is armored. Break the parts, and make it hit a wall.',
  },
  {
    id: 'AC-016',
    title: 'Ash on the Wind',
    zoneId: 'the_spill',
    zoneName: 'The Spill',
    threatTier: 3,
    recommendedHr: 8,
    hrXp: 240,
    targetAlienId: 'ashcrawler',
    repeatable: true,
    unlockConditions: ['story.chapter_2.completed'],
    objective: 'Eliminate the Ashcrawler',
    bonuses: [
      { id: 'partBreak:glands', label: 'Burst the cinder glands' },
      { id: 'partBreak:vents', label: 'Break the ash vents' },
      { id: 'partSever:tail', label: 'Sever the slag tail' },
      { id: 'optional:noDowns', label: 'No incapacitations' },
    ],
    rewardTableIds: ['ac_completion', 'ac_elimination', 'ac_capture', 'ac_glands_break', 'ac_vents_break', 'ac_tail_sever', 'ac_no_downs'],
    briefing:
      'Smelter Yard crews keep finding fires that nobody lit, in lines, like something ran through the yard on burning feet. ' +
      'It is fast and it spits cinders. Its fire sets you Burning: roll and the flames go out. Do not follow it through its own trail.',
    modifiers: ['storm', 'frenzy', 'lean', 'rush'],
    maxDowns: 2,
    tracks: [
      'A line of scorch marks across the catwalk, a stride apart.',
      'Warm ash drifts against the pond fence, and it is still smoking.',
    ],
    trackSites: [{ area: 'refinery_interior', point: 'clue' }, { area: 'toxic_reservoir', point: 'clue' }],
    lairSite: { area: 'smelter_yard', point: 'den' },
    intro: 'If you catch fire, roll.',
  },
  // ---------- Double threat (M11.4b) ----------
  {
    id: 'DT-501',
    title: 'Two in the Rain',
    zoneId: 'neon_core',
    zoneName: 'Neon Core',
    threatTier: 3,
    recommendedHr: 5,
    hrXp: 260,
    targetAlienId: 'rifthound',
    second: { alienId: 'glasswraith', lairSite: { area: 'corporate_observatory', point: 'den' } },
    repeatable: true,
    unlockConditions: ['cleared:RF-002', 'cleared:GW-004'],
    gate: { hr: 4, rl: 1 },
    objective: 'Eliminate the Rifthound and the Glasswraith',
    bonuses: [
      { id: 'partBreak:jaw', label: 'Break the split jaw' },
      { id: 'partBreak:quills', label: 'Break the dorsal quills' },
      { id: 'partBreak:haunches', label: 'Break the hind haunches' },
      { id: 'partBreak:prism', label: 'Crack the heart prism' },
      { id: 'partBreak:fins', label: 'Break the mirror fins' },
      { id: 'partSever:shroud', label: 'Tear off the veil shroud' },
      { id: 'optional:noDowns', label: 'No incapacitations' },
    ],
    rewardTableIds: ['dt_completion', 'rf_elimination', 'rf_capture', 'dt_gw_elimination', 'dt_gw_capture',
      'rf_jaw_break', 'rf_quills_break', 'rf_haunch_break', 'gw_prism_break', 'gw_fins_break', 'gw_shroud_sever', 'dt_no_downs'],
    briefing:
      'Two predators have claimed Neon Core at once: a Rifthound in the junction and a Glasswraith up in the Observatory. ' +
      'The Guild wants both gone before they start hunting together. Take them one at a time if you can. ' +
      'If one follows you into the other\'s ground, you fight both at once.',
    maxDowns: 2,
    modifiers: ['storm', 'frenzy', 'lean', 'rush'],
    tracks: [
      'Claw drags on one side of the street, cracked glass on the other. Two hunters, not one.',
      'A Rifthound quill stuck in a shop window, and the window reflects something that is not there.',
    ],
    trackSites: [{ area: 'holo_plaza', point: 'clue' }, { area: 'skybridge', point: 'clue' }],
    lairSite: { area: 'power_junction', point: 'den' },
    intro: 'Double threat. Two targets, two lairs. Both must go down.',
  },
  // ---------- Variant hunts (M11.3) ----------
  {
    id: 'RF-A11',
    title: 'The Pack Leader',
    zoneId: 'neon_core',
    zoneName: 'Neon Core',
    threatTier: 2,
    recommendedHr: 5,
    hrXp: 220,
    targetAlienId: 'rifthound_alpha',
    repeatable: true,
    unlockConditions: ['tutorial.hexstalker.completed'],
    gate: { hr: 5, rl: 2 },
    objective: 'Eliminate the Alpha Rifthound',
    bonuses: [
      { id: 'partBreak:jaw', label: 'Break the split jaw' },
      { id: 'partBreak:quills', label: 'Break the dorsal quills' },
      { id: 'partBreak:haunches', label: 'Break the hind haunches' },
      { id: 'optional:noDowns', label: 'No incapacitations' },
    ],
    rewardTableIds: ['rfa_completion', 'rfa_elimination', 'rf_capture', 'rf_jaw_break', 'rf_quills_break', 'rf_haunch_break', 'rfa_no_downs'],
    briefing:
      'The Rifthounds of Neon Core answer to something bigger. Couriers describe a hound twice the size of the others, ' +
      'leaping roof to roof without landing twice in the same place. Bring down the pack leader and the streets go quiet.',
    modifiers: ['storm', 'frenzy', 'lean', 'rush'],
    maxDowns: 2,
    tracks: [
      'Two landing craters a few metres apart. It jumped again the moment it touched down.',
      'A fan of quills buried in the planters, wider than any Rifthound throws. It went on toward the Skybridge.',
    ],
    trackSites: [{ area: 'holo_plaza', point: 'clue' }, { area: 'rooftop_gardens', point: 'clue' }],
    lairSite: { area: 'skybridge', point: 'den' },
    intro: 'An Alpha. It leaps twice. Keep moving after it lands.',
  },
  {
    id: 'GW-M21',
    title: 'Crystal Garden',
    zoneId: 'neon_core',
    zoneName: 'Neon Core',
    threatTier: 3,
    recommendedHr: 7,
    hrXp: 280,
    targetAlienId: 'glasswraith_mutated',
    repeatable: true,
    unlockConditions: ['tutorial.hexstalker.completed'],
    gate: { hr: 7, rl: 3 },
    objective: 'Eliminate the Mutated Glasswraith',
    bonuses: [
      { id: 'partBreak:prism', label: 'Crack the heart prism' },
      { id: 'partBreak:fins', label: 'Break the mirror fins' },
      { id: 'partSever:shroud', label: 'Tear off the veil shroud' },
      { id: 'optional:noDowns', label: 'No incapacitations' },
    ],
    rewardTableIds: ['gwm_completion', 'gwm_elimination', 'gw_capture', 'gw_prism_break', 'gw_fins_break', 'gw_shroud_sever', 'gwm_no_downs'],
    briefing:
      'Pink crystal is growing out of the Observatory glass overnight, and the guards who touched it are in the clinic with burns. ' +
      'Research thinks a Glasswraith has mutated: it seeds crystal that shields it and then bursts. ' +
      'Shatter the crystal first, then the wraith.',
    modifiers: ['storm', 'frenzy', 'lean', 'rush'],
    maxDowns: 2,
    tracks: [
      'A cluster of pink crystal on the market awning. It hums, and it is warm.',
      'Burst crystal all over the junction floor, like something exploded from the inside. The trail leads up to the Observatory.',
    ],
    trackSites: [{ area: 'rainmarket_alley', point: 'clue' }, { area: 'power_junction', point: 'clue' }],
    lairSite: { area: 'corporate_observatory', point: 'den' },
    intro: 'Mutated. Shatter its crystal nodes or your hits glance off.',
  },
  {
    id: 'HX-A31',
    title: 'Twin Reaper',
    zoneId: 'ghost_rail_line',
    zoneName: 'Ghost Rail',
    threatTier: 3,
    recommendedHr: 9,
    hrXp: 340,
    targetAlienId: 'hexstalker_alpha',
    repeatable: true,
    unlockConditions: ['tutorial.hexstalker.completed'],
    gate: { hr: 9, rl: 2 },
    objective: 'Eliminate the Alpha Hexstalker',
    bonuses: [
      { id: 'partBreak:crest', label: 'Break the optical crest' },
      { id: 'partSever:scythe_l', label: 'Sever the left scythe' },
      { id: 'partSever:scythe_r', label: 'Sever the right scythe' },
      { id: 'partBreak:plating', label: 'Break the rear plating' },
      { id: 'optional:noDowns', label: 'No incapacitations' },
    ],
    rewardTableIds: ['hxa_completion', 'hxa_elimination', 'hx2_capture', 'hx2_crest_break', 'hx2_scythe_l_sever', 'hx2_scythe_r_sever', 'hx2_plating_break', 'hxa_no_downs'],
    briefing:
      'A maintenance crew found a carriage on the Ghost Rail cut into three pieces, two clean cuts a heartbeat apart. ' +
      'An Alpha Hexstalker is working the full line. It chains its scythes and does not stop after one lunge. ' +
      'Sever a scythe and the chain breaks.',
    modifiers: ['storm', 'frenzy', 'lean', 'rush'],
    maxDowns: 2,
    tracks: [
      'Paired scythe marks on a pillar, one high and one low, made in the same instant.',
      'Two long gouges down the tunnel, end to end. It lunged, stopped, and lunged again. Heading for the substation.',
    ],
    trackSites: [{ area: 'entry_station', point: 'clue' }, { area: 'service_tunnel', point: 'clue' }],
    lairSite: { area: 'power_substation', point: 'den' },
    intro: 'An Alpha. Its cuts come in pairs.',
  },
  {
    id: 'HX-M41',
    title: 'Static Mantis',
    zoneId: 'ghost_rail_line',
    zoneName: 'Ghost Rail',
    threatTier: 3,
    recommendedHr: 11,
    hrXp: 400,
    targetAlienId: 'hexstalker_mutated',
    repeatable: true,
    unlockConditions: ['tutorial.hexstalker.completed'],
    gate: { hr: 11, rl: 3 },
    objective: 'Eliminate the Mutated Hexstalker',
    bonuses: [
      { id: 'partBreak:crest', label: 'Break the optical crest' },
      { id: 'partSever:scythe_l', label: 'Sever the left scythe' },
      { id: 'partSever:scythe_r', label: 'Sever the right scythe' },
      { id: 'partBreak:plating', label: 'Break the rear plating' },
      { id: 'optional:noDowns', label: 'No incapacitations' },
    ],
    rewardTableIds: ['hxm_completion', 'hxm_elimination', 'hx2_capture', 'hx2_crest_break', 'hx2_scythe_l_sever', 'hx2_scythe_r_sever', 'hx2_plating_break', 'hxm_no_downs'],
    briefing:
      'The lights in the Alien Nest pulse in rings, and every rail sensor for a kilometre reads static. ' +
      'Something has fused with the old power grid: a Hexstalker whose neural cluster has swollen through its plating. ' +
      'It throws shock rings across the floor. Break the plating to shut it down.',
    modifiers: ['storm', 'frenzy', 'lean', 'rush'],
    maxDowns: 2,
    tracks: [
      'Scorched rings on the platform tiles, one inside another, like ripples in water.',
      'Burned-out signal lamps all down the graveyard line. The static gets louder toward the nest.',
    ],
    trackSites: [{ area: 'platform_09', point: 'clue' }, { area: 'train_graveyard', point: 'clue' }],
    lairSite: { area: 'alien_nest', point: 'den' },
    intro: 'Mutated. Roll through its shock rings.',
  },
];

export const CONTRACTS_BY_ID: Record<string, ContractDefinition> = Object.fromEntries(
  CONTRACTS.map((c) => [c.id, c]),
);

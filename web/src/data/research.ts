/**
 * Species research (Spec 03). Research XP (RLXP) is per species, never spent, and separate from
 * SRC, HRXP and credits.
 */
export const RL_THRESHOLDS = [0, 100, 300, 650, 1100] as const;
export const MAX_RL = 5;
/** Starting tracking intel by research level, in percent. */
export const TRACKING_INTEL = [0, 15, 35, 55, 75] as const;
/** Each track read adds this much tracking; 100% locks the target's signature. */
export const TRACK_VALUE = 50;

/** RLXP events (Spec 03 suggested grants). Investigations and variants arrive later. */
export const RLXP = {
  /** Each distinct track read, once per track per hunt. */
  clue: 15,
  /** First sighting in a hunt. Stands in for the spec's "first scan" until scanning exists. */
  sighting: 25,
  /** First break of each distinct part in a hunt. */
  partBreak: 20,
  elimination: 60,
  /** Capture (M11.1), instead of elimination. */
  capture: 75,
  /** First sighting of each Alpha or Mutated variant (M11.3), once ever. */
  variantDiscovery: 40,
} as const;

/** Field notes that open up as research grows. Written from how each species actually behaves. */
export const RESEARCH_NOTES: Record<string, { rl: number; text: string }[]> = {
  hexstalker: [
    { rl: 1, text: 'Synthera mantis. Hides in the rail lights and drops in close.' },
    { rl: 2, text: 'Its optical crest powers the cloak. Break the crest and it can no longer vanish.' },
    { rl: 3, text: 'Each scythe drives one sweep. Sever a scythe and that attack is gone.' },
    { rl: 4, text: 'Under the rear plating sits a neural cluster that takes heavy damage once exposed.' },
    { rl: 5, text: 'It breaks off once, at about 40% health. Follow it before it recovers.' },
  ],
  rifthound: [
    { rl: 1, text: 'Broodkin pack hunter. Leaps from rooftops and spits quills.' },
    { rl: 2, text: 'Break the haunches and it can no longer pounce or ambush from above.' },
    { rl: 3, text: 'Break the jaw to stop the snap bite, the quills to stop the volley.' },
    { rl: 4, text: 'Below half health it howls and two Riftlings join. They scatter if the leader falls.' },
    { rl: 5, text: 'It retreats once, at about 35% health.' },
  ],
  glasswraith: [
    { rl: 1, text: 'Veilborn. Keeps its distance and fights with focused light.' },
    { rl: 2, text: 'Its copies cast no shadow. Crack the heart prism and it stops making them.' },
    { rl: 3, text: 'The mirror fins focus the beam. Break them to end the long-range burn.' },
    { rl: 4, text: 'Tear off the veil shroud and the shard ring is gone.' },
    { rl: 5, text: 'It retreats once, at about 40% health.' },
  ],
  mirebelcher: [
    { rl: 1, text: 'Broodkin sump bloater. Lives in the Rust Warrens drains and eats what the canal brings.' },
    { rl: 2, text: 'Acid corrodes you: you take a third more damage until it wears off. Mire Waders block it.' },
    { rl: 3, text: 'Burst the acid sacs to stop the spray; break the throat to stop the bile mortar.' },
    { rl: 4, text: 'Crack the rust shell to end its rolls and expose the soft gut beneath.' },
    { rl: 5, text: 'Steam scalds it badly; arc barely hurts it. It retreats once, near 40%.' },
  ],
  sporemother: [
    { rl: 1, text: 'Veilborn brood-mother rooted in the Spore Nursery. Slow, but it fills the floor with spores.' },
    { rl: 2, text: 'Spore clouds leave you Spored: stamina recovers at about a third of its usual rate. Step out of the clouds.' },
    { rl: 3, text: 'Break the crown to end Spore Burst, the pods to end the mines, sever the tendrils to end the sweep.' },
    { rl: 4, text: 'Tear the veil membrane and it can no longer step through the veil. Its heart sits behind it.' },
    { rl: 5, text: 'Arc and steam both hurt it more. It retreats twice, near 55% and 25%.' },
  ],
  guttermaw: [
    { rl: 1, text: 'Broodkin apex of the Rust Warrens. A sewer maw that hunts by feeling footsteps through the floor.' },
    { rl: 2, text: 'Underground it follows movement. Stand still and it loses you; it surfaces where it last felt you.' },
    { rl: 3, text: 'Its bellow stuns. Burst the bellow sac to silence it, or wear sonic dampers (Maw Hauberk).' },
    { rl: 4, text: 'Sever the digging claws and it cannot burrow. Break the jaw to end the charge and open the gullet.' },
    { rl: 5, text: 'Arc hurts it badly; steam less so. It retreats twice, near 60% and 30%.' },
  ],
  ashcrawler: [
    { rl: 1, text: 'Veilborn ash lizard from The Spill smelters. Quick, low, and it runs hot enough to light the floor.' },
    { rl: 2, text: 'Its claws, spit and dash set you Burning. Roll to put the flames out; the Ashweave Gauntlets stop them catching.' },
    { rl: 3, text: 'Ember Dash leaves burning footprints for a few seconds. Do not chase it through its own trail.' },
    { rl: 4, text: 'Break the ash vents and it can no longer vanish, and its ember heart shows. Glands stop the spit; the tail stops the lash.' },
    { rl: 5, text: 'Arc hurts it more; heat barely does. Shock traps hold it. It breaks off once, near 40%.' },
  ],
  ironmaw: [
    { rl: 1, text: 'Broodkin siege organism from The Spill. It grows scrap into its hide until it is more wall than animal.' },
    { rl: 2, text: 'Its body shrugs off half of every hit while the siege shell holds. Hit the parts, or crack the shell first.' },
    { rl: 3, text: 'Siege Charge runs straight. Stand in front of a wall and sidestep: it hits the wall and is dazed.' },
    { rl: 4, text: 'Break the ram to end the charge, the leg armor to end the stomp, the mandibles to stop the scrap spit. The shell hides its core.' },
    { rl: 5, text: 'Arc hurts it more; heat less. Gravity snares hold it. It retreats twice, near 60% and 30%.' },
  ],
  voltshrike: [
    { rl: 1, text: 'Synthera storm raptor. Nests on the Grid 7 transformers and feeds on the current.' },
    { rl: 2, text: 'Its bolts and dives track you, then lock: roll after the line turns white.' },
    { rl: 3, text: 'Break the coil crest to stop Lightning Call; break the wings to stop Storm Dive.' },
    { rl: 4, text: 'The tail capacitor drives Overcharge. Broken, it exposes the charge core.' },
    { rl: 5, text: 'Arc hazards barely hurt it; steam vents scald it badly. It retreats once, near 45%.' },
  ],
};

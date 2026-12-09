import type { FactionId, NpcId } from './story';

/**
 * Optional side quests (M12.3). The spec asks for 12–18 across six regions; these six use the
 * species and areas built so far, and more arrive with each region. Givers, rewards, standing
 * and every line are proposals for Dennis to review.
 */
export type QuestObjective =
  /** Successful hunts of a species (variants count for their base species). */
  | { kind: 'hunt'; species: string; count: number; outcome?: 'capture' | 'elimination'; noDowns?: boolean; text: string }
  /** Hunts in which this part of the species broke. */
  | { kind: 'break'; species: string; partId: string; count: number; text: string }
  /** Items handed over at turn-in. They are taken from the stash then. */
  | { kind: 'deliver'; itemId: string; count: number; text: string };

export interface SideQuest {
  id: string;
  title: string;
  giver: NpcId;
  /** Shown in the journal. */
  summary: string;
  /** All must hold before the giver offers it: save flags, story steps done and Hunter Rank. */
  unlock: { flags?: string[]; steps?: string[]; hr?: number };
  objectives: QuestObjective[];
  /** Offer conversation; ends with the accept / not now choice. */
  offer: string[];
  /** Turn-in conversation. */
  done: string[];
  reward: { credits: number; items?: Record<string, number>; standing: Partial<Record<FactionId, number>> };
}

export const SIDE_QUESTS: SideQuest[] = [
  {
    id: 'sq_rooftop_pests', title: 'Rooftop Pest Control', giver: 'jax',
    summary: 'Rainmarket stall owners want the Rifthounds off their awnings for good.',
    unlock: { flags: ['cleared:RF-002'] },
    objectives: [{ kind: 'hunt', species: 'rifthound', count: 2, text: 'Hunt Rifthounds' }],
    offer: [
      'The Rainmarket stall owners have pooled their money. One dead Rifthound did not impress them.',
      'Two more and they will believe the Guild cares. Captured or carved, they do not mind.',
    ],
    done: ['Awnings are quiet. The fishmonger sent you a crate of something. I would not open it indoors.'],
    reward: { credits: 600, items: { rift_sinew: 2 }, standing: { guild: 1 } },
  },
  {
    id: 'sq_glass_samples', title: 'Glass Samples', giver: 'sera',
    summary: 'Dr Kade needs a cracked heart prism and raw wraith glass for her lure analysis.',
    unlock: { flags: ['cleared:GW-004'] },
    objectives: [
      { kind: 'break', species: 'glasswraith', partId: 'prism', count: 1, text: 'Crack a Glasswraith heart prism' },
      { kind: 'deliver', itemId: 'glass_shard', count: 4, text: 'Bring Wraith Glass' },
    ],
    offer: [
      'The lure carrier binds to Veilborn tissue far better than it should. I need to know why.',
      'Crack a heart prism on a live Glasswraith, then bring me four pieces of its glass.',
    ],
    done: ['The carrier latches onto the prism lattice like it was designed for it. Which, I suspect, it was.'],
    reward: { credits: 500, items: { prism_fragment: 2 }, standing: { guild: 1 } },
  },
  {
    id: 'sq_live_specimen', title: 'Live Specimen', giver: 'sera',
    summary: 'The Institute wants a living Rifthound to study the lure gland.',
    unlock: { flags: ['cleared:RF-002'], hr: 3 },
    objectives: [{ kind: 'hunt', species: 'rifthound', count: 1, outcome: 'capture', text: 'Capture a Rifthound' }],
    offer: [
      'Dead glands stop secreting within the hour. I need one still working.',
      'You are certified for capture now. Bring me a living Rifthound. Shock Traps hold them.',
    ],
    done: ['It is furious, and the gland is pumping lure compound all on its own. Somebody edited these animals.'],
    reward: { credits: 800, items: { shock_trap: 2 }, standing: { guild: 1 } },
  },
  {
    id: 'sq_signal_noise', title: 'Signal Noise', giver: 'nyx',
    summary: 'Nyx wants copper from the streets to build a lure-frequency jammer.',
    unlock: { steps: ['ch1_nyx'] },
    objectives: [{ kind: 'deliver', itemId: 'copper_coil', count: 4, text: 'Bring Copper Coil (free roam)' }],
    offer: [
      'If the lure runs on a frequency, I can drown it out. I need copper, and the Guild does not need to know.',
      'Four coils. The dead transformers in Neon Core are full of them. Free roam, no contract.',
    ],
    done: ['Jammer one is on a rooftop in the Holo-Plaza. If the Rifthounds stop showing up there, we will know.'],
    reward: { credits: 500, items: { medgel: 2 }, standing: { circuit: 1 } },
  },
  {
    id: 'sq_grid_blackout', title: 'Grid 7 Blackout', giver: 'nyx',
    summary: 'A broken Voltshrike capacitor would show Nyx what Helix built into it.',
    unlock: { flags: ['story.chapter_1.completed'] },
    objectives: [{ kind: 'break', species: 'voltshrike', partId: 'capacitor', count: 1, text: 'Break a Voltshrike tail capacitor' }],
    offer: [
      'Vale called that thing company property. Property has firmware.',
      'Break a Voltshrike\'s tail capacitor and the cells will still hold their boot code. Get me one.',
    ],
    done: ['Helix signing keys, right there in the cell. They will deny it. They cannot deny a signature.'],
    reward: { credits: 900, items: { capacitor_cell: 2 }, standing: { circuit: 1 } },
  },
  {
    id: 'sq_clean_hunt', title: 'Clean Hunt', giver: 'jax',
    summary: 'Jax wants to see you take a Hexstalker without going down once.',
    unlock: { flags: ['cleared:HX-017'], hr: 2 },
    objectives: [{ kind: 'hunt', species: 'hexstalker', count: 1, noDowns: true, text: 'Hunt a Hexstalker without going down' }],
    offer: [
      'Anybody can win ugly. The Guild remembers the ones who come home without a scratch.',
      'One Hexstalker, no incapacitations. Then I will teach you the trick with the crest.',
    ],
    done: ['Clean. Here is the trick: hit the crest the moment it starts to shimmer. It cannot cloak with a cracked eye.'],
    reward: { credits: 700, items: { hex_chitin: 4 }, standing: { guild: 1 } },
  },
];

export const SIDE_QUESTS_BY_ID: Record<string, SideQuest> = Object.fromEntries(SIDE_QUESTS.map((q) => [q.id, q]));

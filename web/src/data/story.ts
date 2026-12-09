/**
 * Campaign script (M12). Chapter outline, factions and cast follow
 * REGIONS_AND_STORY.md; names, motives and every line of dialogue are proposed
 * content for Dennis to review. Portraits are code-drawn placeholders.
 */
import { SIDE_QUESTS } from './sidequests';

export type FactionId = 'guild' | 'helix' | 'circuit' | 'aegis' | 'chorus';

export interface Faction { id: FactionId; name: string; blurb: string; color: string }

export const FACTIONS: Record<FactionId, Faction> = {
  guild: { id: 'guild', name: 'HUNTER GUILD', blurb: 'Licensed hunters. Paid by the contract, loyal to the board.', color: '#ffb03b' },
  helix: { id: 'helix', name: 'HELIX DOMINION', blurb: 'Biotech giant. Owns half the city and patents the rest.', color: '#9dff5c' },
  circuit: { id: 'circuit', name: 'FREE CIRCUIT', blurb: 'Resistance hackers who live in the gaps of the grid.', color: '#ff4fd8' },
  aegis: { id: 'aegis', name: 'AEGIS DIRECTORATE', blurb: 'Quarantine military. Walls first, questions never.', color: '#ff5a5a' },
  chorus: { id: 'chorus', name: 'THE CHORUS', blurb: 'Something distributed across the Veil. It answers in many voices.', color: '#8a7dff' },
};

export type NpcId = 'mara' | 'jax' | 'sera' | 'nyx' | 'lucien' | 'rhea' | 'listener';

export interface Npc {
  id: NpcId;
  name: string;
  title: string;
  faction: FactionId;
  /** Placeholder portrait colours: skin/visor tone and hair/helm. */
  tone: string;
  hair: string;
}

export const NPCS: Record<NpcId, Npc> = {
  mara: { id: 'mara', name: 'MARA VOSS', title: 'Guild Commander', faction: 'guild', tone: '#c89a7a', hair: '#3a3440' },
  jax: { id: 'jax', name: 'JAX MERCER', title: 'Veteran Hunter', faction: 'guild', tone: '#a87858', hair: '#6a6a72' },
  sera: { id: 'sera', name: 'DR SERA KADE', title: 'Xenobiologist', faction: 'guild', tone: '#e0b898', hair: '#1a2e2e' },
  nyx: { id: 'nyx', name: 'NYX CALDER', title: 'Free Circuit', faction: 'circuit', tone: '#d0a888', hair: '#ff4fd8' },
  lucien: { id: 'lucien', name: 'LUCIEN VALE', title: 'Helix Director', faction: 'helix', tone: '#e8c8b0', hair: '#d8d0b0' },
  rhea: { id: 'rhea', name: 'MARSHAL RHEA STRAKE', title: 'Quarantine Marshal', faction: 'aegis', tone: '#b08060', hair: '#2a2a2a' },
  listener: { id: 'listener', name: 'LISTENER', title: 'The Chorus', faction: 'chorus', tone: '#8a7dff', hair: '#2a2060' },
};

/** Who says a line: a cast member, or the player's own hunter. */
export type Speaker = NpcId | 'hunter';

export interface Line {
  who: Speaker;
  text: string;
  /** Only shown when an earlier choice went this way. */
  if?: { choice: string; option: string };
}

export interface ChoiceOption {
  id: string;
  label: string;
  reply?: Line[];
  /** Faction standing this answer earns (M12.3). */
  standing?: Partial<Record<FactionId, number>>;
}

export interface Choice { id: string; prompt: string; options: ChoiceOption[] }

/** A scripted conversation. Lines can be skipped; a choice never is. */
export interface Cutscene { id: string; lines: Line[]; choice?: Choice }

export type Trigger =
  | { kind: 'talk'; npc: NpcId }
  | { kind: 'clear'; contractId: string }
  /** Any one of these contracts ended in a capture (Ch2). */
  | { kind: 'capture'; contractIds: string[] }
  | { kind: 'flag'; flag: string };

export interface StoryStep {
  id: string;
  objective: string;
  trigger: Trigger;
  /** Plays when the step is completed. For a talk step it is the conversation itself. */
  scene?: string;
  grants?: string[];
  /** Written but not playable yet: names the slice that builds it. The story waits here. */
  pending?: string;
}

export interface Chapter {
  n: number;
  title: string;
  region: string;
  boss: string;
  summary: string;
  steps: StoryStep[];
  /** Not playable in this build: why. Its steps are not authored yet. */
  blocked?: string;
}

export const chapterFlag = (n: number) => `story.chapter_${n}.completed`;

export const CUTSCENES: Record<string, Cutscene> = {
  prologue_done: { id: 'prologue_done', lines: [
    { who: 'mara', text: 'You walked out of Ghost Rail on your own legs. Most recruits get carried.' },
    { who: 'mara', text: 'I am Commander Voss. The Guild keeps the city fed by keeping the things in it hunted. Come and see me at the desk when you are ready for real work.' },
  ] },
  ch1_briefing: { id: 'ch1_briefing', lines: [
    { who: 'mara', text: 'Neon Core has had three pack attacks in nine nights. Rifthounds do not hunt in markets. They hunt in drains.' },
    { who: 'jax', text: 'Unless something is calling them up. Evening, rookie. Jax Mercer. I have been hunting this city since before it had a skyline.' },
    { who: 'mara', text: 'Take RF-002 in Rainmarket Alley. Kill it or bring it in, but bring me anything that smells wrong.' },
    { who: 'hunter', text: 'Smells wrong how?' },
    { who: 'jax', text: 'You will know. Everything in Rainmarket smells wrong. This will smell wrong on purpose.' },
  ] },
  ch1_rifthound_done: { id: 'ch1_rifthound_done', lines: [
    { who: 'jax', text: 'Look at its glands. Swollen, and they reek of burnt sugar. That is not something a Rifthound makes.' },
    { who: 'jax', text: 'Bag the residue and take it to Dr Kade at the Institute. South-east corner of the district.' },
  ] },
  ch1_kade: { id: 'ch1_kade', lines: [
    { who: 'sera', text: 'Synthetic pheromone on a lattice carrier. Slow release, tuned to Broodkin receptors. It is a lure.' },
    { who: 'sera', text: 'And it is elegant work. The carrier is a Helix Dominion patent. I know, because I helped file it.' },
    { who: 'hunter', text: 'You worked for Helix?' },
    { who: 'sera', text: 'Eleven years. I left when they stopped asking what the organisms were for. Somebody wants these aliens in Neon Core, hunter.' },
    { who: 'sera', text: 'The Glasswraith up at the Corporate Observatory has been circling the same towers for a week. Find out why.' },
  ] },
  ch1_glasswraith_done: { id: 'ch1_glasswraith_done', lines: [
    { who: 'nyx', text: 'Nice work. Do not look for the camera, you will not find it. Name is Nyx.' },
    { who: 'nyx', text: 'Those Observatory beacons are not weather relays. They broadcast the same frequency as your sugar-stink lure.' },
    { who: 'nyx', text: 'I pulled the relay logs. Come and find me in the Hunter Quarters. Come alone.' },
  ] },
  ch1_nyx: { id: 'ch1_nyx', lines: [
    { who: 'nyx', text: 'Relay logs, decrypted. Every lure broadcast routes through a Helix shell company. Every attack follows one within the hour.' },
    { who: 'nyx', text: 'Helix is baiting aliens into the poorest blocks of the city and I want to know what they are measuring.' },
    { who: 'nyx', text: 'The Guild takes Helix money. So, before I hand this over: whose side are you on?' },
  ], choice: { id: 'ch1_relay', prompt: 'WHO GETS THE RELAY LOGS?', options: [
    { id: 'guild', label: 'GIVE THEM TO COMMANDER VOSS', standing: { guild: 1 }, reply: [
      { who: 'nyx', text: 'Your funeral. Voss is straight, I will give her that. Do not let her bury it.' },
    ] },
    { id: 'circuit', label: 'LET THE FREE CIRCUIT LEAK THEM', standing: { circuit: 1, helix: -1 }, reply: [
      { who: 'nyx', text: 'Now you are talking. The whole grid will be reading this by morning.' },
      { who: 'nyx', text: 'Voss will be furious. Helix will be worse. Keep your weapon close.' },
    ] },
  ] } },
  ch1_finale_brief: { id: 'ch1_finale_brief', lines: [
    { who: 'mara', text: 'Calder\'s logs reached my desk. I am sitting on them until I know who in this Guild takes Helix money.', if: { choice: 'ch1_relay', option: 'guild' } },
    { who: 'mara', text: 'Half the city read those relay logs last night. Helix has lawyers at my door. You and I will talk about that. Later.', if: { choice: 'ch1_relay', option: 'circuit' } },
    { who: 'mara', text: 'Every lure broadcast ends at Grid 7, the power junction. The blackouts there have a shape now. Wings.' },
    { who: 'jax', text: 'Whatever is up there has been eating the lure and the current both. It will be big, rookie. Bigger than anything you have hunted.' },
    { who: 'mara', text: 'The contract is on the board. Bring it down before Helix sends a team to collect it.' },
  ] },
  ch1_voltshrike_reveal: { id: 'ch1_voltshrike_reveal', lines: [
    { who: 'jax', text: 'Look up. That is not a weather drone.' },
    { who: 'sera', text: 'Synthera. A Voltshrike. It is drinking straight from the transformers. Its crest calls the lightning, so break it first.' },
    { who: 'nyx', text: 'Helix telemetry just lit up across the whole block. Somebody is watching this fight.' },
    { who: 'mara', text: 'Then give them something to watch. Bring it down.' },
  ] },
  ch1_finale_done: { id: 'ch1_finale_done', lines: [
    { who: 'sera', text: 'The storm heart has a Helix serial etched inside it. They did not lure this thing to Neon Core. They grew it.' },
    { who: 'lucien', text: 'Lucien Vale, Helix Dominion. Impressive work, hunter. You have destroyed a great deal of company property.' },
    { who: 'lucien', text: 'The Dominion will forgive it. Once. Do give Commander Voss my regards.' },
    { who: 'nyx', text: 'He is scared. Good. The logs are already everywhere, Vale. You cannot buy them back.', if: { choice: 'ch1_relay', option: 'circuit' } },
    { who: 'mara', text: 'He knows we have the logs. That is either our leverage or our death warrant.', if: { choice: 'ch1_relay', option: 'guild' } },
    { who: 'mara', text: 'Grid 7 will keep drawing them while that lure runs. The Guild is posting a standing Voltshrike contract.' },
    { who: 'jax', text: 'And the lure trail runs downhill, under the city, into the Rust Warrens. That is where this goes next.' },
  ] },
  // ---------- Chapter 2: Beneath the Skin ----------
  ch2_briefing: { id: 'ch2_briefing', lines: [
    { who: 'mara', text: 'Forty-one residents of the Rust Warrens reported missing this month. Nobody filed it. Nobody down there files anything.' },
    { who: 'jax', text: 'The lure trail runs straight down the drains into the Warrens. So do the missing people. I do not like that kind of coincidence.' },
    { who: 'mara', text: 'Something is squatting in the Drainage Canal and eating the bottom floors. Take MB-011. Look at what you kill.' },
  ] },
  ch2_mirebelcher_done: { id: 'ch2_mirebelcher_done', lines: [
    { who: 'jax', text: 'Stop. Look under the hide, behind the sacs. That is a staple. Somebody tagged this thing like cattle.' },
    { who: 'jax', text: 'There is a serial on it and the light is still blinking. Take it to Kade. Do not let anyone see you carrying it.' },
  ] },
  ch2_kade: { id: 'ch2_kade', lines: [
    { who: 'sera', text: 'A Helix field tag. It reads vitals, stress and feeding, and it is still transmitting. Someone is watching the Warrens like a petri dish.' },
    { who: 'sera', text: 'A dead tag tells me where it was. A live one tells me who is listening. I need one of these animals alive.' },
    { who: 'hunter', text: 'The Guild does not let rookies run capture.' },
    { who: 'sera', text: 'It does now. I put a research request on Voss\'s desk and she signed it. You are certified. Buy traps at the kiosk.' },
    { who: 'sera', text: 'Bring me something from the Warrens alive. The Sporemother in the nursery, or the Mirebelcher if you prefer acid to spores. Weaken it, trap it, contain it.' },
  ] },
  ch2_capture_done: { id: 'ch2_capture_done', lines: [
    { who: 'sera', text: 'It is in the containment tank and the tag is still singing. And it is not singing to Helix Tower.' },
    { who: 'sera', text: 'The signal goes down. Under the Abandoned Clinic. There is a receiver beneath the Warrens, hunter, and it is close.' },
    { who: 'sera', text: 'Nyx Calder will know how to follow a signal. Do not tell Voss I said so.' },
  ] },
  ch2_nyx: { id: 'ch2_nyx', lines: [
    { who: 'nyx', text: 'Followed your signal. It ends in a sealed sub-level under the clinic. Helix calls it Site Kappa. Officially it was never built.' },
    { who: 'nyx', text: 'Feeding pens. Observation glass. Forty-one bunks with name tags. Those missing residents were not eaten, hunter. They were staff. Or subjects.' },
    { who: 'nyx', text: 'And here is the bad part. Aegis Directorate intercepted the same signal. Marshal Strake is moving troops to the Warrens to seal the site and burn it.' },
    { who: 'nyx', text: 'If Aegis burns it, the evidence goes with it. If I go in first, Aegis will call it sabotage. Your call.' },
  ], choice: { id: 'ch2_site', prompt: 'WHAT HAPPENS TO SITE KAPPA?', options: [
    { id: 'aegis', label: 'LET AEGIS SEAL IT', standing: { aegis: 1, circuit: -1 }, reply: [
      { who: 'nyx', text: 'Safe and clean and buried. Fine. But when Helix rebuilds it somewhere else, remember you chose this.' },
    ] },
    { id: 'circuit', label: 'GET NYX INSIDE FIRST', standing: { circuit: 1, aegis: -1 }, reply: [
      { who: 'nyx', text: 'Give me six minutes in their servers. Then Strake can burn whatever she wants.' },
      { who: 'nyx', text: 'If anyone asks, you never met me. Again.' },
    ] },
  ] } },
  ch2_finale_brief: { id: 'ch2_finale_brief', lines: [
    { who: 'rhea', text: 'Marshal Rhea Strake, Aegis Directorate. The Warrens are under quarantine as of this hour. You will hear it from me once.' },
    { who: 'rhea', text: 'Your hunter kept the doors shut for my troops. Aegis does not forget a favour.', if: { choice: 'ch2_site', option: 'aegis' } },
    { who: 'rhea', text: 'Somebody was inside Site Kappa before my troops. The servers were warm. If I find out who, the Guild will hear about it.', if: { choice: 'ch2_site', option: 'circuit' } },
    { who: 'mara', text: 'Strake can have her quarantine. But nobody is going in while the Warrens floor is moving.' },
    { who: 'jax', text: 'The tag signals cluster at the bottom of the Warrens. The Guttermaw Nest. Every tagged animal down there is feeding it.' },
    { who: 'mara', text: 'Whatever is in that nest is guarding the way into Site Kappa. It is on the board. Bring it down.' },
  ] },
  ch2_guttermaw_reveal: { id: 'ch2_guttermaw_reveal', lines: [
    { who: 'jax', text: 'Feel that? The floor is breathing. Do not run unless you have to. It hunts by the shake.' },
    { who: 'sera', text: 'A Guttermaw. Broodkin, and huge. It has three Helix tags in its hide, and every one of them is fresh.' },
    { who: 'nyx', text: 'Site Kappa\'s main door is right behind it. They built the nest on purpose. It is the lock.' },
    { who: 'mara', text: 'Then break the lock.' },
  ] },
  ch2_finale_done: { id: 'ch2_finale_done', lines: [
    { who: 'sera', text: 'The Maw Heart has the same etched serial as the Voltshrike. Same batch. Same lab. The Warrens were the farm.' },
    { who: 'lucien', text: 'Hunter. Twice now. You are becoming a line item on my quarterly report.' },
    { who: 'lucien', text: 'Site Kappa was a feeding study. It is closed. You should look at what else in this city is hungry.' },
    { who: 'rhea', text: 'Aegis has sealed the nest and everything under it. Strake out.', if: { choice: 'ch2_site', option: 'aegis' } },
    { who: 'nyx', text: 'I read his servers before Strake got there. Kappa shipped its "product" east, by the ton. To the smelters in The Spill.', if: { choice: 'ch2_site', option: 'circuit' } },
    { who: 'mara', text: 'The Guild is posting a standing Guttermaw contract. You are certified for capture now, so use it.' },
    { who: 'jax', text: 'And Vale just told us where to look. Something in The Spill is eating metal. That is where this goes next.' },
  ] },
};

// Side quest conversations (M12.3): the giver's offer ends in ACCEPT / NOT NOW, and a turn-in scene.
// A quest choice is not a story choice: NOT NOW leaves it on offer.
export const questChoiceId = (questId: string) => `sq:${questId}`;
for (const q of SIDE_QUESTS) {
  CUTSCENES[`${questChoiceId(q.id)}:offer`] = {
    id: `${questChoiceId(q.id)}:offer`,
    lines: q.offer.map((text) => ({ who: q.giver, text })),
    choice: { id: questChoiceId(q.id), prompt: `SIDE QUEST: ${q.title.toUpperCase()}`, options: [
      { id: 'accept', label: 'ACCEPT' },
      { id: 'later', label: 'NOT NOW' },
    ] },
  };
  CUTSCENES[`${questChoiceId(q.id)}:done`] = { id: `${questChoiceId(q.id)}:done`, lines: q.done.map((text) => ({ who: q.giver, text })) };
}

const CH1_STEPS: StoryStep[] = [
  { id: 'ch1_briefing', objective: 'Report to Commander Mara Voss at the Guild desk.', trigger: { kind: 'talk', npc: 'mara' }, scene: 'ch1_briefing' },
  { id: 'ch1_rifthound', objective: 'Hunt the Rifthound in Rainmarket Alley (RF-002).', trigger: { kind: 'clear', contractId: 'RF-002' }, scene: 'ch1_rifthound_done' },
  { id: 'ch1_kade', objective: 'Bring the gland residue to Dr Sera Kade at the Xenobiology Institute.', trigger: { kind: 'talk', npc: 'sera' }, scene: 'ch1_kade' },
  { id: 'ch1_glasswraith', objective: 'Hunt the Glasswraith at the Corporate Observatory (GW-004).', trigger: { kind: 'clear', contractId: 'GW-004' }, scene: 'ch1_glasswraith_done' },
  { id: 'ch1_nyx', objective: 'Meet Nyx Calder in the Hunter Quarters.', trigger: { kind: 'talk', npc: 'nyx' }, scene: 'ch1_nyx' },
  { id: 'ch1_voss', objective: 'Report the relay logs to Commander Mara Voss.', trigger: { kind: 'talk', npc: 'mara' }, scene: 'ch1_finale_brief', grants: ['story.ch1.finale_open'] },
  { id: 'ch1_finale', objective: 'Bring down whatever is nesting at Grid 7 (story mission ST-101).', trigger: { kind: 'clear', contractId: 'ST-101' }, scene: 'ch1_finale_done' },
];

const CH2_STEPS: StoryStep[] = [
  { id: 'ch2_briefing', objective: 'Report to Commander Mara Voss about the Rust Warrens.', trigger: { kind: 'talk', npc: 'mara' }, scene: 'ch2_briefing' },
  { id: 'ch2_mirebelcher', objective: 'Hunt the Mirebelcher in the Drainage Canal (MB-011).', trigger: { kind: 'clear', contractId: 'MB-011' }, scene: 'ch2_mirebelcher_done' },
  { id: 'ch2_kade', objective: 'Bring the blinking tag to Dr Sera Kade.', trigger: { kind: 'talk', npc: 'sera' }, scene: 'ch2_kade', grants: ['license.capture'] },
  { id: 'ch2_capture', objective: 'Capture a Rust Warrens alien alive: the Sporemother (SM-013) or the Mirebelcher (MB-011).', trigger: { kind: 'capture', contractIds: ['SM-013', 'MB-011'] }, scene: 'ch2_capture_done' },
  { id: 'ch2_nyx', objective: 'Ask Nyx Calder to follow the tag signal.', trigger: { kind: 'talk', npc: 'nyx' }, scene: 'ch2_nyx' },
  { id: 'ch2_voss', objective: 'Report Site Kappa to Commander Mara Voss.', trigger: { kind: 'talk', npc: 'mara' }, scene: 'ch2_finale_brief', grants: ['story.ch2.finale_open'] },
  { id: 'ch2_finale', objective: 'Break through the Guttermaw Nest (story mission ST-201).', trigger: { kind: 'clear', contractId: 'ST-201' }, scene: 'ch2_finale_done' },
];

/** Chapter 0 is the Ghost Rail training contract every save already starts with. */
export const CHAPTERS: Chapter[] = [
  { n: 0, title: 'NIGHT SHIFT', region: 'Ghost Rail (training sector)', boss: 'Hexstalker',
    summary: 'A Guild recruit survives the Ghost Rail training contract.',
    steps: [{ id: 'prologue', objective: 'Clear the Ghost Rail training contract (HX-017).', trigger: { kind: 'clear', contractId: 'HX-017' }, scene: 'prologue_done' }] },
  { n: 1, title: 'CITY OF TEETH', region: 'Neon Core', boss: 'Voltshrike',
    summary: 'Alien attacks in Neon Core are no accident. Someone is calling them in. Introduces the Guild.',
    steps: CH1_STEPS },
  { n: 2, title: 'BENEATH THE SKIN', region: 'Rust Warrens', boss: 'Guttermaw',
    summary: 'The lure trail leads under the city to a corporate test site. Unlocks capture.',
    steps: CH2_STEPS },
  { n: 3, title: 'THE IRON HUNGER', region: 'The Spill', boss: 'Gravemolt',
    summary: 'Synthera is grown from tech-augmented organisms. First Alpha investigations.',
    steps: [], blocked: 'Needs The Spill region and its three species.' },
  { n: 4, title: 'GHOSTS IN THE MACHINE', region: 'Ghost Rail', boss: 'Railreaper',
    summary: 'Dimensional experiments never stopped. Opens the full Ghost Rail line.',
    steps: [], blocked: 'Needs the Nullweaver and Railreaper.' },
  { n: 5, title: 'CARGO OF THE DEAD', region: 'Skygrave Port', boss: 'Crown Wyrm-9',
    summary: 'The original Broodkin lineage and a classified shipment.',
    steps: [], blocked: 'Needs the Skygrave Port region and its three species.' },
  { n: 6, title: 'THE CRADLE OF GODS', region: 'The Cradle', boss: 'Neurotyrant, Synapse Colossus, Broodmother',
    summary: 'An attempt to join hive, machine and Veil into one mind. Three possible endings.',
    steps: [], blocked: 'Needs The Cradle region and its three species.' },
];

/** The three proposed endings, chosen in Chapter 6. Each keeps postgame hunting. */
export const ENDINGS = [
  { id: 'containment', title: 'CONTAINMENT', summary: 'The Veil is sealed.' },
  { id: 'research', title: 'CONTROLLED RESEARCH', summary: 'The Guild and Institute take oversight.' },
  { id: 'liberation', title: 'LIBERATION', summary: 'Helix Dominion is dismantled.' },
] as const;

/** Where each cast member stands in the Nexus District, by hub point id. */
export const HUB_CAST: { npc: NpcId; point: string }[] = [
  { npc: 'mara', point: 'clerk' },
  { npc: 'jax', point: 'jax' },
  { npc: 'sera', point: 'sera' },
  { npc: 'nyx', point: 'nyx' },
];

/** Idle lines when a cast member has no story business with the hunter. */
export const IDLE_LINES: Partial<Record<NpcId, string[]>> = {
  mara: ['Contracts never close here. Hunt it again tomorrow and the Guild still pays.', 'The board is to the north-west. Pick something that will not kill you. Then pick something that might.'],
  jax: ['Break what it fights with first. Everything else is decoration.', 'Twenty years and I still check my boots for Riftlings.'],
  sera: ['Bring me tissue, not stories. Stories do not fit in a centrifuge.', 'Research pays twice: you hunt faster, and I sleep less.'],
  nyx: ['I am not here. You are not talking to me.', 'Helix firewalls are like their aliens: beautiful, expensive, and they bite.'],
};

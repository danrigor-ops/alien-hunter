import { CHAPTERS, chapterFlag, CUTSCENES, type Chapter, type FactionId, type NpcId, type StoryStep } from '../data/story';
import type { SaveData } from '../persistence/save';

export interface StoryState {
  /** Story step ids completed, in the order they were completed. */
  done: string[];
  /** Cutscene ids played or skipped at least once. */
  seen: string[];
  /** Choice id -> option id. A choice is made once and never changed. */
  choices: Record<string, string>;
}

export const emptyStory = (): StoryState => ({ done: [], seen: [], choices: {} });

export interface StoryPosition { chapter: Chapter; step: StoryStep }

/** The step the story is waiting on, or null when every authored step is done. */
export function activeStep(save: SaveData): StoryPosition | null {
  for (const chapter of CHAPTERS) {
    if (chapter.blocked) return null;
    const step = chapter.steps.find((s) => !save.story.done.includes(s.id));
    if (step) return { chapter, step };
  }
  return null;
}

/** The chapter the hunter is in: the first one not completed. */
export function currentChapter(save: SaveData): Chapter {
  return CHAPTERS.find((c) => !save.flags.includes(chapterFlag(c.n))) ?? CHAPTERS[CHAPTERS.length - 1];
}

function triggerMet(save: SaveData, step: StoryStep): boolean {
  if (step.pending) return false;
  const t = step.trigger;
  if (t.kind === 'clear') return (save.clears[t.contractId] ?? 0) > 0 || save.flags.includes(`cleared:${t.contractId}`);
  if (t.kind === 'flag') return save.flags.includes(t.flag);
  if (t.kind === 'capture') return t.contractIds.some((id) => save.flags.includes(`captured:${id}`)
    || save.ledger.some((e) => e.contractId === id && e.ended === 'capture'));
  return false;
}

function complete(save: SaveData, pos: StoryPosition): SaveData {
  const flags = [...save.flags];
  const add = (f: string) => { if (!flags.includes(f)) flags.push(f); };
  for (const f of pos.step.grants ?? []) add(f);
  const done = [...save.story.done, pos.step.id];
  if (pos.chapter.steps.every((s) => done.includes(s.id))) add(chapterFlag(pos.chapter.n));
  return { ...save, flags, story: { ...save.story, done } };
}

/**
 * Completes every step whose condition already holds, in order, and returns the
 * cutscenes to play. Clears count whenever they happened, so a hunter who
 * cleared a contract before reaching its step is not asked to hunt it again.
 */
export function advanceStory(save: SaveData): { save: SaveData; scenes: string[] } {
  const scenes: string[] = [];
  for (let pos = activeStep(save); pos && triggerMet(save, pos.step); pos = activeStep(save)) {
    save = complete(save, pos);
    if (pos.step.scene) scenes.push(pos.step.scene);
  }
  return { save, scenes };
}

/** Talking to a cast member: completes the active step if it is theirs. Null when it is not. */
export function talkTo(save: SaveData, npc: NpcId): { save: SaveData; scenes: string[] } | null {
  const pos = activeStep(save);
  if (!pos || pos.step.pending || pos.step.trigger.kind !== 'talk' || pos.step.trigger.npc !== npc) return null;
  save = complete(save, pos);
  const next = advanceStory(save);
  return { save: next.save, scenes: [...(pos.step.scene ? [pos.step.scene] : []), ...next.scenes] };
}

/** Whether this cast member has the active story step (for a marker over their head). */
export function hasStoryFor(save: SaveData, npc: NpcId): boolean {
  const pos = activeStep(save);
  return !!pos && !pos.step.pending && pos.step.trigger.kind === 'talk' && pos.step.trigger.npc === npc;
}

export function markSeen(save: SaveData, sceneId: string): SaveData {
  if (save.story.seen.includes(sceneId)) return save;
  return { ...save, story: { ...save.story, seen: [...save.story.seen, sceneId] } };
}

/** Records a choice. The first answer stands. */
export function choose(save: SaveData, choiceId: string, optionId: string): SaveData {
  if (save.story.choices[choiceId]) return save;
  const valid = Object.values(CUTSCENES).some((c) => c.choice?.id === choiceId && c.choice.options.some((o) => o.id === optionId));
  if (!valid) throw new Error(`Unknown choice ${choiceId}/${optionId}`);
  const opt = Object.values(CUTSCENES).find((c) => c.choice?.id === choiceId)!.choice!.options.find((o) => o.id === optionId)!;
  const standing = { ...save.standing };
  for (const [f, n] of Object.entries(opt.standing ?? {})) standing[f as FactionId] = (standing[f as FactionId] ?? 0) + (n ?? 0);
  return { ...save, standing, story: { ...save.story, choices: { ...save.story.choices, [choiceId]: optionId } } };
}

/** One line for the HUD and board: the chapter and what to do next. */
export function objectiveLine(save: SaveData): string {
  const pos = activeStep(save);
  if (pos) return `CH${pos.chapter.n} ${pos.chapter.title}: ${pos.step.objective}`;
  const next = CHAPTERS.find((c) => c.blocked && !save.flags.includes(chapterFlag(c.n)));
  return next ? `CH${next.n} ${next.title}: not in this build yet.` : 'Story complete. The Guild board stays open.';
}

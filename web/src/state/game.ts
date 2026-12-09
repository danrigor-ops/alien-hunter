import {
  defaultSave, deleteSave, hasSave, loadSave, MemoryStorage, stampSave, writeSave, type SaveData, type StorageLike,
} from '../persistence/save';
import type { HuntInstance } from '../systems/hunt';
import type { Pack } from '../systems/gathering';
import { trapsToCarry } from '../systems/capture';
import type { TrapKind } from '../data/capture';

/** Medgels a hunter can carry into one hunt. */
export const MAX_MEDGELS = 3;

export interface Options {
  volume: number; // 0..10
  screenShake: boolean;
  touchControls: 'auto' | 'on' | 'off';
  showHitboxes: boolean;
  tips: boolean;
  reduceFlash: boolean;
  largeText: boolean;
}

const OPTIONS_KEY = 'alien-hunter/options';

function pickStorage(): StorageLike {
  try {
    const k = '__ah_probe__';
    window.localStorage.setItem(k, '1');
    window.localStorage.removeItem(k);
    return window.localStorage;
  } catch {
    return new MemoryStorage();
  }
}

/** Single place that owns the save and options for the running game. */
export interface Supplies {
  carried: number;
  used: number;
  /** Traps carried per kind (M11.1) and how many were laid. */
  traps: Record<TrapKind, number>;
  trapsUsed: Record<TrapKind, number>;
}

function emptySupplies(): Supplies {
  return { carried: 0, used: 0, traps: { shock_trap: 0, gravity_snare: 0 }, trapsUsed: { shock_trap: 0, gravity_snare: 0 } };
}

/** What a hunter takes into a hunt: medgels up to the cap, and traps once capture is certified. */
export function loadSupplies(save: SaveData): Supplies {
  return { ...emptySupplies(), carried: Math.min(MAX_MEDGELS, save.inventory.medgel ?? 0), traps: trapsToCarry(save) };
}

class GameState {
  storage: StorageLike = new MemoryStorage();
  save: SaveData = defaultSave();
  options: Options = { volume: 7, screenShake: true, touchControls: 'auto', showHitboxes: false, tips: true, reduceFlash: false, largeText: false };
  /** The hunt in progress, if any. */
  hunt: HuntInstance | null = null;
  /** Free roam in progress (M10.2), if any. */
  explore: { regionId: string } | null = null;
  /** Gathered this expedition and not yet banked (M10.2). Lost if a hunt fails. */
  field: Pack = {};
  /** What the last expedition banked or lost, for the results screen. */
  fieldResult: { banked: Pack; lost: Pack } = { banked: {}, lost: {} };
  /** Medgels and traps brought into the current hunt, and how many were used. */
  supplies: Supplies = emptySupplies();
  touchDetected = false;

  init(): void {
    this.storage = pickStorage();
    this.save = loadSave(this.storage).save;
    try {
      const raw = this.storage.getItem(OPTIONS_KEY);
      if (raw) this.options = { ...this.options, ...JSON.parse(raw) };
    } catch { /* keep defaults */ }
  }

  hasSave(): boolean {
    return hasSave(this.storage);
  }

  newGame(): void {
    deleteSave(this.storage);
    this.save = defaultSave();
    this.persist();
  }

  update(fn: (s: SaveData) => SaveData): void {
    this.save = fn(this.save);
    this.persist();
  }

  persist(): void {
    this.save = stampSave(this.save);
    writeSave(this.storage, this.save);
  }

  saveOptions(): void {
    try { this.storage.setItem(OPTIONS_KEY, JSON.stringify(this.options)); } catch { /* ignore */ }
  }

  touchEnabled(): boolean {
    return this.options.touchControls === 'on' || (this.options.touchControls === 'auto' && this.touchDetected);
  }
}

export const Game = new GameState();

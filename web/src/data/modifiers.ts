/**
 * Mission modifiers (M11.4). Contract-controlled and opt-in: a contract lists the modifiers it allows and the
 * hunter picks any of them on the board before deploying. Each makes the hunt harder for a bonus on credits and
 * HRXP, paid on success only. Item drops never change, so no modifier can farm rare parts faster.
 * All numbers are proposals.
 */
export type ModifierId = 'storm' | 'frenzy' | 'lean' | 'rush';

export interface ModifierDef {
  id: ModifierId;
  name: string;
  text: string;
  /** Added to the credit and HRXP payout, as a fraction. */
  bonus: number;
}

export const MODIFIERS: Record<ModifierId, ModifierDef> = {
  storm: { id: 'storm', name: 'Storm Grid', bonus: 0.2,
    text: 'Hazards cycle 40% faster and hit 50% harder, you and the target alike.' },
  frenzy: { id: 'frenzy', name: 'Frenzied Target', bonus: 0.25,
    text: 'The target moves 15% faster and hits 15% harder.' },
  lean: { id: 'lean', name: 'Lean Supplies', bonus: 0.15,
    text: 'No medgels on this hunt. Traps still allowed.' },
  rush: { id: 'rush', name: 'Rush Order', bonus: 0.2,
    text: 'The client wants it done in 8 minutes. Run out of time and the contract fails.' },
};

export const MODIFIER_IDS = Object.keys(MODIFIERS) as ModifierId[];

/** Storm Grid: hazard clock speed and damage multiplier. */
export const STORM_SPEED = 1.4;
export const STORM_DAMAGE = 1.5;
/** Frenzied Target: speed and damage multipliers. */
export const FRENZY_SPEED = 1.15;
export const FRENZY_DAMAGE = 1.15;
/** Rush Order time limit. */
export const RUSH_LIMIT_MS = 8 * 60 * 1000;

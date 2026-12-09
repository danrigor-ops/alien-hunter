import { describe, expect, it } from 'vitest';
import { ALIENS } from '../src/data/aliens';
import { CONTRACTS_BY_ID } from '../src/data/contracts';
import { EXCHANGE } from '../src/data/exchange';
import { ITEMS } from '../src/data/items';
import { defaultSave, type SaveData } from '../src/persistence/save';
import { completeHunt, finalizeHunt, registerPartBreak, startHunt } from '../src/systems/hunt';
import { checkExchange, exchange, huntSrc } from '../src/systems/research';
import { validateContent } from '../src/systems/validateContent';

const base = (): SaveData => ({ ...defaultSave(), flags: ['tutorial.hexstalker.completed'] });
const withResearch = (species: string, rlXp: number, src: number): SaveData => ({ ...base(), research: { [species]: { rlXp, src } } });
const entry = (itemId: string) => EXCHANGE.find((e) => e.itemId === itemId)!;

describe('M9.3 SRC exchange', () => {
  it('pays 1 SRC per successful hunt, +1 for every part, nothing on failure', () => {
    expect(huntSrc('RF-002', true, ['jaw'])).toBe(1);
    expect(huntSrc('RF-002', true, ['jaw', 'quills', 'haunches'])).toBe(2);
    expect(huntSrc('RF-002', false, ['jaw', 'quills', 'haunches'])).toBe(0);
    const r = startHunt(base(), 'GW-004', 'a');
    for (const p of ALIENS.glasswraith.parts) registerPartBreak(r.hunt, p.id);
    completeHunt(r.hunt, 1000);
    const s = finalizeHunt(r.save, r.hunt);
    expect(s.research.glasswraith.src).toBe(2);
    expect(s.pendingRewards!.research!.src).toBe(2);
    expect(finalizeHunt(s, r.hunt).research.glasswraith.src).toBe(2);
  });

  it('gates the catalog by research level and spends only that species\' SRC', () => {
    const talon = entry('razor_talon');
    expect(checkExchange(withResearch('hexstalker', 299, 50), talon)).toEqual({ ok: false, reason: 'rl' }); // RL 2
    expect(checkExchange(withResearch('hexstalker', 300, 2), talon)).toEqual({ ok: false, reason: 'src' });
    const s = withResearch('hexstalker', 300, 5);
    const out = exchange(s, talon);
    expect(out.research.hexstalker.src).toBe(2);
    expect(out.inventory.razor_talon).toBe(1);
    expect(out.research.hexstalker.rlXp).toBe(300); // RLXP is never spent
    // Rifthound SRC cannot buy Hexstalker parts.
    const other = { ...base(), research: { rifthound: { rlXp: 2000, src: 99 }, hexstalker: { rlXp: 300, src: 0 } } };
    expect(exchange(other, talon)).toBe(other);
  });

  it('no rare organ before RL 5; rare components at RL 4', () => {
    for (const e of EXCHANGE) if (e.organ) expect(e.rl).toBe(5);
    expect(checkExchange(withResearch('hexstalker', 650, 99), entry('pristine_scythe')).ok).toBe(true); // RL 4
    expect(checkExchange(withResearch('hexstalker', 650, 99), entry('phase_lens'))).toEqual({ ok: false, reason: 'rl' });
    expect(checkExchange(withResearch('hexstalker', 1100, 99), entry('neural_core')).ok).toBe(true);
    expect(entry('neural_core').src).toBe(20);
    for (const e of EXCHANGE) if (ITEMS[e.itemId].rarity === 'uncommon') expect([e.rl, e.src]).toEqual([3, 3]);
  });

  it('every entry is a part its species drops', () => {
    expect(validateContent()).toEqual([]);
    expect(CONTRACTS_BY_ID['HX-017']).toBeTruthy();
  });
});

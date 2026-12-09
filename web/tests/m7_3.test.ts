import { describe, expect, it } from 'vitest';
import { ALIENS, RIFTHOUND } from '../src/data/aliens';

describe('M7.3 Rifthound pack', () => {
  it('only the Rifthound calls a pack, and it is small and weak', () => {
    expect(RIFTHOUND.pack).toEqual({ name: 'Riftling', count: 2, maxHp: 60, speed: 78, biteDamage: 6 });
    for (const a of Object.values(ALIENS)) if (a.id !== 'rifthound' && a.baseId !== 'rifthound') expect(a.pack).toBeUndefined();
    // A Riftling bite hurts less than any of the leader's own attacks.
    for (const m of Object.values(RIFTHOUND.moves)) if (m.damage > 0) expect(RIFTHOUND.pack!.biteDamage).toBeLessThan(m.damage);
  });
});

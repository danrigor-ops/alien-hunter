import { describe, expect, it } from 'vitest';
import { ALIENS } from '../src/data/aliens';
import { CONTRACTS, CONTRACTS_BY_ID } from '../src/data/contracts';
import { REWARD_TABLES_BY_ID } from '../src/data/rewards';
import { defaultSave, type SaveData } from '../src/persistence/save';
import { completeHunt, failHunt, finalizeHunt, isContractUnlocked, registerPartBreak, registerSighting, resolveRewards, startHunt } from '../src/systems/hunt';
import { validateContent } from '../src/systems/validateContent';

const ready = (): SaveData => ({
  ...defaultSave(),
  flags: ['tutorial.hexstalker.completed', 'cleared:RF-002', 'cleared:GW-004'],
  progression: { hrXp: 0, hunterRank: 4 },
});
const opps = (c: string, o: string) => CONTRACTS_BY_ID[c].rewardTableIds.filter((t) => REWARD_TABLES_BY_ID[t].opportunity === o);

describe('M11.4b double threat', () => {
  it('DT-501 sends you after a Rifthound and a Glasswraith with separate lairs; content validates', () => {
    const c = CONTRACTS_BY_ID['DT-501'];
    expect(c.targetAlienId).toBe('rifthound');
    expect(c.second?.alienId).toBe('glasswraith');
    expect(c.second?.lairSite.area).not.toBe(c.lairSite.area);
    expect(opps('DT-501', 'elimination')).toEqual(['rf_elimination']);
    expect(opps('DT-501', 'elimination:second')).toEqual(['dt_gw_elimination']);
    expect(opps('DT-501', 'capture:second')).toEqual(['dt_gw_capture']);
    expect(validateContent()).toEqual([]);
    // Only DT contracts use the second-target pools.
    for (const o of CONTRACTS.filter((x) => !x.second)) expect(opps(o.id, 'elimination:second')).toEqual([]);
  });

  it('opens after both standard contracts are cleared, at Hunter Rank 4', () => {
    const c = CONTRACTS_BY_ID['DT-501'];
    expect(isContractUnlocked(ready(), c)).toBe(true);
    expect(isContractUnlocked({ ...ready(), progression: { hrXp: 0, hunterRank: 3 } }, c)).toBe(false);
    expect(isContractUnlocked({ ...ready(), flags: ['tutorial.hexstalker.completed', 'cleared:RF-002'] }, c)).toBe(false);
  });

  it('parts of both targets earn their own opportunities', () => {
    const { hunt } = startHunt(ready(), 'DT-501', 'p');
    expect(registerPartBreak(hunt, 'jaw')).toBe(true);
    expect(registerPartBreak(hunt, 'prism')).toBe(true);
    expect(registerPartBreak(hunt, 'crest')).toBe(false);
    expect(hunt.opportunities).toEqual(['partBreak:jaw', 'partBreak:prism']);
  });

  it('each target pays from its own exclusive pool: one captured, one eliminated', () => {
    const { hunt } = startHunt({ ...ready(), progression: { hrXp: 0, hunterRank: 4 } }, 'DT-501', 'mix');
    completeHunt(hunt, 120000, 'elimination', 'capture');
    expect(hunt.opportunities).toEqual(expect.arrayContaining(['completion', 'elimination', 'capture:second']));
    expect(hunt.opportunities).not.toContain('capture');
    expect(hunt.opportunities).not.toContain('elimination:second');
    const r = resolveRewards(hunt);
    const ids = r.opportunities.map((o) => o.tableId);
    expect(ids).toEqual(expect.arrayContaining(['dt_completion', 'rf_elimination', 'dt_gw_capture']));
    expect(ids).not.toContain('dt_gw_elimination');
    expect(ids).not.toContain('rf_capture');
  });

  it('settlement credits both species with research and SRC, once', () => {
    const { save, hunt } = startHunt(ready(), 'DT-501', 'r');
    registerSighting(hunt);
    registerSighting(hunt, 'second');
    registerPartBreak(hunt, 'jaw');
    registerPartBreak(hunt, 'prism');
    registerPartBreak(hunt, 'fins');
    completeHunt(hunt, 100000);
    const s = finalizeHunt(save, hunt);
    expect(s.pendingRewards?.research?.species).toBe('rifthound');
    expect(s.pendingRewards?.research2?.species).toBe('glasswraith');
    expect(s.pendingRewards?.secondOutcome).toBe('elimination');
    // Parts count toward the species they belong to.
    expect(s.pendingRewards?.research?.lines.find((l) => l.label.startsWith('Parts'))?.label).toBe('Parts x1');
    expect(s.pendingRewards?.research2?.lines.find((l) => l.label.startsWith('Parts'))?.label).toBe('Parts x2');
    expect(s.research.rifthound.src).toBe(1);
    expect(s.research.glasswraith.src).toBe(1);
    expect(s.flags).toContain('cleared:DT-501');
    expect(finalizeHunt(s, hunt)).toBe(s);
  });

  it('a failed double threat pays nothing from either pool', () => {
    const { save, hunt } = startHunt(ready(), 'DT-501', 'f');
    failHunt(hunt, 5000);
    const s = finalizeHunt(save, hunt);
    expect(s.pendingRewards?.result.credits).toBe(0);
    expect(s.pendingRewards?.secondOutcome).toBeUndefined();
    expect(s.research.glasswraith?.src ?? 0).toBe(0);
  });

  it('second targets keep part ids distinct from the first', () => {
    for (const c of CONTRACTS.filter((x) => x.second)) {
      const a = new Set(ALIENS[c.targetAlienId].parts.map((p) => p.id));
      for (const p of ALIENS[c.second!.alienId].parts) expect(a.has(p.id)).toBe(false);
    }
  });
});

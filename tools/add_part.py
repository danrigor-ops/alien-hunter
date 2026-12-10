"""Adds a new breakable part (and its reward table) to a species and its variants, for the huge-alien revamp.
usage: python3 tools/add_part.py <species> <sizeScale> '<part json>' '<reward json>' [anchor_table]
The part's maxHp is scaled for variants by the ratio of their maxHp to the base's."""
import json, sys
species, size, part, reward = sys.argv[1], float(sys.argv[2]), json.loads(sys.argv[3]), json.loads(sys.argv[4]) if sys.argv[4] != '-' else None
anchor = sys.argv[5] if len(sys.argv) > 5 else None
def load(n): return json.load(open(f'data/{n}.json'))
def save(n, d): open(f'data/{n}.json', 'w').write(json.dumps(d, indent=1, ensure_ascii=False) + '\n')
a = load('aliens'); base = a['ALIENS'][species]
for k, d in a['ALIENS'].items():
    if k != species and d.get('baseId') != species: continue
    d['sizeScale'] = size
    if part and not any(p['id'] == part['id'] for p in d['parts']):
        p = dict(part); p['maxHp'] = round(part['maxHp'] * d['maxHp'] / base['maxHp']); d['parts'].append(p)
    for mid, mv in (part or {}).get('_moves', {}).items(): d['moves'].setdefault(mid, mv)
    if part: d['parts'][-1].pop('_moves', None)
save('aliens', a)
if reward:
    r = load('rewards'); ids = [t['id'] for t in r['REWARD_TABLES']]
    if reward['id'] not in ids:
        i = ids.index(anchor) + 1 if anchor in ids else len(ids)
        r['REWARD_TABLES'].insert(i, reward)
    save('rewards', r)
    c = load('contracts')
    for x in c['CONTRACTS']:
        tgt = [x['targetAlienId'], x.get('second', {}).get('alienId')]
        if any(t and (t == species or a['ALIENS'][t].get('baseId') == species) for t in tgt) and reward['id'] not in x['rewardTableIds']:
            ids2 = x['rewardTableIds']; ids2.insert(ids2.index(anchor) + 1 if anchor in ids2 else len(ids2) - 1, reward['id']); print('contract', x['id'])
    save('contracts', c)

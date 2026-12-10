#!/usr/bin/env python3
"""Balance pass for Chapters 3-6 (v0.56.0). Sets absolute values, so it is safe to re-run.
tools/ch3_6.py runs this at the end, so regenerating the chapters keeps these numbers.
Every number here is a proposal for Dennis to playtest."""
import json, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
D = os.path.join(ROOT, "data")

ALIENS = {
    # Alpha Ironmaw (IM-A81, HR9) took 92 hits and downed a hunter in under 10. Ch1-2 band is 21-72 / 11-19.
    "ironmaw_alpha": {"maxHp": 3150, "variantPower": {"damage": 1.03, "tele": 0.92}},
    # Alpha Railreaper (RR-A92, HR15): 112 hits / 9.6 hits to down. Pull it back to the apex band.
    "railreaper_alpha": {"maxHp": 4400, "variantPower": {"damage": 1.02, "tele": 0.92}},
}
RECIPE_CREDITS = {
    # Apex weapons cost 6-8 hunts of credits on top of the parts. Bring them to about 3.
    "sovereign_wyrmblade": 12000,
    "colossus_breaker": 14000,
    "primordial_talons": 15000,
}
TABLE_CREDITS = {
    # Mawdrone and Neurotyrant paid less than species two ranks below them.
    "md_completion": 2300,
    "nt_completion": 2800,
}


def run():
    a = json.load(open(os.path.join(D, "aliens.json")))
    for aid, ch in ALIENS.items():
        a["ALIENS"][aid].update(ch)
    json.dump(a, open(os.path.join(D, "aliens.json"), "w"), indent=1, ensure_ascii=False)
    for fn, lk, key_tables in (("recipes.json", "RECIPES", RECIPE_CREDITS), ("rewards.json", "REWARD_TABLES", TABLE_CREDITS)):
        d = json.load(open(os.path.join(D, fn)))
        hit = 0
        for r in d[lk]:
                rid = r["outputItemId"] if fn == "recipes.json" else r["id"]
                if rid in key_tables:
                    r["credits"] = key_tables[rid]
                    hit += 1
        assert hit >= len(key_tables), (fn, hit)
        json.dump(d, open(os.path.join(D, fn), "w"), indent=1, ensure_ascii=False)


if __name__ == "__main__":
    run()
    print("balance pass applied")

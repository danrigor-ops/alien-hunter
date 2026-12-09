"""One-off data change (v0.41.0): armor goes from 5 slots to 3 (helmet, upper body, lower body).
Arms pieces merge into the same species' upper-body piece, waist pieces into its lower-body piece.
Stats and recipe costs are added together, so a full set keeps the same total defense and HP.
Run once on data/ (it refuses to run twice). From v0.41.0 the JSON in data/ is the source of truth."""
import json, sys, os
D = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), "..", "data")
items_p, rec_p = os.path.join(D, "items.json"), os.path.join(D, "recipes.json")
items, recs = json.load(open(items_p)), json.load(open(rec_p))
I, R = items["ITEMS"], recs["RECIPES"]
if "arms" not in items["ARMOR_SLOTS"]:
    sys.exit("already converted")

# removed piece -> piece it merges into (None = starter piece, just dropped)
MERGE = {
    "guild_gloves": None, "guild_belt": None,
    "hex_gauntlets": "chitin_plate", "hex_belt": "hex_greaves",
    "rift_bracers": "riftfang_coat", "rift_belt": "rift_boots",
    "glass_gauntlets": "veil_mantle", "veil_sash": "glass_greaves",
}
items["ARMOR_SLOTS"] = ["head", "body", "legs"]
items["GEAR_SLOTS"] = ["weapon", "head", "body", "legs"]
items["SLOT_NAMES"] = {"weapon": "Weapon", "head": "Helmet", "body": "Upper Body", "legs": "Lower Body"}

def add_stats(dst, src):
    for k, v in src.items():
        if isinstance(v, bool):
            dst[k] = dst.get(k, False) or v
        else:
            dst[k] = dst.get(k, 0) + v

rec_by_out = {r["outputItemId"]: r for r in R if not r.get("legacy")}
# What a save gets back for each removed piece it owned (its full crafting cost).
refunds = {old: {"materials": dict(rec_by_out[old]["materials"]), "credits": rec_by_out[old]["credits"]}
           for old in MERGE if old in rec_by_out}
for old, new in MERGE.items():
    if new:
        add_stats(I[new]["stats"], I[old]["stats"])
        ro, rn = rec_by_out[old], rec_by_out[new]
        # Materials: keep the target's list and add the removed recipe's materials at half (rounded up).
        for m, q in ro["materials"].items():
            rn["materials"][m] = rn["materials"].get(m, 0) + (q + 1) // 2
        rn["credits"] += ro["credits"]
    del I[old]
R[:] = [r for r in R if r["outputItemId"] not in MERGE]

# Ashweave Gauntlets (arms, burn protection) has no upper-body partner: it becomes an upper-body piece.
a = I["ashweave_gauntlets"]
a["slot"] = "body"
a["name"] = "Ashweave Coat"
a["stats"]["maxHp"] = a["stats"].get("maxHp", 0) + 10
a["description"] = "A coat of woven ash scale and cinder-gland lining. Shrugs off Burning."
for r in R:
    if r["outputItemId"] == "ashweave_gauntlets":
        r["label"] = "Ashweave Coat"

items["REMOVED_ARMOR_REFUNDS"] = refunds  # read by the save upgrade (v17)
json.dump(items, open(items_p, "w"), indent=1)
json.dump(recs, open(rec_p, "w"), indent=1)
print("converted")

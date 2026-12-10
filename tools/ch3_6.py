#!/usr/bin/env python3
"""Chapters 3-6 content: nine new species (KitAlien), their items, reward tables, exchange, research
notes, gear and recipes; contracts and story missions; story chapters 3-6 with cutscenes and the
three endings; HR promotions 11/16/21/26; and twelve Alpha and Mutated variants.

All names, numbers and story text are proposals (Claude-authored) for Dennis to review.
Run tools/kit_art.py first (it writes tools/kit_layout.json). Re-running replaces what it adds.
"""
import copy
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
D = os.path.join(ROOT, "data")
LAYOUT = json.load(open(os.path.join(ROOT, "tools", "kit_layout.json")))


def load(n):
    return json.load(open(os.path.join(D, n)))


def dump(n, d):
    json.dump(d, open(os.path.join(D, n), "w"), indent=1, ensure_ascii=False)


aliens = load("aliens.json")
items = load("items.json")
rewards = load("rewards.json")
recipes = load("recipes.json")
contracts = load("contracts.json")
research = load("research.json")
exchange = load("exchange.json")
story = load("story.json")
ranks = load("ranks.json")

A = aliens["ALIENS"]
I = items["ITEMS"]
added_items, added_tables, added_recipes, added_contracts = set(), set(), set(), set()
NEW_TABLES, NEW_RECIPES, NEW_CONTRACTS, NEW_EXCHANGE = [], [], [], []


def item(id, name, kind, rarity, value, desc, **kw):
    d = {"id": id, "name": name, "kind": kind, "rarity": rarity, "value": value, "description": desc}
    d.update(kw)
    I[id] = d
    added_items.add(id)


def gear(id, name, slot, rarity, stats, look, desc, weapon_class=None):
    d = {"id": id, "name": name, "kind": "gear", "slot": slot, "rarity": rarity, "stats": stats, "look": look}
    if weapon_class:
        d["weaponClass"] = weapon_class
    d["description"] = desc
    I[id] = d
    added_items.add(id)


def roll(item_id, chance, qmin, qmax=None, bonus=False):
    r = {"itemId": item_id, "chance": chance, "quantityMin": qmin, "quantityMax": qmax if qmax is not None else qmin}
    if bonus:
        r["bonus"] = True
    return r


def table(id, opp, label, credits, rolls):
    NEW_TABLES.append({"id": id, "opportunity": opp, "label": label, "credits": credits, "rolls": rolls})
    added_tables.add(id)


def recipe(out, mats, credits, source):
    NEW_RECIPES.append({"id": out, "outputItemId": out, "outputQty": 1, "materials": mats, "credits": credits, "source": source})
    added_recipes.add(out)


# ---------------------------------------------------------------------------------------------
# Species. Each: stats, parts (id, name, hp, kind, hp mult, disables, extra), weak zone, moves
# (id, name, damage, telegraph, active, recover, kit), materials, gear, research notes.
# ---------------------------------------------------------------------------------------------
SPECIES = [
    dict(
        id="gravemolt", pfx="gv", name="Gravemolt", faction="Synthera", cls="large", tier=4, hp=3000, defense=18, speed=42,
        elements={"arc": 1.5, "thermal": 0.75}, traps=["gravity_snare"], foot=(70, 22), keep=50, retreat=[0.6, 0.3],
        shell={"part": "plates", "mult": 0.5}, muzzle=[10, -54], warnY=-80, blood="#c8ccd8",
        parts=[("crown", "Lodestone Crown", 320, "partBreak", 1.1, ["haul"], {}),
               ("claws", "Shovel Claws", 300, "partBreak", 1.2, ["burrow"], {}),
               ("plates", "Slag Plates", 360, "partBreak", 0.8, ["scrapstorm"], {}),
               ("tail", "Slag Tail", 260, "partSever", 0.9, ["tailslam"], {})],
        weak=("coil", "Magnet Coil", "crown", 1.5),
        moves=[("rake", "Claw Rake", 20, 650, 200, 650, dict(kind="wedge", r=72, half=0.7, lunge=60, max=80, w=4, part="claws")),
               ("haul", "Magnet Haul", 26, 900, 1400, 900, dict(kind="pull", reach=210, pull=75, hit=64, min=60, max=220, w=3, cd=5000, part="crown")),
               ("scrapstorm", "Scrap Storm", 14, 800, 200, 700, dict(kind="marks", n=3, nRage=2, r=20, spread=[36, 90], min=90, max=280, w=3, part="plates", color="#c8ccd8")),
               ("burrow", "Burrow Rush", 28, 950, 800, 900, dict(kind="charge", len=230, width=22, daze=True, min=100, max=300, w=3, cd=5000, part="claws", dust="#5a4a40")),
               ("tailslam", "Tail Slam", 22, 750, 220, 800, dict(kind="ring", r=74, max=75, w=2, part="tail"))],
        tip="Lodestone crown on its back, shovel claws in front, slag plates along its spine, a club tail behind. The plates turn half of every body hit; the crown hides its magnet coil.",
        rage="Its lodestones glow white-hot. It hauls harder and throws more scrap.",
        mats=dict(hide=("gravemolt_hide", "Slag Hide", "Hide crusted with fused slag and iron filings. A compass spins near it."),
                  crown=("lodestone", "Lodestone", "A magnetised horn from the Gravemolt's crown. Bolts jump to it across the bench."),
                  claws=("shovel_claw", "Shovel Claw", "A digging claw edged like a spade. It has dug through concrete."),
                  plates=("slag_plate", "Slag Plate", "A dorsal plate of hardened slag over living tissue."),
                  tail=("slag_tail", "Slag Tail Club", "The heavy end of the Gravemolt's tail, still warm."),
                  organ=("magnet_coil", "Magnet Coil", "The coiled organ that drives the Gravemolt's pull. Keep it away from your rifle."),
                  capture=("living_lodestone", "Living Lodestone", "Lodestone tissue from a contained Gravemolt. It still pulls. Capture only.")),
        weapon=("lodestone_lance", "Lodestone Lance", "mag_lance", 48, "rare", "guild_lance", "#ff5a5a",
                {"guild_lance": 1, "lodestone": 3, "shovel_claw": 2, "slag_plate": 2, "magnet_coil": 1}, 4600,
                "A lance with a lodestone head. Struck targets pull toward the point."),
        armor=("lodestone_greaves", "Lodestone Greaves", "legs", "rare", {"defense": 24, "maxHp": 15, "pullResist": True}, "mire",
               {"gravemolt_hide": 6, "slag_plate": 2, "slag_tail": 1}, 2800,
               "Slag-plated greaves with an inverted lodestone at the heel. Magnetic and gravity pulls drag you half as far."),
        notes=["Synthera burrower from The Spill. It eats metal and grows a magnet from what it eats.",
               "Magnet Haul drags you in before it crushes. Run straight out of the ring or roll to slip the pull.",
               "The slag plates turn half of every body hit. Break them, or hit the parts.",
               "Break the crown to end the haul, the claws to end Burrow Rush, the plates to stop the scrap storm. Cut the tail to stop the slam.",
               "Arc hurts it more; heat less. Gravity snares hold it. It retreats twice, near 60% and 30%."],
        size=1.5,
    ),
    dict(
        id="nullweaver", pfx="nw", name="Nullweaver", faction="Veilborn", cls="large", tier=4, hp=3100, defense=14, speed=58,
        elements={"arc": 0.75, "thermal": 1.5}, traps=["shock_trap"], foot=(54, 18), keep=60, retreat=[0.5],
        muzzle=[38, -54], warnY=-96, blood="#bff8ff", hover=6,
        parts=[("eyes", "Eye Cluster", 240, "partBreak", 1.3, ["threadline"], {}),
               ("forelegs", "Scissor Forelegs", 300, "partSever", 1.1, ["scissor"], {}),
               ("loom", "Phase Loom", 320, "partBreak", 0.9, ["blink"], {}),
               ("spinnerets", "Spinnerets", 260, "partBreak", 0.9, ["web"], {})],
        weak=("veil_sac", "Veil Sac", "loom", 1.6),
        moves=[("scissor", "Scissor Cut", 22, 600, 200, 600, dict(kind="wedge", r=68, half=0.65, lunge=70, max=80, w=4, part="forelegs")),
               ("blink", "Phase Step", 24, 700, 220, 800, dict(kind="blink", dist=46, r=64, half=0.9, min=90, max=320, w=3, cd=3500, part="loom")),
               ("web", "Veil Web", 12, 800, 200, 700, dict(kind="marks", n=3, nRage=2, r=22, spread=[30, 80], status=["stun", 900], min=80, max=280, w=3, part="spinnerets", color="#bff8ff")),
               ("threadline", "Threadline", 26, 850, 350, 700, dict(kind="beam", len=300, width=12, track=0.7, min=100, max=320, w=3, part="eyes", color="#bff8ff")),
               ("pulse", "Veil Pulse", 18, 900, 600, 800, dict(kind="nova", r=150, band=16, max=120, w=2, cd=6000))],
        tip="A cluster of eyes on its head, scissor forelegs in front, a phase loom floating over its back and spinnerets behind. The loom hides its veil sac.",
        rage="Its loom spins faster. More webs, more phase steps.",
        mats=dict(hide=("null_silk", "Null Silk", "Thread spun from somewhere else. It weighs nothing on one side."),
                  eyes=("null_eye", "Null Eye", "One eye from the cluster. It sees a step to the left of here."),
                  forelegs=("scissor_blade", "Scissor Blade", "A foreleg edge as thin as paper and harder than steel."),
                  loom=("phase_thread", "Phase Thread", "Thread from the loom halo. It passes through your glove if you let it."),
                  spinnerets=("veil_spinneret", "Veil Spinneret", "A spinneret gland. Webs from it hold for a few seconds, then fade."),
                  organ=("veil_sac", "Veil Sac", "The organ that folds the Nullweaver out of the world. Handle with clamps."),
                  capture=("woven_specimen", "Woven Specimen", "Live veil tissue from a contained Nullweaver. Capture only.")),
        weapon=("nullweave_caster", "Nullweave Caster", "bio_caster", 50, "very_rare", "brood_caster", "#b06aff",
                {"brood_caster": 1, "phase_thread": 3, "scissor_blade": 2, "null_eye": 2, "veil_sac": 1}, 5200,
                "A caster strung with phase thread. Its shots fold a little through the air."),
        armor=("nullweave_hood", "Nullweave Hood", "head", "rare", {"defense": 22, "statusGuard": True}, "spore",
               {"null_silk": 5, "veil_spinneret": 2, "null_eye": 1}, 2600,
               "A hood of null silk. Every status on you wears off twice as fast."),
        notes=["Veilborn weaver from the deep Ghost Rail. It steps out of the world and back in behind you.",
               "When it fades, a ring marks where it will reappear: get out of that ring, not away from where it was.",
               "Veil Web pins you in place for a moment. Roll clear of the marked circles.",
               "Break the eyes to stop the threadline, the loom to stop the phase step, the spinnerets to end the webs. Cut the forelegs to stop the scissor.",
               "Heat hurts it more; arc less. Shock traps hold it. It retreats once, near half health."],
        size=1.3,
    ),
    dict(
        id="railreaper", pfx="rr", name="Railreaper", faction="Synthera", cls="large", tier=5, hp=3600, defense=20, speed=50,
        elements={"arc": 0.5, "thermal": 1.25}, traps=["gravity_snare"], foot=(80, 20), keep=60, retreat=[0.6, 0.3],
        muzzle=[40, -54], warnY=-80, blood="#7ff8ea",
        parts=[("scythes", "Reaper Scythes", 340, "partBreak", 1.2, ["reap"], {}),
               ("railspine", "Rail Spine", 380, "partBreak", 0.9, ["railshot"], {}),
               ("wheels", "Drive Wheels", 320, "partBreak", 0.9, ["derail"], {"toppleMs": 2400}),
               ("lamp", "Headlamp", 220, "partBreak", 1.3, ["sparkline"], {})],
        weak=("reactor", "Rail Reactor", "railspine", 1.5),
        moves=[("reap", "Reap", 24, 650, 220, 650, dict(kind="wedge", r=76, half=0.75, lunge=60, max=85, w=4, part="scythes")),
               ("railshot", "Rail Shot", 34, 1000, 300, 900, dict(kind="beam", len=420, width=10, track=0.8, min=120, max=440, w=3, cd=3000, part="railspine", color="#7ff8ea")),
               ("derail", "Derail", 30, 950, 800, 1000, dict(kind="charge", len=280, width=22, daze=True, min=110, max=320, w=3, cd=5000, part="wheels", dust="#7a8090")),
               ("sparkline", "Spark Line", 18, 800, 700, 700, dict(kind="trail", len=260, n=7, r=18, min=80, max=300, w=2, part="lamp", color="#7ff8ea")),
               ("brake", "Steam Brake", 22, 750, 250, 800, dict(kind="ring", r=80, max=80, w=2, jump=False))],
        tip="Scythes at the head, a headlamp under them, a rail spine down its back and drive wheels below. The spine hides its rail reactor.",
        rage="Its rail spine screams. Longer charges, faster shots.",
        mats=dict(hide=("rail_plating", "Rail Plating", "Carapace grown round a carriage plate. The rivets are part of it now."),
                  scythes=("reaper_scythe", "Reaper Scythe", "A blade arm with a rail-steel edge."),
                  railspine=("rail_coil", "Rail Coil", "A coil from the spine gun. It hums when you hold it."),
                  wheels=("drive_gear", "Drive Gear", "A wheel hub with tendons for spokes."),
                  lamp=("headlamp_lens", "Headlamp Lens", "The Railreaper's headlamp. It still blinks a signal nobody sends."),
                  organ=("rail_reactor", "Rail Reactor", "The reactor that powers its spine. Rare and very warm."),
                  capture=("live_rail_nerve", "Live Rail Nerve", "Nerve cable from a contained Railreaper. Capture only.")),
        weapon=("railreaper_cannon", "Railreaper Cannon", "rail_rifle", 54, "very_rare", "cinder_rifle", "#7ff8ea",
                {"cinder_rifle": 1, "rail_coil": 3, "reaper_scythe": 2, "drive_gear": 2, "rail_reactor": 1}, 6000,
                "A rail rifle built round a Railreaper coil. The recoil is a train going past."),
        armor=("reaper_plate", "Reaper Plate", "body", "very_rare", {"defense": 48, "maxHp": 30}, "iron",
               {"rail_plating": 8, "drive_gear": 2, "reaper_scythe": 1}, 3600,
               "Rail plating over a sprung frame. +30 max HP."),
        notes=["Synthera grown through a Ghost Rail train. It runs on the old lines and shoots along them.",
               "Rail Shot tracks you while it charges, then locks. Sidestep when the line turns white.",
               "Derail runs straight. Put a wall behind you and it stuns itself.",
               "Break the spine to end the rail shot, the wheels to stop Derail (it topples), the headlamp to stop the spark line. Break the scythes to end the reap.",
               "Heat hurts it more; arc barely scratches it. Gravity snares hold it. It retreats twice."],
        size=1.7,
    ),
    dict(
        id="mawdrone", pfx="md", name="Mawdrone", faction="Synthera", cls="medium", tier=4, hp=2700, defense=12, speed=62,
        elements={"arc": 1.5, "thermal": 1.0}, traps=["shock_trap"], foot=(40, 16), keep=70, retreat=[0.4],
        muzzle=[24, -40], warnY=-90, blood="#9dff5c", hover=18,
        parts=[("maw", "Grinder Maw", 260, "partBreak", 1.2, ["bite"], {}),
               ("eyes", "Sensor Array", 220, "partBreak", 1.3, ["spray"], {}),
               ("rotors", "Rotor Discs", 280, "partBreak", 0.9, ["dive"], {"breakSlow": 0.8}),
               ("pods", "Drone Pods", 300, "partBreak", 0.9, ["swarm"], {})],
        weak=("core", "Hive Core", "pods", 1.5),
        moves=[("bite", "Grinder Bite", 20, 550, 200, 600, dict(kind="wedge", r=60, half=0.6, lunge=80, max=70, w=4, part="maw")),
               ("swarm", "Drone Swarm", 10, 800, 200, 900, dict(kind="homing", n=3, nRage=2, speed=85, turn=1.8, life=4200, r=8, min=60, max=320, w=3, cd=4500, part="pods", color="#9dff5c")),
               ("dive", "Strafing Dive", 24, 800, 650, 800, dict(kind="charge", len=240, width=18, min=100, max=300, w=3, cd=4000, part="rotors", dust="#3e4650")),
               ("spray", "Acid Spray", 12, 750, 200, 700, dict(kind="marks", n=3, nRage=2, r=20, status=["corrode", 5000], min=80, max=260, w=3, part="eyes", color="#9dff5c"))],
        tip="A grinder maw at the front, sensor eyes on top, rotor discs on its sides and drone pods hanging below. The pods hide its hive core.",
        rage="Its pods split open. More drones, more acid.",
        mats=dict(hide=("drone_shell", "Drone Shell", "Chitin plate with a Helix part number grown into it."),
                  maw=("grinder_fang", "Grinder Fang", "A tooth from the grinder maw, set in a steel socket."),
                  eyes=("sensor_lens", "Sensor Lens", "A compound lens that still tracks movement."),
                  rotors=("rotor_disc", "Rotor Disc", "A living rotor. The edge is sharp."),
                  pods=("drone_pod", "Drone Pod", "An empty drone pod. Something hatched here."),
                  organ=("hive_core", "Hive Core", "The core that steers its drones. Rare."),
                  capture=("live_drone_larva", "Live Drone Larva", "A drone larva from a contained Mawdrone. Capture only.")),
        weapon=("swarm_razors", "Swarm Razors", "twin_razors", 52, "very_rare", "rift_razors", "#9dff5c",
                {"rift_razors": 1, "grinder_fang": 3, "drone_pod": 2, "sensor_lens": 2, "hive_core": 1}, 5400,
                "Twin razors edged with grinder fangs. They whine like rotors."),
        armor=("sensor_visor", "Sensor Visor", "head", "rare", {"defense": 22, "revealCloak": True}, "stalker",
               {"drone_shell": 5, "sensor_lens": 2, "rotor_disc": 1}, 2600,
               "A visor of sensor lenses. Cloaked aliens show up in it."),
        notes=["Synthera drone carrier from Skygrave Port. Helix built it to guard freight.",
               "Its drones home in slowly. Turn sharply or roll as they arrive; they cannot turn fast.",
               "Acid Spray corrodes you: you take more damage until it wears off.",
               "Break the pods to stop the drones, the rotors to stop the dive (it slows), the eyes to stop the spray. Break the maw to end the bite.",
               "Arc hurts it more. Shock traps hold it. It retreats once."],
        size=1.85,
    ),
    dict(
        id="voidmanta", pfx="vm", name="Voidmanta", faction="Veilborn", cls="large", tier=5, hp=3300, defense=14, speed=56,
        elements={"arc": 0.75, "thermal": 1.5}, traps=["shock_trap"], foot=(60, 18), keep=60, retreat=[0.5],
        muzzle=[34, -36], warnY=-84, blood="#bff8ff", hover=20,
        parts=[("wings", "Gravity Wings", 340, "partBreak", 0.9, ["glide"], {}),
               ("tail", "Void Tail", 260, "partSever", 1.0, ["lash"], {}),
               ("gland", "Gravity Gland", 300, "partBreak", 1.2, ["well"], {}),
               ("crest", "Void Crest", 240, "partBreak", 1.2, ["voidrain"], {})],
        weak=("heart", "Null Heart", "gland", 1.6),
        moves=[("lash", "Tail Lash", 20, 650, 240, 700, dict(kind="ring", r=80, max=85, w=3, part="tail", jump=False)),
               ("glide", "Void Glide", 26, 850, 700, 800, dict(kind="charge", len=260, width=24, min=100, max=300, w=3, cd=4000, part="wings", dust="#6a5ab0")),
               ("well", "Gravity Well", 28, 950, 1500, 900, dict(kind="pull", reach=230, pull=85, hit=70, min=50, max=240, w=3, cd=5500, part="gland")),
               ("voidrain", "Void Rain", 14, 800, 200, 700, dict(kind="marks", n=4, nRage=2, r=22, spread=[30, 100], min=80, max=300, w=3, part="crest", color="#b06aff")),
               ("wave", "Gravity Wave", 20, 900, 700, 800, dict(kind="nova", r=170, band=18, max=140, w=2, cd=6000))],
        tip="Wide gravity wings, a long tail, a crest on top and a glowing gland underneath. The gland hides its null heart.",
        rage="Gravity bends round it. Stronger wells and heavier rain.",
        mats=dict(hide=("void_membrane", "Void Membrane", "Wing membrane that drifts upward when you let go of it."),
                  wings=("gravity_wing", "Gravity Wing", "A wing spar that weighs more on one end than the other, and the end changes."),
                  tail=("void_stinger", "Void Stinger", "The barb at the end of the Voidmanta's tail."),
                  gland=("gravity_gland", "Gravity Gland", "The gland that drives its well. It pulls dust into a ring."),
                  crest=("void_crest", "Void Crest", "A crest of violet horn. Rain falls toward it."),
                  organ=("null_heart", "Null Heart", "Its heart beats backwards. Rare."),
                  capture=("living_void_ink", "Living Void Ink", "Ink from a contained Voidmanta. It writes in two places. Capture only.")),
        weapon=("gravity_lance", "Gravity Lance", "mag_lance", 56, "very_rare", "guild_lance", "#b06aff",
                {"lodestone_lance": 1, "gravity_wing": 3, "gravity_gland": 2, "void_crest": 2, "null_heart": 1}, 6400,
                "A lance with a gravity gland in the haft. The point always feels downhill."),
        armor=("voidwing_mantle", "Voidwing Mantle", "body", "very_rare", {"defense": 44, "maxHp": 25, "pullResist": True}, "glass",
               {"void_membrane": 8, "gravity_wing": 2, "void_stinger": 1}, 3400,
               "A mantle of wing membrane. Gravity pulls drag you half as far. +25 max HP."),
        notes=["Veilborn ray that swims through Skygrave's dead gravity field.",
               "Gravity Well pulls you in, then crushes. Run straight out or roll to slip it.",
               "Gravity Wave is a ring that grows from it. Roll through the ring as it reaches you.",
               "Break the gland to end the well, the wings to stop the glide, the crest to stop the void rain. Cut the tail to stop the lash.",
               "Heat hurts it more; arc less. Shock traps hold it. It retreats once."],
        size=2.2,
    ),
    dict(
        id="crown_wyrm_9", pfx="cw", name="Crown Wyrm-9", faction="Broodkin", cls="apex", tier=6, hp=5200, defense=22, speed=52,
        elements={"arc": 1.0, "thermal": 0.75}, traps=["gravity_snare"], foot=(80, 24), keep=70, retreat=[],
        muzzle=[70, -86], warnY=-140, blood="#ffb03b", phases=[0.66, 0.33],
        phaseText=["It rises on its coils and the crown wakes: brood rain and royal decrees.",
                   "Its crown splits the air. It fires the Sovereign Beam."],
        parts=[("crown", "Sovereign Crown", 420, "partBreak", 1.0, ["decree"], {}),
               ("jaws", "Plasma Jaws", 380, "partBreak", 1.2, ["breath"], {}),
               ("fins", "Brood Fins", 360, "partBreak", 0.9, ["dive"], {}),
               ("tail", "Crown Tail", 340, "partSever", 0.9, ["coil"], {})],
        weak=("cortex", "Sovereign Cortex", "crown", 1.6),
        moves=[("bite", "Crown Bite", 26, 600, 220, 650, dict(kind="wedge", r=80, half=0.6, lunge=70, max=90, w=4)),
               ("breath", "Plasma Breath", 30, 950, 500, 900, dict(kind="wedge", r=170, half=0.35, lunge=0, status=["burn", 4000], min=60, max=190, w=3, cd=3500, part="jaws")),
               ("coil", "Coil Crush", 28, 800, 260, 850, dict(kind="ring", r=96, max=95, w=3, part="tail")),
               ("dive", "Sovereign Dive", 32, 900, 750, 950, dict(kind="charge", len=300, width=26, daze=True, min=110, max=340, w=3, cd=4500, part="fins", dust="#7a3a2a")),
               ("broodrain", "Brood Rain", 16, 850, 200, 800, dict(kind="marks", n=4, nRage=2, r=22, phase=1, min=80, max=320, w=3, color="#ffb03b")),
               ("decree", "Royal Decree", 24, 1000, 800, 900, dict(kind="nova", r=190, band=18, phase=1, w=3, cd=6000, part="crown")),
               ("sunder", "Sovereign Beam", 36, 1100, 400, 1000, dict(kind="beam", len=440, width=14, track=0.75, phase=2, min=100, max=460, w=3, cd=4000, color="#ff4fd8"))],
        tip="A crown of horn on its head, plasma jaws below it, brood fins along its back and a spiked tail. The crown hides the sovereign cortex. It fights in three phases.",
        rage="The wyrm's blood boils. Everything comes faster.",
        mats=dict(hide=("wyrm_scale", "Wyrm Scale", "A scale from the oldest Broodkin line on record."),
                  crown=("crown_horn", "Crown Horn", "A horn from the Sovereign Crown. Other Broodkin will not touch it."),
                  jaws=("plasma_jaw", "Plasma Jaw", "A jaw plate scorched blue by its own breath."),
                  fins=("brood_fin", "Brood Fin", "A dorsal fin threaded with brood veins."),
                  tail=("crown_tail", "Crown Tail Spike", "The spike from the end of the wyrm's tail."),
                  organ=("sovereign_cortex", "Sovereign Cortex", "The mind behind the crown. Apex organ."),
                  capture=("royal_brood_sample", "Royal Brood Sample", "Living tissue from a contained Crown Wyrm-9. Capture only.")),
        weapon=("sovereign_wyrmblade", "Sovereign Wyrmblade", "mono_blade", 64, "legendary", "phase", "#ffb03b",
                {"hex_phase_blade": 1, "crown_horn": 5, "plasma_jaw": 3, "sovereign_cortex": 1, "apex_catalyst": 1}, 30000,
                "A mono blade forged round a crown horn. Broodkin flinch from it.", 1.2),
        armor=("wyrmcrown_helm", "Wyrmcrown Helm", "head", "legendary", {"defense": 32, "maxHp": 20, "burnResist": True}, "prism",
               {"wyrm_scale": 8, "crown_horn": 2, "plasma_jaw": 2}, 9000,
               "A helm cut from crown horn. Fire cannot catch on you. +20 max HP."),
        notes=["Broodkin apex from the Skygrave shipment. Helix calls it the ninth Crown Wyrm; nobody has seen the other eight.",
               "Phase one: bite, plasma breath, coil and dive. At two-thirds health it rises: brood rain and the Royal Decree ring.",
               "At one third its crown splits the air: the Sovereign Beam tracks you, then locks. Sidestep on white.",
               "Break the jaws to end the breath, the fins to stop the dive, the crown to end the decree. Cut the tail to stop the coil. The crown hides its cortex.",
               "Heat hurts it less. Gravity snares hold it. It does not retreat."],
        size=1.4,
    ),
    dict(
        id="neurotyrant", pfx="nt", name="Neurotyrant", faction="Veilborn", cls="large", tier=5, hp=3800, defense=16, speed=54,
        elements={"arc": 1.5, "thermal": 0.75}, traps=["shock_trap"], foot=(46, 16), keep=70, retreat=[0.5],
        muzzle=[28, -46], warnY=-96, blood="#ff4fd8", hover=12,
        parts=[("lobes", "Psionic Lobes", 360, "partBreak", 1.0, ["psiwave"], {}),
               ("eye", "Mind Eye", 260, "partBreak", 1.3, ["mindlance"], {}),
               ("tendrils", "Tendrils", 300, "partSever", 1.0, ["lash"], {}),
               ("spine", "Neural Spine", 280, "partBreak", 0.9, ["psiorbs"], {})],
        weak=("knot", "Synapse Knot", "lobes", 1.6),
        moves=[("lash", "Tendril Lash", 22, 600, 220, 650, dict(kind="wedge", r=66, half=0.75, lunge=50, max=75, w=4, part="tendrils")),
               ("mindlance", "Mind Lance", 26, 900, 300, 800, dict(kind="beam", len=320, width=12, status=["stun", 1100], min=90, max=340, w=3, cd=3000, part="eye", color="#ff4fd8")),
               ("psiorbs", "Psi Orbs", 14, 800, 200, 800, dict(kind="homing", n=3, nRage=2, speed=80, turn=1.5, life=4500, min=60, max=340, w=3, cd=4500, part="spine", color="#bff8ff")),
               ("psiwave", "Psi Wave", 22, 950, 700, 850, dict(kind="nova", r=170, band=16, status=["stun", 700], max=140, w=2, cd=6000, part="lobes")),
               ("shift", "Mind Shift", 24, 700, 220, 800, dict(kind="blink", dist=48, r=66, half=0.9, min=100, max=320, w=2, cd=4000))],
        tip="Psionic lobes on top, one mind eye in front, tendrils hanging below and a neural spine behind. The lobes hide its synapse knot.",
        rage="Its lobes flare. Psi orbs multiply.",
        mats=dict(hide=("neural_tissue", "Neural Tissue", "Grey tissue that remembers being touched."),
                  lobes=("psi_lobe", "Psi Lobe", "A lobe from its crown of brains. You hear it think."),
                  eye=("mind_eye", "Mind Eye", "The eye it looks into you with. Keep it covered."),
                  tendrils=("neural_tendril", "Neural Tendril", "A tendril with nerve endings all the way down."),
                  spine=("neural_spine", "Neural Spine", "A vertebra wired with living cable."),
                  organ=("synapse_knot", "Synapse Knot", "Where its thoughts cross. Rare."),
                  capture=("bottled_thought", "Bottled Thought", "Neural fluid from a contained Neurotyrant. Capture only.")),
        weapon=("mindlance_rifle", "Mindlance Rifle", "rail_rifle", 58, "very_rare", "wraith_rifle", "#ff4fd8",
                {"railreaper_cannon": 1, "psi_lobe": 3, "mind_eye": 2, "neural_tendril": 2, "synapse_knot": 1}, 7200,
                "A rail rifle with a mind eye in the scope. It leads the target for you."),
        armor=("synapse_hood", "Synapse Hood", "head", "very_rare", {"defense": 26, "stunResist": True}, "stalker",
               {"neural_tissue": 6, "neural_spine": 2, "psi_lobe": 1}, 3400,
               "A hood lined with neural tissue that takes the hit for you. Stuns cannot hold you."),
        notes=["Veilborn mind from the Cradle's neural network. Helix tried to make it think for them.",
               "Mind Lance stuns. Sidestep the line before it fires; the Synapse Hood stops the stun.",
               "Psi orbs home in slowly. Turn hard and they overshoot.",
               "Break the eye to end the lance, the lobes to end the psi wave, the spine to stop the orbs. Cut the tendrils to end the lash.",
               "Arc hurts it more; heat less. Shock traps hold it. It retreats once."],
        size=1.6,
    ),
    dict(
        id="synapse_colossus", pfx="sc", name="Synapse Colossus", faction="Synthera", cls="apex", tier=6, hp=5600, defense=24, speed=40,
        elements={"arc": 0.5, "thermal": 1.25}, traps=["gravity_snare"], foot=(60, 22), keep=66, retreat=[],
        shell={"part": "vents", "mult": 0.5}, muzzle=[4, -96], warnY=-130, blood="#9dff5c", phases=[0.6, 0.3],
        phaseText=["Its spine coils light up: discharge beams and ground faults.",
                   "The reactor goes critical. Roll through the Meltdown rings."],
        parts=[("arms", "Piston Arms", 420, "partBreak", 1.2, ["slam"], {}),
               ("vents", "Reactor Vents", 380, "partBreak", 0.9, ["fallout"], {}),
               ("coils", "Spine Coils", 360, "partBreak", 1.0, ["discharge"], {}),
               ("legs", "Colossus Legs", 400, "partBreak", 0.8, ["march"], {"toppleMs": 3000})],
        weak=("reactor", "Exposed Reactor", "vents", 1.6),
        moves=[("sweep", "Arm Sweep", 26, 650, 240, 700, dict(kind="wedge", r=84, half=0.8, lunge=40, max=90, w=4)),
               ("slam", "Piston Slam", 30, 850, 250, 900, dict(kind="ring", r=90, max=90, w=3, part="arms")),
               ("fallout", "Fallout", 16, 850, 200, 800, dict(kind="marks", n=4, nRage=2, r=22, status=["burn", 3500], min=80, max=320, w=3, part="vents", color="#ffb03b")),
               ("march", "Reactor March", 30, 950, 850, 1000, dict(kind="charge", len=260, width=24, daze=True, min=110, max=320, w=3, cd=5000, part="legs", dust="#4a5560")),
               ("discharge", "Discharge", 34, 1000, 350, 900, dict(kind="beam", len=400, width=14, track=0.75, phase=1, min=100, max=420, w=3, cd=3500, part="coils", color="#9dff5c")),
               ("fault", "Ground Fault", 22, 850, 700, 800, dict(kind="trail", len=300, n=8, r=20, phase=1, min=80, max=320, w=2, color="#9dff5c")),
               ("meltdown", "Meltdown", 28, 1100, 900, 1000, dict(kind="nova", r=200, band=20, phase=2, w=3, cd=6500))],
        tip="Piston arms, reactor vents on its back, coils on its spine, legs like towers. The vents turn half of every body hit and hide the reactor. It fights in three phases.",
        rage="Its reactor redlines. Everything hits harder.",
        mats=dict(hide=("reactor_plate", "Reactor Plate", "Armor plate grown over shielding. It reads warm on a counter."),
                  arms=("piston_core", "Piston Core", "The piston from an arm. It still twitches."),
                  vents=("vent_grille", "Vent Grille", "A vent grille that breathes."),
                  coils=("spine_coil", "Spine Coil", "A coil from its spine. It arcs to your fingers."),
                  legs=("colossus_strut", "Colossus Strut", "A leg strut as thick as a lamppost."),
                  organ=("colossus_heart", "Colossus Heart", "The reactor heart of the Colossus. Apex organ."),
                  capture=("live_reactor_cell", "Live Reactor Cell", "A reactor cell from a contained Colossus. Capture only.")),
        weapon=("colossus_breaker", "Colossus Breaker", "impact_hammer", 66, "legendary", "siegebreaker", "#9dff5c",
                {"siegebreaker": 1, "reactor_plate": 6, "piston_core": 3, "colossus_heart": 1, "apex_catalyst": 1}, 35000,
                "A hammer with a reactor heart in the head. Every hit vents green fire."),
        armor=("colossus_carapace", "Colossus Carapace", "body", "legendary", {"defense": 60, "maxHp": 40, "steadfast": True}, "iron",
               {"reactor_plate": 8, "colossus_strut": 2, "vent_grille": 2}, 9500,
               "Reactor plate on a strut frame. Heavy armor: hits no longer knock you back. +40 max HP."),
        notes=["Synthera apex from the Cradle: Helix's machine half of the mind they were building.",
               "Phase one: sweep, slam, fallout and march. At 60% the coils wake: discharge beams and ground faults.",
               "At 30% the reactor goes critical: Meltdown rings grow from it. Roll through the ring as it reaches you.",
               "The vents turn half of every body hit; break them to expose the reactor. Break the legs to topple it and end the march.",
               "Heat hurts it more; arc barely. Gravity snares hold it. It does not retreat."],
        size=1.6,
    ),
    dict(
        id="broodmother", pfx="bm", name="Broodmother", faction="Broodkin", cls="apex", tier=6, hp=6200, defense=20, speed=46,
        elements={"arc": 1.25, "thermal": 1.25}, traps=["gravity_snare"], foot=(74, 24), keep=64, retreat=[],
        muzzle=[56, -50], warnY=-110, blood="#ffb03b", phases=[0.75, 0.5, 0.25],
        phaseText=["The egg chambers split. Acid rains from the brood.",
                   "She feeds. Devour drags you toward her mandibles.",
                   "The hive answers her cry. The floor erupts."],
        parts=[("eggsac", "Egg Chambers", 440, "partBreak", 0.9, ["brood", "acid"], {}),
               ("mandibles", "Royal Mandibles", 380, "partBreak", 1.2, ["bite"], {}),
               ("crown", "Hive Crown", 360, "partBreak", 1.1, ["primordial"], {}),
               ("talons", "Royal Talons", 400, "partSever", 1.0, ["skitter"], {})],
        weak=("heart", "Primordial Heart", "eggsac", 1.6),
        moves=[("bite", "Royal Bite", 28, 600, 220, 650, dict(kind="wedge", r=80, half=0.65, lunge=60, max=90, w=4, part="mandibles")),
               ("quake", "Hive Quake", 26, 800, 250, 850, dict(kind="ring", r=92, max=95, w=3)),
               ("brood", "Brood Swarm", 12, 850, 200, 900, dict(kind="homing", n=3, nRage=2, speed=80, turn=1.7, life=4500, min=60, max=340, w=3, cd=4500, part="eggsac", color="#ffb03b")),
               ("acid", "Acid Rain", 14, 800, 200, 750, dict(kind="marks", n=4, nRage=2, r=22, status=["corrode", 5000], phase=1, min=80, max=300, w=3, part="eggsac", color="#9dff5c")),
               ("skitter", "Skitter Charge", 30, 900, 750, 950, dict(kind="charge", len=280, width=24, min=110, max=320, w=3, cd=4500, part="talons", dust="#5a2a22")),
               ("devour", "Devour", 32, 950, 1400, 900, dict(kind="pull", reach=230, pull=85, hit=72, phase=2, min=50, max=240, w=3, cd=6000, part="mandibles")),
               ("primordial", "Primordial Cry", 26, 1100, 900, 1000, dict(kind="nova", r=200, band=20, status=["stun", 800], phase=2, w=3, cd=6500, part="crown")),
               ("eruption", "Hive Eruption", 24, 900, 700, 800, dict(kind="trail", len=300, n=8, r=22, phase=3, min=80, max=320, w=3, color="#ffb03b"))],
        tip="Egg chambers behind, royal mandibles in front, a hive crown on her head and royal talons on her forelegs. The chambers hide her primordial heart. She fights in four phases.",
        rage="The Broodmother screams. Every brood in the Cradle hears it.",
        mats=dict(hide=("hive_membrane", "Hive Membrane", "Membrane from the Broodmother's chambers. Warm and slow to tear."),
                  eggsac=("brood_egg", "Brood Egg", "An unhatched egg. Sera wants it frozen yesterday."),
                  mandibles=("royal_mandible", "Royal Mandible", "A mandible longer than your arm."),
                  crown=("hive_crown_shard", "Hive Crown Shard", "A shard of the crown that calls the hive."),
                  talons=("royal_talon", "Royal Talon", "A talon from her foreleg. It cuts glass by touching it."),
                  organ=("primordial_heart", "Primordial Heart", "The first heart. Every Broodkin heart is a copy of it. Apex organ."),
                  capture=("primordial_larva", "Primordial Larva", "A larva from a contained Broodmother. Capture only.")),
        weapon=("primordial_talons", "Primordial Talons", "twin_razors", 66, "legendary", "rift_razors", "#ff4fd8",
                {"swarm_razors": 1, "royal_talon": 6, "hive_membrane": 4, "primordial_heart": 1, "apex_catalyst": 1}, 38000,
                "Twin razors made from her talons. They cut the way she did."),
        armor=("broodqueen_greaves", "Broodqueen Greaves", "legs", "legendary", {"defense": 34, "maxHp": 25, "corrosionResist": True}, "mire",
               {"hive_membrane": 8, "royal_talon": 2, "brood_egg": 1}, 9000,
               "Greaves sealed in hive membrane. Acid cannot corrode you. +25 max HP."),
        notes=["Broodkin apex at the heart of the Cradle. Every Broodkin in the city is her line.",
               "Four phases. At 75% acid rain starts. At 50% she devours: run out of the pull. At 25% the floor erupts toward you.",
               "Primordial Cry is a growing ring that stuns. Roll through it as it reaches you.",
               "Break the egg chambers to end the brood and the acid, the crown to end the cry, the mandibles to end the bite. Cut the talons to stop the skitter.",
               "Arc and heat both hurt. Gravity snares hold her. She does not retreat."],
        size=1.95,
    ),
]

FOOT_SCALE = {}


def build_species(sp):
    lay = LAYOUT[sp["id"]]
    parts = []
    for pid, pname, hp, kind, mult, dis, extra in sp["parts"]:
        p = {"id": pid, "name": pname, "maxHp": hp, "breakKind": kind, "mainHpMultiplier": mult,
             "onBreakDisableMoves": dis, "rewardTableId": f"{sp['pfx']}_{pid}_{'sever' if kind == 'partSever' else 'break'}",
             "region": lay["parts"][pid]["region"]}
        p.update(extra)
        parts.append(p)
    wid, wname, by, wmult = sp["weak"]
    br = lay["parts"][by]["region"]
    bod = lay["bodyRegion"]
    weak = [{"id": wid, "name": wname, "exposedBy": by, "zoneMult": wmult,
             "region": {"x": round(br["x"] * 0.6 + bod["x"] * 0.4), "y": round(br["y"] * 0.6 + bod["y"] * 0.4), "r": 10}}]
    moves, kmoves = {}, {}
    for mid, mname, dmg, tel, act, rec, kit in sp["moves"]:
        moves[mid] = {"id": mid, "name": mname, "damage": dmg, "telegraphMs": tel, "activeMs": act, "recoverMs": rec}
        kmoves[mid] = kit
    kit = {"art": lay["art"], "origin": lay["origin"], "muzzle": sp["muzzle"], "warnY": sp["warnY"], "blood": sp["blood"],
           "parts": {pid: {"at": lay["parts"][pid]["at"], "back": lay["parts"][pid]["back"]} for pid in lay["parts"]},
           "moves": kmoves, "reveal": 120}
    for k in ("phases", "phaseText", "hover"):
        if k in sp:
            kit[k] = sp[k]
    if "shell" in sp:
        kit["armor"] = sp["shell"]
    if sp["cls"] == "apex":
        kit["shadow"] = 1.3
        kit["staggerMs"] = 1300
    d = {"id": sp["id"], "elements": sp["elements"], "captureTraps": sp["traps"], "species": sp["name"], "faction": sp["faction"],
         "variant": "normal", "maxHp": sp["hp"], "speed": sp["speed"], "phaseTwoAt": 0.5, "bodyRegion": bod,
         "defense": sp["defense"], "parts": parts, "weakZones": weak, "retreatAt": sp["retreat"], "tier": sp["tier"],
         "classification": sp["cls"], "footprint": {"w": sp["foot"][0], "h": sp["foot"][1]}, "keepDistance": sp["keep"],
         "partsTip": sp["tip"], "enrageText": sp["rage"], "moves": moves, "sizeScale": sp["size"], "kit": kit}
    A[sp["id"]] = d

    # Items.
    m = sp["mats"]
    hide = m["hide"]
    item(hide[0], hide[1], "material", "common", 24 + sp["tier"] * 2, hide[2])
    part_mat = {}
    for pid, *_ in sp["parts"]:
        mid, mname, mdesc = m[pid]
        item(mid, mname, "material", "uncommon", 60 + sp["tier"] * 8, mdesc)
        part_mat[pid] = mid
    org = m["organ"]
    item(org[0], org[1], "material", "rare", 300 + sp["tier"] * 40, org[2])
    cap = m["capture"]
    item(cap[0], cap[1], "material", "rare", 180 + sp["tier"] * 20, cap[2])

    # Reward tables.
    apex = sp["cls"] == "apex"
    pfx = sp["pfx"]
    credits = {4: 1600, 5: 2100, 6: 3200}[sp["tier"]]
    first_mat = part_mat[sp["parts"][0][0]]
    comp = [roll(hide[0], 1, 4), roll(first_mat, 0.4, 1, bonus=True), roll(org[0], 0.08 if apex else 0.05, 1, bonus=True)]
    if apex:
        comp.append(roll("apex_catalyst", 0.12, 1, bonus=True))
    table(f"{pfx}_completion", "completion", "Contract completion", credits, comp)
    table(f"{pfx}_elimination", "elimination", "Elimination carve", 0, [roll(hide[0], 1, 2), roll(part_mat[sp["parts"][1][0]], 0.25, 1, bonus=True)])
    table(f"{pfx}_capture", "capture", "Capture", 0, [roll(cap[0], 1, 1), roll(part_mat[sp["parts"][2][0]], 0.35, 1, bonus=True)])
    for pid, pname, hp, kind, *_ in sp["parts"]:
        verb = "severed" if kind == "partSever" else "broken"
        table(f"{pfx}_{pid}_{'sever' if kind == 'partSever' else 'break'}", f"{kind}:{pid}", f"{pname} {verb}", 180 + sp["tier"] * 20,
              [roll(part_mat[pid], 1, 2), roll(org[0], 0.12 if apex else 0.09, 1, bonus=True)])
    nd = [roll(hide[0], 1, 2)]
    if apex:
        nd.append(roll("apex_catalyst", 0.3, 1, bonus=True))
    table(f"{pfx}_no_downs", "optional:noDowns", "No incapacitations", 240 + sp["tier"] * 20, nd)

    # Exchange and research.
    for pid in part_mat:
        NEW_EXCHANGE.append({"species": sp["id"], "itemId": part_mat[pid], "src": 3, "rl": 3})
    NEW_EXCHANGE.append({"species": sp["id"], "itemId": org[0], "src": 10 if apex else 8, "rl": 5, "organ": True})
    research["RESEARCH_NOTES"][sp["id"]] = [{"rl": i + 1, "text": t} for i, t in enumerate(sp["notes"])]

    # Gear.
    w = sp["weapon"]
    wid, wname, wcls, watk, wrar, wbase, wcol, wmats, wcred, wdesc = w[:10]
    stats = {"attack": watk}
    if len(w) > 10:
        stats["partDamageMult"] = w[10]
    gear(wid, wname, "weapon", wrar, stats, wid, wdesc, wcls)
    WEAPON_ART[wid] = [wbase, wcol]
    recipe(wid, wmats, wcred, f"{sp['name']} hunts")
    aid, aname, aslot, arar, astats, alook, amats, acred, adesc = sp["armor"]
    gear(aid, aname, aslot, arar, astats, alook, adesc)
    recipe(aid, amats, acred, f"{sp['name']} hunts")
    ICONS[hide[0]] = ["hide", sp["blood"]]
    kinds = ["shard", "claw", "plate", "coil"]
    for i, pid in enumerate(part_mat):
        ICONS[part_mat[pid]] = [kinds[i % 4], sp["blood"]]
    ICONS[org[0]] = ["organ", sp["blood"]]
    ICONS[cap[0]] = ["gland", "#3ff0ff"]
    return part_mat


WEAPON_ART, ICONS = {}, {}

# Remove what an earlier run added, then rebuild.
OURS = {sp["id"] for sp in SPECIES}
PREV = set(load("aliens.json")["ALIENS"].keys())


def bonuses_for(sid):
    a = A[sid]
    out = []
    for p in a["parts"]:
        verb = "Sever" if p["breakKind"] == "partSever" else "Break"
        out.append({"id": f"{p['breakKind']}:{p['id']}", "label": f"{verb} the {p['name'].lower()}"})
    out.append({"id": "optional:noDowns", "label": "No incapacitations"})
    return out


def tables_for(sid, pfx, comp=None, elim=None, nd=None):
    a = A[sid]
    base = a.get("baseId", sid)
    bp = BASE_PFX.get(base, pfx)
    t = [comp or f"{pfx}_completion", elim or f"{bp}_elimination", f"{bp}_capture"]
    for p in a["parts"]:
        t.append(p["rewardTableId"])
    t.append(nd or f"{pfx}_no_downs")
    return t


BASE_PFX = {}


def contract(id, title, zone, zone_name, sid, pfx, tier, hr, xp, unlock, lair, tracks, sites, briefing, intro,
             objective=None, story=False, cinematic=None, gate=None, comp=None, elim=None, nd=None, maxdowns=2):
    c = {"id": id, "title": title, "zoneId": zone, "zoneName": zone_name, "threatTier": tier, "recommendedHr": hr, "hrXp": xp,
         "targetAlienId": sid, "repeatable": not story}
    if story:
        c["story"] = True
        c["cinematic"] = cinematic
    c["unlockConditions"] = unlock
    if gate:
        c["gate"] = gate
    c["objective"] = objective or f"Eliminate the {A[sid]['species']}"
    c["bonuses"] = bonuses_for(sid)
    c["rewardTableIds"] = tables_for(sid, pfx, comp, elim, nd)
    c["briefing"] = briefing
    if not story:
        c["modifiers"] = ["storm", "frenzy", "lean", "rush"]
    c["maxDowns"] = 3 if story else maxdowns
    c["tracks"] = tracks
    c["trackSites"] = [{"area": a, "point": "clue"} for a in sites]
    c["lairSite"] = {"area": lair, "point": "den"}
    c["intro"] = intro
    NEW_CONTRACTS.append(c)
    added_contracts.add(id)


def main():
    global NEW_TABLES
    # Drop anything a previous run added.
    for sid in list(A.keys()):
        if sid in OURS or A[sid].get("baseId") in OURS or A[sid].get("addedBy") == "ch3_6":
            del A[sid]
    prev_added = set(items.get("CH3_6_ITEMS", []))
    for k in prev_added:
        I.pop(k, None)
    rewards["REWARD_TABLES"] = [t for t in rewards["REWARD_TABLES"] if t["id"] not in set(rewards.get("CH3_6_TABLES", []))]
    recipes["RECIPES"] = [r for r in recipes["RECIPES"] if r["id"] not in set(recipes.get("CH3_6_RECIPES", []))]
    contracts["CONTRACTS"] = [c for c in contracts["CONTRACTS"] if c["id"] not in set(contracts.get("CH3_6_CONTRACTS", []))]
    exchange["EXCHANGE"] = [e for e in exchange["EXCHANGE"] if not e.get("ch3_6")]

    for sp in SPECIES:
        BASE_PFX[sp["id"]] = sp["pfx"]
    BASE_PFX.update({"voltshrike": "vs", "mirebelcher": "mb", "guttermaw": "gm", "ironmaw": "im", "sporemother": "sm", "ashcrawler": "ac"})
    item("apex_catalyst", "Apex Catalyst", "material", "rare", 900,
         "A crystallised enzyme found only in apex aliens. Every legendary craft needs one.")
    ICONS["apex_catalyst"] = ["organ", "#ff4fd8"]
    for sp in SPECIES:
        build_species(sp)

    # ---------------- contracts ----------------
    S, G, K, C = "the_spill", "ghost_rail_line", "skygrave_port", "the_cradle"
    contract("GV-017", "Magnetic North", S, "The Spill", "gravemolt", "gv", 4, 9, 320, ["story.chapter_3.completed"], "gravemolt_pit",
             ["Every bolt in the refinery has been pulled out of the wall in the same direction.", "A crane hook bent toward the pit, still swinging."],
             ["refinery_interior", "magnet_crane_field"],
             "The Gravemolt in the Gravemolt Pit is back and hungry. It drags steel to it from fifty metres and crushes whatever comes with it. Its pull is a ring: when the ring appears, run straight out of it.",
             "Its pull is a ring. Run out of it, or roll.")
    contract("ST-301", "The Iron Hunger", S, "The Spill", "gravemolt", "gv", 4, 9, 420, ["story.ch3.finale_open"], "gravemolt_pit",
             ["Smelter ledgers torn out and pinned to the wall with a magnet. Someone wanted them found.", "A trench ploughed through the crane field toward the Gravemolt Pit."],
             ["refinery_interior", "magnet_crane_field"],
             "Helix has been feeding scrap to something in Gravemolt Pit and shipping out what it grows. Voss wants it stopped, and Kade wants to know what it is. It pulls metal, and your weapon is metal. Story mission: plays once; the Guild posts a repeatable contract afterwards.",
             "The pit is a magnet. So is the thing in it.", objective="Bring down the Gravemolt in the Gravemolt Pit", story=True, cinematic="ch3_gravemolt_reveal",
             comp="st3_completion")
    contract("NW-018", "Loose Threads", G, "Ghost Rail", "nullweaver", "nw", 4, 11, 400, ["region.ghost_rail.full_access"], "power_substation",
             ["Thread strung across the station turnstiles at neck height. It is not there when you look straight at it.", "Cable in the service tunnel cut clean, both ends cauterised."],
             ["entry_station", "service_tunnel"],
             "Maintenance crews on the Ghost Rail keep walking into webs that are not there. Something is weaving between here and somewhere else. When it fades out, watch the ring: that is where it comes back.",
             "It fades and comes back. Watch the ring.")
    contract("RR-019", "Last Train", G, "Ghost Rail", "railreaper", "rr", 5, 13, 480, ["story.chapter_4.completed"], "alien_nest",
             ["Platform 09's signal board shows a train arriving every night at 03:09. No train runs.", "Wheel ruts in the graveyard that end in a wall."],
             ["platform_09", "train_graveyard"],
             "The Railreaper still runs the old line. It shoots down the rails and charges along them. Stand in front of a wall when it charges, and sidestep its rail shot when the line turns white.",
             "Sidestep the rail shot on white. Make it hit a wall.")
    contract("ST-401", "Ghosts in the Machine", G, "Ghost Rail", "railreaper", "rr", 5, 13, 560, ["story.ch4.finale_open"], "alien_nest",
             ["A dead Helix courier on the platform, still holding a manifest for 'Line 9 retrieval'.", "The graveyard rails are warm, and they all point to the nest."],
             ["platform_09", "train_graveyard"],
             "The Listener says something in the Alien Nest is holding the Veil open, and it is wearing a train. Bring it down and the Ghost Rail goes quiet. Story mission: plays once; the Guild posts a repeatable contract afterwards.",
             "It runs on the rails. Get off them.", objective="Stop the Railreaper in the Alien Nest", story=True, cinematic="ch4_railreaper_reveal",
             comp="st4_completion")
    contract("MD-020", "Customs Hold", K, "Skygrave Port", "mawdrone", "md", 4, 14, 520, ["story.chapter_4.completed"], "docking_bays",
             ["Freight tags chewed through, all from one Helix shell company.", "A cloud of tiny drones over the customs scanner. They scatter when you get close."],
             ["cargo_customs", "zero_g_freight_hall"],
             "Something is guarding Helix freight in the Skygrave docks: a flying maw that launches drones. The drones home in slowly; turn hard and they miss.",
             "Its drones home in. Turn hard.")
    contract("VM-021", "Dead Weight", K, "Skygrave Port", "voidmanta", "vm", 5, 15, 560, ["story.chapter_4.completed"], "zero_g_freight_hall",
             ["Cargo stacked on the ceiling of the freight hall, perfectly balanced.", "A dock worker's boots, floating, two metres up."],
             ["docking_bays", "derelict_freighter"],
             "The Zero-G Freight Hall lost its gravity three weeks ago and nobody can say why. Something in there is eating it. When it pulls, run straight out of the ring.",
             "Gravity wells pull you in. Run out of the ring.")
    contract("ST-501", "Cargo of the Dead", K, "Skygrave Port", "crown_wyrm_9", "cw", 6, 17, 900, ["story.ch5.finale_open"], "wyrm_containment",
             ["Containment logs: Crown Wyrm-9, 'recovered lineage, do not wake'. The last line is a heartbeat graph that does not stop.", "Claw marks on the inside of a freight container. Big ones."],
             ["launch_control", "derelict_freighter"],
             "The classified shipment is awake. Crown Wyrm-9 is the oldest Broodkin line anyone has found, and Helix kept it in a freighter. It fights in three phases, and each one adds new attacks. Story mission: plays once; the Guild posts an apex replay afterwards.",
             "Apex. Three phases. Each adds new attacks.", objective="Bring down Crown Wyrm-9", story=True, cinematic="ch5_wyrm_reveal",
             comp="st5_completion")
    contract("CW-022", "The Ninth Crown", K, "Skygrave Port", "crown_wyrm_9", "cw", 6, 18, 1000, ["story.chapter_5.completed"], "wyrm_containment",
             ["Brood eggs in the cargo nets, each one marked with a crown.", "The containment ring is cracked again from the inside."],
             ["launch_control", "derelict_freighter"],
             "Skygrave has another crowned wyrm in containment, and it has woken up. Apex replay: three phases. Break the crown before the third.",
             "Apex replay. Break the crown before the third phase.", gate={"hr": 16, "rl": 1})
    contract("NT-023", "Thought Police", C, "The Cradle", "neurotyrant", "nt", 5, 19, 700, ["story.chapter_5.completed"], "neural_network",
             ["Guards at the checkpoint, standing perfectly still, eyes open, all facing the same wall.", "Server lights in the archive blinking in time with something breathing."],
             ["security_checkpoint", "genetic_archive"],
             "Helix wired a Veilborn mind into the Cradle's network. It now owns the network. Its Mind Lance stuns: sidestep before it fires.",
             "Its lance stuns. Sidestep the line.")
    contract("SC-024", "The Machine Half", C, "The Cradle", "synapse_colossus", "sc", 6, 21, 1000, ["story.chapter_5.completed"], "experiment_chambers",
             ["Footprints a metre deep in the archive floor, glowing faintly green.", "A test cell door folded outward like paper."],
             ["genetic_archive", "containment_breach"],
             "The Synapse Colossus is the machine half of the mind Helix is building in the Cradle. It is armored until its reactor vents are broken, and it fights in three phases.",
             "Apex. Break the vents to reach the reactor.")
    contract("ST-601", "The Cradle of Gods", C, "The Cradle", "broodmother", "bm", 6, 23, 1400, ["story.ch6.finale_open"], "primordial_chamber",
             ["Every brood trail in the Cradle runs to one door.", "The air in the breach tastes of the Veil, and something under the floor is singing."],
             ["containment_breach", "neural_network"],
             "The Broodmother is the hive half of Vale's god, and the Chorus is the rest. Bring her down before the three minds join. Four phases. Then the city has a choice to make, and so do you. Story mission: plays once.",
             "Apex. Four phases. End it.", objective="Bring down the Broodmother", story=True, cinematic="ch6_broodmother_reveal",
             comp="st6_completion")
    contract("BM-025", "Hive Heart", C, "The Cradle", "broodmother", "bm", 6, 24, 1300, ["story.chapter_6.completed"], "primordial_chamber",
             ["New eggs in the Primordial Chamber. The hive has a new queen.", "Brood trails again, all pointing to one door."],
             ["containment_breach", "neural_network"],
             "The Cradle grew a new Broodmother. Apex replay: four phases. Break the egg chambers early to stop the brood and the acid.",
             "Apex replay. Break the egg chambers early.", gate={"hr": 21, "rl": 1})

    # Story mission completions.
    table("st3_completion", "completion", "Chapter 3 complete", 2600, [roll("gravemolt_hide", 1, 5), roll("lodestone", 1, 1), roll("slag_plate", 1, 2)])
    table("st4_completion", "completion", "Chapter 4 complete", 3200, [roll("rail_plating", 1, 5), roll("rail_coil", 1, 1), roll("reaper_scythe", 1, 2)])
    table("st5_completion", "completion", "Chapter 5 complete", 4500, [roll("wyrm_scale", 1, 6), roll("crown_horn", 1, 1), roll("apex_catalyst", 1, 1)])
    table("st6_completion", "completion", "Chapter 6 complete", 6000, [roll("hive_membrane", 1, 6), roll("royal_talon", 1, 2), roll("apex_catalyst", 1, 1)])

    build_variants()
    build_story()

    # HR promotions for the new chapters (the spec's 11/16/21/26).
    promos = [p for p in ranks["PROMOTIONS"] if p["rank"] in (4, 7)]
    promos += [
        {"rank": 11, "flag": "promotion.hr11", "title": "Magnetic North", "contractId": "GV-017", "minParts": 2, "noDowns": False,
         "text": "Clear GV-017 and break at least two of the Gravemolt's parts."},
        {"rank": 16, "flag": "promotion.hr16", "title": "Last Train", "contractId": "RR-019", "minParts": 3, "noDowns": False,
         "text": "Clear RR-019 and break at least three of the Railreaper's parts."},
        {"rank": 21, "flag": "promotion.hr21", "title": "The Ninth Crown", "contractId": "CW-022", "minParts": 3, "noDowns": False,
         "text": "Clear CW-022 and break at least three of Crown Wyrm-9's parts."},
        {"rank": 26, "flag": "promotion.hr26", "title": "Hive Heart", "contractId": "BM-025", "minParts": 3, "noDowns": True,
         "text": "Clear BM-025 with three of the Broodmother's parts broken and no incapacitations."},
    ]
    ranks["PROMOTIONS"] = promos

    # Write.
    items["CH3_6_ITEMS"] = sorted(added_items)
    items["RARITY_COLORS"]["legendary"] = "#ffb03b"
    rewards["REWARD_TABLES"] += NEW_TABLES
    rewards["CH3_6_TABLES"] = sorted(added_tables)
    recipes["RECIPES"] += NEW_RECIPES
    recipes["CH3_6_RECIPES"] = sorted(added_recipes)
    contracts["CONTRACTS"] += NEW_CONTRACTS
    contracts["CH3_6_CONTRACTS"] = sorted(added_contracts)
    for e in NEW_EXCHANGE:
        e["ch3_6"] = True
    exchange["EXCHANGE"] += NEW_EXCHANGE
    for n, d in [("aliens.json", aliens), ("items.json", items), ("rewards.json", rewards), ("recipes.json", recipes),
                 ("contracts.json", contracts), ("research.json", research), ("exchange.json", exchange), ("story.json", story), ("ranks.json", ranks)]:
        dump(n, d)
    json.dump({"icons": ICONS, "weapons": WEAPON_ART}, open(os.path.join(ROOT, "tools", "kit_icons.json"), "w"), indent=1)
    print("aliens", len(A), "items", len(I), "tables", len(rewards["REWARD_TABLES"]), "contracts", len(contracts["CONTRACTS"]))


# ---------------------------------------------------------------------------------------------
# Variants (spec: Alphas and Mutated). Same rig as the base with a tint and aura; numbers up.
# ---------------------------------------------------------------------------------------------
VARIANTS = [
    # base, kind, contract, title, zone, zoneName, unlock, gate, hr, xp, tint, aura, notes, extras, sites(tracks), lair, briefing, intro
    ("voltshrike", "alpha", "VS-A51", "Storm Front", "neon_core", "Neon Core", ["story.chapter_3.completed"], {"hr": 9, "rl": 2}, 9, 380,
     0xffd890, "#ffb03b", ["Bigger and faster than any Voltshrike on record. Its arc bolts come in pairs.", "Every move hits harder and winds up faster."],
     {}),
    ("mirebelcher", "alpha", "MB-A61", "King of the Sump", "rust_warrens", "Rust Warrens", ["story.chapter_3.completed"], {"hr": 9, "rl": 2}, 9, 380,
     0xffd890, "#ffb03b", ["An old bull Mirebelcher. More acid per spray and a heavier body.", "Every move hits harder and winds up faster."],
     {}),
    ("guttermaw", "alpha", "GM-A71", "The Deep Floor", "rust_warrens", "Rust Warrens", ["story.chapter_3.completed"], {"hr": 10, "rl": 2}, 10, 420,
     0xffd890, "#ffb03b", ["The nest's oldest Guttermaw. It tunnels faster and its bellow lasts longer.", "Every move hits harder and winds up faster."],
     {}),
    ("ironmaw", "alpha", "IM-A81", "Iron Crown", "the_spill", "The Spill", ["story.ch3.alpha_study"], None, 9, 420,
     0xffd890, "#ffb03b", ["Helix's prize Ironmaw: grown, not born. The first Alpha Sera wants studied.", "Every move hits harder and winds up faster. Its shell is thicker."],
     {}),
    ("gravemolt", "alpha", "GV-A91", "Lodestar", "the_spill", "The Spill", ["story.chapter_4.completed"], {"hr": 12, "rl": 2}, 12, 520,
     0xffd890, "#ffb03b", ["An Alpha Gravemolt. One more scrap shard in every storm, and its haul reaches further.", "Every move hits harder and winds up faster."],
     {"kitBoost": {"n": 1}}),
    ("railreaper", "alpha", "RR-A92", "Express Service", "ghost_rail_line", "Ghost Rail", ["story.chapter_5.completed"], {"hr": 15, "rl": 2}, 15, 640,
     0xffd890, "#ffb03b", ["The Alpha Railreaper runs the whole line. Its spark line and rail shot hit harder.", "Every move hits harder and winds up faster."],
     {"kitBoost": {"n": 1}}),
    ("mawdrone", "alpha", "MD-A93", "Hive Freight", "skygrave_port", "Skygrave Port", ["story.chapter_5.completed"], {"hr": 15, "rl": 2}, 15, 620,
     0xffd890, "#ffb03b", ["An Alpha Mawdrone launches one more drone in every swarm.", "Every move hits harder and winds up faster."],
     {"kitBoost": {"n": 1}}),
    ("neurotyrant", "alpha", "NT-A94", "Overmind", "the_cradle", "The Cradle", ["story.chapter_6.completed"], {"hr": 20, "rl": 2}, 20, 900,
     0xffd890, "#ffb03b", ["The Alpha Neurotyrant fires one more psi orb in every volley.", "Every move hits harder and winds up faster."],
     {"kitBoost": {"n": 1}}),
    ("sporemother", "mutated", "SM-M51", "Ember Bloom", "rust_warrens", "Rust Warrens", ["story.chapter_3.completed"], {"hr": 10, "rl": 3}, 10, 420,
     0xff9070, "#ff5a3a", ["Mutated: its spores smoulder. Its direct hits set you burning; roll to put it out.", "Heat barely hurts it now. Arc hurts more."],
     {"onHitStatus": ["burn", 3000], "elements": {"arc": 1.5, "thermal": 0.25}}),
    ("ashcrawler", "mutated", "AC-M61", "Acid Ash", "the_spill", "The Spill", ["story.chapter_4.completed"], {"hr": 12, "rl": 3}, 12, 520,
     0x9dff9d, "#9dff5c", ["Mutated: its ash is caustic. Its direct hits corrode you (its ember trail does not).", "Arc hurts it more; heat barely."],
     {"onHitStatus": ["corrode", 4000], "elements": {"arc": 1.5, "thermal": 0.25}}),
    ("voidmanta", "mutated", "VM-M71", "Event Horizon", "skygrave_port", "Skygrave Port", ["story.chapter_5.completed"], {"hr": 17, "rl": 3}, 17, 700,
     0xff90ff, "#ff4fd8", ["Mutated: its gravity is wrong. Its direct hits stun you for a moment.", "Arc hurts it more now; heat less."],
     {"onHitStatus": ["stun", 700], "elements": {"arc": 1.5, "thermal": 0.75}}),
    ("neurotyrant", "mutated", "NT-M81", "Rotting Mind", "the_cradle", "The Cradle", ["story.chapter_6.completed"], {"hr": 21, "rl": 3}, 21, 960,
     0x9dff9d, "#9dff5c", ["Mutated: its thoughts rot. Its direct hits spore you, slowing your stamina.", "Heat hurts it more now; arc less."],
     {"onHitStatus": ["spore", 5000], "elements": {"arc": 0.75, "thermal": 1.5}}),
]

VARIANT_SITES = {
    "voltshrike": None, "mirebelcher": None, "guttermaw": None, "ironmaw": None, "sporemother": None, "ashcrawler": None,
}


def base_contract(sid):
    for c in contracts["CONTRACTS"] + NEW_CONTRACTS:
        if c["targetAlienId"] == sid and c.get("repeatable") and "second" not in c:
            return c
    raise KeyError(sid)


def build_variants():
    for base, kind, cid, title, zone, zname, unlock, gate, hr, xp, tint, aura, notes, extra in VARIANTS:
        b = A[base]
        v = copy.deepcopy(b)
        vid = f"{base}_{kind}"
        v["id"] = vid
        v["species"] = f"{'Alpha' if kind == 'alpha' else 'Mutated'} {b['species']}"
        v["variant"] = kind
        v["baseId"] = base
        v["maxHp"] = int(round(b["maxHp"] * (1.35 if kind == "alpha" else 1.25), -1))
        for p in v["parts"]:
            p["maxHp"] = int(round(p["maxHp"] * 1.3))
        v["speed"] = int(round(b["speed"] * 1.08))
        v["defense"] = b["defense"] + 4
        v["tier"] = b["tier"] + 1
        v["look"] = {"tint": tint, "aura": aura}
        v["variantNotes"] = notes
        v["variantPower"] = {"damage": 1.15, "tele": 0.9} if kind == "alpha" else {"damage": 1.1, "tele": 0.95}
        v["sizeScale"] = round(b.get("sizeScale", 1.0) * (1.12 if kind == "alpha" else 1.0), 2)
        v["enrageText"] = b["enrageText"]
        v["addedBy"] = "ch3_6"
        v.update(copy.deepcopy(extra))
        A[vid] = v
        # Variant reward tables: richer completion and a variant organ.
        bp = BASE_PFX[base]
        vp = f"{bp}{'a' if kind == 'alpha' else 'm'}"
        hide = [r["itemId"] for t in rewards["REWARD_TABLES"] + NEW_TABLES if t["id"] == f"{bp}_completion" for r in t["rolls"]][0]
        organ_id = f"{kind}_{base}_{'heart' if kind == 'alpha' else 'gland'}"
        oname = f"{'Alpha' if kind == 'alpha' else 'Mutated'} {b['species']} {'Heart' if kind == 'alpha' else 'Gland'}"
        item(organ_id, oname, "material", "rare", 420 + b["tier"] * 40,
             f"Taken from {'an Alpha' if kind == 'alpha' else 'a Mutated'} {b['species']}. Sera pays well for these, and the Forge uses them in upgrades.")
        ICONS[organ_id] = ["organ", aura]
        part_mat = [r["itemId"] for t in rewards["REWARD_TABLES"] + NEW_TABLES if t["id"] == b["parts"][0]["rewardTableId"] for r in t["rolls"]][0]
        table(f"{vp}_completion", "completion", "Contract completion", 1400 + b["tier"] * 350,
              [roll(hide, 1, 5), roll(part_mat, 1, 1), roll(organ_id, 0.1, 1, bonus=True)])
        table(f"{vp}_elimination", "elimination", "Elimination carve", 0, [roll(hide, 1, 3), roll(organ_id, 0.04, 1, bonus=True)])
        table(f"{vp}_no_downs", "optional:noDowns", "No incapacitations", 300 + b["tier"] * 30, [roll(part_mat, 1, 1)])
        NEW_EXCHANGE.append({"species": base, "itemId": organ_id, "src": 12, "rl": 5, "organ": True})
        bc = base_contract(base)
        c = {"id": cid, "title": title, "zoneId": zone, "zoneName": zname, "threatTier": v["tier"], "recommendedHr": hr, "hrXp": xp,
             "targetAlienId": vid, "repeatable": True, "unlockConditions": unlock}
        if gate:
            c["gate"] = gate
        c["objective"] = f"Eliminate the {v['species']}"
        c["bonuses"] = bonuses_for(vid)
        c["rewardTableIds"] = [f"{vp}_completion", f"{vp}_elimination", f"{bp}_capture"] + [p["rewardTableId"] for p in v["parts"]] + [f"{vp}_no_downs"]
        c["briefing"] = f"{'An Alpha' if kind == 'alpha' else 'A Mutated'} {b['species']} has been sighted where the {b['species']} hunts. {notes[0]}"
        c["modifiers"] = ["storm", "frenzy", "lean", "rush"]
        c["maxDowns"] = 2
        c["tracks"] = [t.replace("It ", "It ") for t in bc["tracks"]]
        c["trackSites"] = bc["trackSites"]
        c["lairSite"] = bc["lairSite"]
        c["intro"] = f"{'Alpha' if kind == 'alpha' else 'Mutated'}. {notes[0].split('.')[0]}."
        NEW_CONTRACTS.append(c)
        added_contracts.add(cid)
    # Variant organs feed a few upgrades: an Alpha-tier lance and a Mutated-tier caster.
    gear("alpha_lodestar_lance", "Lodestar Lance", "weapon", "very_rare", {"attack": 54}, "alpha_lodestar_lance",
         "The Lodestone Lance rebuilt round an Alpha heart. It pulls harder than it should.", "mag_lance")
    WEAPON_ART["alpha_lodestar_lance"] = ["guild_lance", "#ffd890"]
    recipe("alpha_lodestar_lance", {"lodestone_lance": 1, "alpha_gravemolt_heart": 1, "alpha_ironmaw_heart": 1, "lodestone": 3}, 9000, "Alpha Gravemolt and Alpha Ironmaw hunts")
    gear("mutant_bloom_caster", "Mutant Bloom Caster", "weapon", "very_rare", {"attack": 54}, "mutant_bloom_caster",
         "The Nullweave Caster grafted with two mutated glands. Its shots bloom on impact.", "bio_caster")
    WEAPON_ART["mutant_bloom_caster"] = ["brood_caster", "#ff9070"]
    recipe("mutant_bloom_caster", {"nullweave_caster": 1, "mutated_sporemother_gland": 1, "mutated_ashcrawler_gland": 1, "veil_spinneret": 3}, 9000, "Mutated Sporemother and Mutated Ashcrawler hunts")


# ---------------------------------------------------------------------------------------------
# Story: chapters 3-6, cutscenes and endings. Proposed text.
# ---------------------------------------------------------------------------------------------
def L(who, text, cond=None):
    d = {"who": who, "text": text}
    if cond:
        d["if"] = {"choice": cond[0], "option": cond[1]}
    return d


def build_story():
    CS = story["CUTSCENES"]
    for k in list(CS.keys()):
        if k.startswith(("ch3_", "ch4_", "ch5_", "ch6_", "ending_")):
            del CS[k]

    def scene(id, lines, choice=None):
        CS[id] = {"id": id, "lines": lines}
        if choice:
            CS[id]["choice"] = choice

    # ---- Chapter 3: The Iron Hunger ----
    scene("ch3_briefing", [
        L("mara", "Vale pointed us at The Spill and, for once, he was telling the truth. Crane crews are going missing."),
        L("jax", "Two things are loose out there. Something that rams cranes, and something that walks through fire."),
        L("mara", "Clear the Ironmaw first. Then the Ashcrawler. I want to know what Helix is feeding in those smelters."),
    ])
    scene("ch3_ironmaw_done", [
        L("sera", "The Ironmaw's hide has bolts in it. Not stuck in it. Grown round them, on purpose, like a graft."),
        L("sera", "Bring me the Ashcrawler too. If it has the same grafts, this is a production line."),
    ])
    scene("ch3_ashcrawler_done", [
        L("jax", "Ashcrawler's down. Its claws have a Helix part number etched into the bone."),
        L("jax", "Sera will want to see this. Go."),
    ])
    scene("ch3_kade", [
        L("sera", "Synthera. That is the word Helix uses in their filings. Alien tissue grown through machine parts until you cannot tell which is which."),
        L("sera", "They are not finding these. They are making them. And they are making bigger ones, Alphas, to see how far it goes."),
        L("sera", "I need an Alpha on my table. The Guild has posted Helix's prize Ironmaw, IM-A81. An Alpha Rifthound will do too."),
    ])
    scene("ch3_alpha_done", [
        L("sera", "Alpha tissue grows twice as fast as the standard line, and it carries the same graft marks. Same lab, newer recipe."),
        L("sera", "The Spill smelters are the farm. Talk to Nyx. If anyone can read where the product goes, it is her."),
    ])
    scene("ch3_nyx", [
        L("nyx", "Smelter ledgers. Helix feeds scrap to something in Gravemolt Pit and ships out whatever it grows, by the tonne."),
        L("nyx", "I can wipe the pit's control system tonight. Or you can hand the ledgers to Strake and let Aegis lock The Spill down."),
    ], {"id": "ch3_ledger", "prompt": "WHAT HAPPENS TO THE SMELTER LEDGERS?", "options": [
        {"id": "circuit", "label": "LET NYX WIPE THE PIT", "standing": {"circuit": 1, "helix": -1},
         "reply": [L("nyx", "Done before midnight. Whatever is in that pit is about to get very hungry.")]},
        {"id": "aegis", "label": "GIVE THEM TO MARSHAL STRAKE", "standing": {"aegis": 1},
         "reply": [L("nyx", "Strake? Fine. She will lock it down. She will lock you down too, one day.")]},
    ]})
    scene("ch3_finale_brief", [
        L("mara", "Gravemolt Pit. The thing Helix feeds has a name now, and it is pulling the cranes in."),
        L("nyx", "The pit went dark the moment I wiped it. The Gravemolt is starving and angry.", ("ch3_ledger", "circuit")),
        L("mara", "Strake's troops have sealed the gates. Nobody is going in but you.", ("ch3_ledger", "aegis")),
        L("jax", "It pulls metal. You carry metal. When the ground starts glowing in a ring, run out of the ring."),
        L("mara", "It is on the board. Bring it down."),
    ])
    scene("ch3_gravemolt_reveal", [
        L("jax", "Hear that? Every bolt in the pit is humming."),
        L("sera", "A Gravemolt. Synthera, large, and that crown on its back is a living lodestone."),
        L("mara", "Then break the crown."),
    ])
    scene("ch3_finale_done", [
        L("sera", "The Gravemolt's magnet coil is tuned. Tuned like a receiver. It was listening for something."),
        L("lucien", "Hunter. You have cost me a smelter, a pit and a very expensive animal."),
        L("lucien", "The Spill was a supplier. If you want to see what the product was for, take the Ghost Rail all the way down."),
        L("mara", "The Guild is posting a standing Gravemolt contract. And the Ghost Rail authority has finally answered my letters."),
    ])

    # ---- Chapter 4: Ghosts in the Machine ----
    scene("ch4_briefing", [
        L("mara", "The Ghost Rail authority has given the Guild full access to the line. Not just the training sector. All of it."),
        L("jax", "I have been down there. The deep line runs past stations that are not on any map."),
        L("mara", "Crews keep walking into webs that are not there. Find what spins them. The contract is NW-018."),
    ])
    scene("ch4_nullweaver_done", [
        L("sera", "The Nullweaver's silk is half here and half somewhere else. The other half weighs something. I cannot tell you what."),
        L("sera", "Come to the lab. I need to show you something about the Veil."),
    ])
    scene("ch4_kade", [
        L("sera", "Helix ran dimensional experiments on the Ghost Rail twenty years ago. The official story is that they stopped."),
        L("sera", "They did not stop. The Nullweaver was born on the wrong side of a door they left open."),
        L("sera", "I need one alive. Capture a Nullweaver, or a Hexstalker if you cannot, and I will find where the door is."),
    ])
    scene("ch4_capture_done", [
        L("sera", "It is singing. Not with its mouth. Through the containment field."),
        L("sera", "Nyx picked it up on her rig and now she will not stop talking about it. Go and see her."),
    ])
    scene("ch4_listener", [
        L("nyx", "That song came through every speaker I own at once. Then it started using words."),
        L("listener", "We are the Chorus. We were here before the door. Something on the line is holding it open, and it is wearing a train."),
        L("listener", "Answer us, hunter, and we will tell you where. Or close your ears, and find it yourself."),
    ], {"id": "ch4_signal", "prompt": "THE CHORUS IS ASKING. DO YOU ANSWER?", "options": [
        {"id": "answer", "label": "ANSWER THE LISTENER", "standing": {"chorus": 1},
         "reply": [L("listener", "The Alien Nest. Under the graveyard. It runs on the rails and shoots down them. We will be listening.")]},
        {"id": "jam", "label": "TELL NYX TO JAM IT", "standing": {"guild": 1},
         "reply": [L("nyx", "Jammed. It took three tries. It did not sound angry. It sounded patient.")]},
    ]})
    scene("ch4_finale_brief", [
        L("mara", "The Railreaper. Something grown through a Ghost Rail train, and it has been running the dead line for weeks."),
        L("listener", "It is in the nest. It is the door. Break it and the door closes a little.", ("ch4_signal", "answer")),
        L("jax", "Nyx traced the signal to the Alien Nest anyway. Under the graveyard.", ("ch4_signal", "jam")),
        L("jax", "It charges down the rails. Put a wall behind you. It shoots down them too: step off the line when it turns white."),
        L("mara", "Story mission ST-401. End it."),
    ])
    scene("ch4_railreaper_reveal", [
        L("jax", "There. That is not a train."),
        L("sera", "Railreaper. Synthera grown through a carriage. The spine is a rail gun and it is charging."),
        L("mara", "Get off the rails."),
    ])
    scene("ch4_finale_done", [
        L("sera", "The Railreaper's reactor has the same tuning as the Gravemolt's coil. They were both listening for the same thing."),
        L("listener", "The door is narrower. Not closed. Your city sends its cargo upward now. Look to the port in the sky.", ("ch4_signal", "answer")),
        L("lucien", "Impressive. Truly. The Ghost Rail was a museum. The real work moved to Skygrave years ago."),
        L("mara", "The Guild is posting a Railreaper contract. And I have a permit for Skygrave Port on my desk that I did not ask for."),
    ])

    # ---- Chapter 5: Cargo of the Dead ----
    scene("ch5_briefing", [
        L("mara", "Skygrave Port. The orbital freight dock. Helix ships everything through it and Aegis inspects nothing."),
        L("jax", "Something is guarding the freight and something has eaten the gravity in the freight hall."),
        L("mara", "Hunt both. MD-020, the Mawdrone. VM-021, the Voidmanta. Then we look in the containers."),
    ])
    scene("ch5_mawdrone_done", [
        L("jax", "The Mawdrone's drones were tagged to one container. Freighter Nine. Derelict, officially."),
    ])
    scene("ch5_voidmanta_done", [
        L("sera", "The Voidmanta was not eating the gravity. It was hiding something heavy from the scales."),
        L("jax", "Freighter Nine again. Come and find me, I need to tell you something."),
    ])
    scene("ch5_jax", [
        L("jax", "Twenty years ago I was on the crew that found the first Broodkin. A wrecked hauler, outside the city. Cargo of the dead, we called it."),
        L("jax", "Helix bought the wreck. Said it was all burned. It was not. It is in Freighter Nine, and it is the original line."),
        L("jax", "Every Broodkin in this city came from what was in that hauler. Take it to Sera."),
    ])
    scene("ch5_sera", [
        L("sera", "The manifest is real. Crown Wyrm-9: recovered lineage. The ninth of something, and it is alive."),
        L("sera", "This document proves Helix bred every Broodkin in the city from one stolen wreck. What do we do with it?"),
    ], {"id": "ch5_manifest", "prompt": "WHO GETS THE FREIGHTER NINE MANIFEST?", "options": [
        {"id": "publish", "label": "LEAK IT TO THE CITY", "standing": {"circuit": 1, "helix": -1},
         "reply": [L("sera", "Then the city knows by morning. Helix will come for us. Good.")]},
        {"id": "guild", "label": "KEEP IT FOR THE GUILD", "standing": {"guild": 1},
         "reply": [L("sera", "Voss will use it carefully. Maybe too carefully.")]},
        {"id": "aegis", "label": "HAND IT TO AEGIS", "standing": {"aegis": 1},
         "reply": [L("sera", "Strake will seal the port. Whatever is in Freighter Nine stays in Skygrave with you.")]},
    ]})
    scene("ch5_finale_brief", [
        L("mara", "Freighter Nine's containment ring failed an hour ago. Crown Wyrm-9 is loose in the containment bay."),
        L("rhea", "Aegis has sealed Skygrave. I am letting you in. I am not promising to let you out.", ("ch5_manifest", "aegis")),
        L("nyx", "The manifest is everywhere. Helix's stock is falling off a cliff. So is Vale's temper.", ("ch5_manifest", "publish")),
        L("mara", "The manifest is in my safe. Helix does not know what we hold yet. Keep it that way.", ("ch5_manifest", "guild")),
        L("jax", "It is an apex. It fights in phases: it gets new tricks at two-thirds and at one-third. Break the crown before the last one."),
        L("mara", "Story mission ST-501. Bring it down."),
    ])
    scene("ch5_wyrm_reveal", [
        L("jax", "That is it. That is what was in the hauler."),
        L("sera", "Crown Wyrm-9. Broodkin, apex. The crown is a cortex. It is thinking at us."),
        L("mara", "Then stop it thinking."),
    ])
    scene("ch5_finale_done", [
        L("sera", "The Sovereign Cortex has a socket in it. Machined. Something was meant to plug into it."),
        L("lucien", "You have destroyed the oldest living thing in this city. I hope you are proud."),
        L("lucien", "It does not matter now. The Cradle is complete. Come and see what we made with the pieces."),
        L("mara", "The Guild will post a Crown Wyrm apex replay for certified hunters. And now we go to the Cradle."),
    ])

    # ---- Chapter 6: The Cradle of Gods ----
    scene("ch6_briefing", [
        L("mara", "The Cradle. Helix's sealed arcology under the old city. Vale has stopped hiding it."),
        L("sera", "He is building a mind out of three: Broodkin hive, Synthera machine and the Veil. The Neurotyrant first. It runs their network."),
        L("mara", "NT-023, then the Synapse Colossus, SC-024. Then whatever is left."),
    ])
    scene("ch6_neurotyrant_done", [
        L("sera", "The Neurotyrant was a router. Its thoughts went somewhere else, to something big. The Colossus."),
    ])
    scene("ch6_colossus_done", [
        L("jax", "The machine half is down. That leaves the hive half, and whatever the Chorus is."),
        L("nyx", "Vale wants to talk. He is on my rig. Come over before I cut him off."),
    ])
    scene("ch6_vale", [
        L("lucien", "Hunter. You have broken two thirds of a god. The last third is the Broodmother. She is the oldest heart in the city."),
        L("lucien", "With her, the Chorus has a body. Hive, machine, Veil: one mind. No more hunts. No more aliens in the streets. Peace."),
        L("nyx", "My jammer cannot hold them any more. The Chorus is on every channel now.", ("ch4_signal", "jam")),
        L("listener", "He is not wrong about the peace. He is wrong about who keeps it."),
        L("nyx", "That is enough. Go and see Voss."),
    ])
    scene("ch6_finale_brief", [
        L("mara", "The Broodmother is in the Primordial Chamber. Four phases, Sera thinks, and each one worse."),
        L("rhea", "Aegis will burn the Cradle when you are done. Or before, if you take too long."),
        L("jax", "Break the egg chambers early. That stops the brood and the acid. Run out of the pull. Roll through the rings."),
        L("mara", "Story mission ST-601. And then the city decides what happens to the door."),
    ])
    scene("ch6_broodmother_reveal", [
        L("sera", "The Broodmother. Every Broodkin heart is a copy of hers."),
        L("listener", "She is singing to us. We are not answering. Not yet."),
        L("mara", "End it."),
    ])
    scene("ch6_finale_done", [
        L("sera", "She is down. The hive half is gone. The Cradle is dark."),
        L("listener", "The door is still open. Only a hunter has the standing to choose what happens to it now."),
        L("mara", "The Guild, Aegis and the Institute all want different things. It is your call, hunter."),
    ], {"id": "ending", "prompt": "WHAT HAPPENS TO THE VEIL?", "options": [
        {"id": "containment", "label": "SEAL THE VEIL", "standing": {"aegis": 1}, "grants": ["ending.containment"],
         "reply": [L("rhea", "Aegis seals the Cradle and every door under it. The Veil closes. It will not open again on my watch."),
                   L("listener", "Goodbye, then. We will remember you."),
                   L("mara", "Aliens are still in the city, and they will keep coming for a generation. The Guild board stays open.")]},
        {"id": "research", "label": "PUT IT UNDER GUILD OVERSIGHT", "standing": {"guild": 1}, "grants": ["ending.research"],
         "reply": [L("sera", "The Guild and the Institute take the Cradle. Every experiment logged, every sample counted, every door watched."),
                   L("listener", "We will talk, then. Slowly."),
                   L("mara", "Controlled research. Hunters on retainer. The board stays open, and now it has a lab behind it.")]},
        {"id": "liberation", "label": "TEAR HELIX DOWN", "standing": {"circuit": 1, "helix": -2}, "grants": ["ending.liberation"],
         "reply": [L("nyx", "Every Helix server, every patent, every shell company: public by dawn. The Dominion is done."),
                   L("lucien", "You think this ends with me. It ends with whoever buys the pieces."),
                   L("mara", "Then we hunt whatever they make next. The board stays open.")]},
    ]})

    def step(id, objective, trigger, scene_id=None, grants=None):
        s = {"id": id, "objective": objective, "trigger": trigger}
        if scene_id:
            s["scene"] = scene_id
        if grants:
            s["grants"] = grants
        return s

    talk = lambda npc: {"kind": "talk", "npc": npc}
    clear = lambda c: {"kind": "clear", "contractId": c}
    chs = {c["n"]: c for c in story["CHAPTERS"]}
    for n in (3, 4, 5, 6):
        chs[n].pop("blocked", None)
    chs[3]["steps"] = [
        step("ch3_briefing", "Report to Commander Mara Voss about The Spill.", talk("mara"), "ch3_briefing"),
        step("ch3_ironmaw", "Hunt the Ironmaw in the Magnet Crane Field (IM-015).", clear("IM-015"), "ch3_ironmaw_done"),
        step("ch3_ashcrawler", "Hunt the Ashcrawler in the Smelter Yard (AC-016).", clear("AC-016"), "ch3_ashcrawler_done"),
        step("ch3_kade", "Bring the graft samples to Dr Sera Kade.", talk("sera"), "ch3_kade", ["story.ch3.alpha_study"]),
        step("ch3_alpha", "Hunt an Alpha for Sera: the Alpha Ironmaw (IM-A81) or the Alpha Rifthound (RF-A11).",
             {"kind": "clear_any", "contractIds": ["IM-A81", "RF-A11"]}, "ch3_alpha_done"),
        step("ch3_nyx", "Ask Nyx Calder where The Spill's product goes.", talk("nyx"), "ch3_nyx"),
        step("ch3_voss", "Report Gravemolt Pit to Commander Mara Voss.", talk("mara"), "ch3_finale_brief", ["story.ch3.finale_open"]),
        step("ch3_finale", "Bring down the Gravemolt in the Gravemolt Pit (story mission ST-301).", clear("ST-301"), "ch3_finale_done"),
    ]
    chs[4]["steps"] = [
        step("ch4_briefing", "Report to Commander Mara Voss about the Ghost Rail.", talk("mara"), "ch4_briefing", ["region.ghost_rail.full_access"]),
        step("ch4_nullweaver", "Hunt the Nullweaver on the deep line (NW-018).", clear("NW-018"), "ch4_nullweaver_done"),
        step("ch4_kade", "See Dr Sera Kade about the Veil.", talk("sera"), "ch4_kade"),
        step("ch4_capture", "Capture a Ghost Rail alien alive: the Nullweaver (NW-018) or the Hexstalker (HX-017).",
             {"kind": "capture", "contractIds": ["NW-018", "HX-017"]}, "ch4_capture_done"),
        step("ch4_listener", "Find out what Nyx Calder heard.", talk("nyx"), "ch4_listener"),
        step("ch4_voss", "Report the signal to Commander Mara Voss.", talk("mara"), "ch4_finale_brief", ["story.ch4.finale_open"]),
        step("ch4_finale", "Stop the Railreaper in the Alien Nest (story mission ST-401).", clear("ST-401"), "ch4_finale_done"),
    ]
    chs[5]["steps"] = [
        step("ch5_briefing", "Report to Commander Mara Voss about Skygrave Port.", talk("mara"), "ch5_briefing"),
        step("ch5_mawdrone", "Hunt the Mawdrone in the Docking Bays (MD-020).", clear("MD-020"), "ch5_mawdrone_done"),
        step("ch5_voidmanta", "Hunt the Voidmanta in the Zero-G Freight Hall (VM-021).", clear("VM-021"), "ch5_voidmanta_done"),
        step("ch5_jax", "Hear what Jax Mercer knows about Freighter Nine.", talk("jax"), "ch5_jax"),
        step("ch5_sera", "Take the Freighter Nine manifest to Dr Sera Kade.", talk("sera"), "ch5_sera"),
        step("ch5_voss", "Report to Commander Mara Voss.", talk("mara"), "ch5_finale_brief", ["story.ch5.finale_open"]),
        step("ch5_finale", "Bring down Crown Wyrm-9 (story mission ST-501).", clear("ST-501"), "ch5_finale_done"),
    ]
    chs[6]["steps"] = [
        step("ch6_briefing", "Report to Commander Mara Voss about the Cradle.", talk("mara"), "ch6_briefing"),
        step("ch6_neurotyrant", "Hunt the Neurotyrant in the Neural Network (NT-023).", clear("NT-023"), "ch6_neurotyrant_done"),
        step("ch6_colossus", "Bring down the Synapse Colossus in the Experiment Chambers (SC-024).", clear("SC-024"), "ch6_colossus_done"),
        step("ch6_vale", "Hear Lucien Vale out on Nyx Calder's rig.", talk("nyx"), "ch6_vale"),
        step("ch6_voss", "Report to Commander Mara Voss.", talk("mara"), "ch6_finale_brief", ["story.ch6.finale_open"]),
        step("ch6_finale", "Bring down the Broodmother (story mission ST-601), then decide what happens to the Veil.", clear("ST-601"), "ch6_finale_done"),
    ]
    story["ENDINGS"] = [
        {"id": "containment", "title": "CONTAINMENT", "summary": "The Veil is sealed. Aegis holds the Cradle; the aliens left in the city are hunted down over a generation.", "flag": "ending.containment"},
        {"id": "research", "title": "CONTROLLED RESEARCH", "summary": "The Guild and the Institute take oversight of the Cradle and the Veil. Hunting continues under contract.", "flag": "ending.research"},
        {"id": "liberation", "title": "LIBERATION", "summary": "Helix Dominion is dismantled and its secrets made public. Whoever buys the pieces is next.", "flag": "ending.liberation"},
    ]
    story["IDLE_LINES"]["mara"] = story["IDLE_LINES"]["mara"][:2] + ["Every chapter of this city's trouble ends on my board as a contract. Pick one."]
    story["IDLE_LINES"]["jax"] = story["IDLE_LINES"]["jax"][:2] + ["Apexes get new tricks as they bleed. Watch for the moment it changes."]


main()

# Keep the v0.56 balance numbers when regenerating.
import subprocess, sys
subprocess.run([sys.executable, os.path.join(ROOT, "tools", "balance_pass.py")], check=True)

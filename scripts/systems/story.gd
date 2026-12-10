class_name Story
## The story (port of systems/story.ts): chapters of steps, each finished by a clear, a capture,
## a flag or a talk with a cast member, with cutscenes and one-time choices.

static func chapter_flag(n) -> String:
	return "story.chapter_%d.completed" % int(n)

static func chapters() -> Array:
	return Content.story["CHAPTERS"]

## {chapter, step} the story is waiting on, or {} when every authored step is done.
static func active_step(save: Dictionary) -> Dictionary:
	for ch in chapters():
		if ch.get("blocked", false):
			return {}
		for st in ch["steps"]:
			if not save["story"]["done"].has(st["id"]):
				return {"chapter": ch, "step": st}
	return {}

static func current_chapter(save: Dictionary) -> Dictionary:
	for ch in chapters():
		if not save["flags"].has(chapter_flag(ch["n"])):
			return ch
	return chapters()[-1]

static func _trigger_met(save: Dictionary, step: Dictionary) -> bool:
	if step.get("pending", false):
		return false
	var t: Dictionary = step["trigger"]
	match t["kind"]:
		"clear":
			return int(save["clears"].get(t["contractId"], 0)) > 0 or save["flags"].has("cleared:%s" % t["contractId"])
		"clear_any":
			for id in t["contractIds"]:
				if int(save["clears"].get(id, 0)) > 0 or save["flags"].has("cleared:%s" % id):
					return true
		"flag":
			return save["flags"].has(t["flag"])
		"capture":
			for id in t["contractIds"]:
				if save["flags"].has("captured:%s" % id):
					return true
				for e in save["ledger"]:
					if e["contractId"] == id and e.get("ended", "") == "capture":
						return true
	return false

static func _complete(save: Dictionary, pos: Dictionary) -> Dictionary:
	var s := save.duplicate(true)
	for f in pos["step"].get("grants", []):
		if not s["flags"].has(f):
			s["flags"].append(f)
	s["story"]["done"].append(pos["step"]["id"])
	var all_done := true
	for st in pos["chapter"]["steps"]:
		if not s["story"]["done"].has(st["id"]):
			all_done = false
	var cf := chapter_flag(pos["chapter"]["n"])
	if all_done and not s["flags"].has(cf):
		s["flags"].append(cf)
	return s

## Completes every step whose condition already holds, in order. Returns {save, scenes}.
static func advance(save: Dictionary) -> Dictionary:
	var scenes := []
	var pos := active_step(save)
	while not pos.is_empty() and _trigger_met(save, pos["step"]):
		save = _complete(save, pos)
		if pos["step"].has("scene"):
			scenes.append(pos["step"]["scene"])
		pos = active_step(save)
	return {"save": save, "scenes": scenes}

## Talking to a cast member: completes the active step if it is theirs. {} when it is not.
static func talk_to(save: Dictionary, npc: String) -> Dictionary:
	if not has_story_for(save, npc):
		return {}
	var pos := active_step(save)
	save = _complete(save, pos)
	var nxt := advance(save)
	var scenes := []
	if pos["step"].has("scene"):
		scenes.append(pos["step"]["scene"])
	scenes.append_array(nxt["scenes"])
	return {"save": nxt["save"], "scenes": scenes}

static func has_story_for(save: Dictionary, npc: String) -> bool:
	var pos := active_step(save)
	if pos.is_empty() or pos["step"].get("pending", false):
		return false
	var t: Dictionary = pos["step"]["trigger"]
	return t["kind"] == "talk" and t.get("npc", "") == npc

static func mark_seen(save: Dictionary, scene_id: String) -> Dictionary:
	if save["story"]["seen"].has(scene_id):
		return save
	var s := save.duplicate(true)
	s["story"]["seen"].append(scene_id)
	return s

## Records a choice. The first answer stands.
static func choose(save: Dictionary, choice_id: String, option_id: String) -> Dictionary:
	if save["story"]["choices"].has(choice_id):
		return save
	for cid in Content.story["CUTSCENES"]:
		var ch = Content.story["CUTSCENES"][cid].get("choice")
		if ch == null or ch["id"] != choice_id:
			continue
		for o in ch["options"]:
			if o["id"] == option_id:
				var s := SideQuests.add_standing(save, o.get("standing", {}))
				s["story"]["choices"][choice_id] = option_id
				for f in o.get("grants", []):
					if not s["flags"].has(f):
						s["flags"].append(f)
				return s
	push_error("Unknown choice %s/%s" % [choice_id, option_id])
	return save

## One line for the HUD and board: the chapter and what to do next.
static func objective_line(save: Dictionary) -> String:
	var pos := active_step(save)
	if not pos.is_empty():
		return "CH%d %s: %s" % [int(pos["chapter"]["n"]), pos["chapter"]["title"], pos["step"]["objective"]]
	for ch in chapters():
		if ch.get("blocked", false) and not save["flags"].has(chapter_flag(ch["n"])):
			return "CH%d %s: not in this build yet." % [int(ch["n"]), ch["title"]]
	var e := ending(save)
	if not e.is_empty():
		return "Story complete: %s. The Guild board stays open." % e["title"]
	return "Story complete. The Guild board stays open."

## The ending chosen at the end of Chapter 6, or {}.
static func ending(save: Dictionary) -> Dictionary:
	var id: String = save["story"]["choices"].get("ending", "")
	for e in Content.story.get("ENDINGS", []):
		if e["id"] == id:
			return e
	return {}

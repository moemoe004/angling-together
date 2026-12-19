"""网页的接口层：从标准输入收一条 JSON 请求，打印一条 JSON 结果。
人用自己的存档 player_save.json；AI 的 fishing_save.json 这里只读。"""
import json, os, random, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import fishing as g
import keeper
import bottle
keeper.install(g)

MINE = os.path.join(HERE, "player_save.json")
HIS = os.path.join(HERE, "fishing_save.json")
g._SAVE = MINE
# 提示语里给 AI 看的指令写法，给人看时去掉
_CMD = re.compile(r"（[^（）]*(?<![a-z])(open|sell|goto|dive|cast|look|inventory|buy|shop|choose|surface)(?![a-z])[^（）]*）")


_UID = re.compile(r"ch_\d+ ?|，用 encyclopedia 回看")
_FOOT = re.compile(r"^点数 \d+ ｜ .*回合 \d+")


def clean(text):
    if "水下远征中" in str(text):
        return "还在水下呢，先处理眼前的遗迹。"
    lines = [_UID.sub("", _CMD.sub("", x)) for x in str(text).split("\n")
             if not x.startswith(("📊", "💡")) and not _FOOT.match(x)]
    return "\n".join(lines).strip()


def load():
    if not os.path.exists(MINE):
        g.new_game(random.SystemRandom().randrange(1, 2 ** 32))   # 不能和 AI 同一个种子
    g.S = None
    g._load()
    g.S.setdefault("locked_species", [])
    if "tanks" not in g.S:
        g.S["tanks"] = [{"name": x, "fish": []} for x in keeper.TANKS]


def numbers():
    return {fid: i for i, fid in enumerate(g.FISH, 1)}


def locked(S, c):
    return bool(c.get("locked")) or c["fish_id"] in S.get("locked_species", [])


def fish_row(S, c, no):
    f = g.FISH[c["fish_id"]]
    return {"id": c["instance_id"], "no": no[c["fish_id"]], "name": f["name"], "r": f["rarity"], "size": c["size"],
            "unit": f.get("size_unit", "cm"), "value": c["value"], "nick": c.get("name", ""), "locked": locked(S, c)}


def _names(ids, table, every):
    return every if "all" in ids else "、".join(table[x]["name"] for x in ids if x in table)


def dex(S, no):
    out = []
    for fid, f in g.FISH.items():
        row = {"no": no[fid], "r": f["rarity"], "dive": bool(f.get("dive"))}
        e = S.get("encyclopedia", {}).get(fid)
        if e:   # 没钓到过的只给编号和稀有度，不剧透
            row.update(name=f["name"], latin=f.get("latin", ""), desc=f.get("description", ""), rumor=f.get("rumor", ""),
                       count=e["count"], max=e["max_size"], unit=f.get("size_unit", "cm"),
                       where=_names(f["locations"], g.LOCATIONS, "任意水域"), when=_names(f["seasons"], g.SEASONS, "全年"), feel=f.get("capture_feel", ""))
        out.append(row)
    return out


def tanks(S, no):
    ts = S.get("tanks") or [{"name": x, "fish": []} for x in keeper.TANKS]
    return [{"name": t["name"], "fish": [fish_row(S, c, no) for c in t["fish"] if c["fish_id"] in g.FISH]} for t in ts]


def rescue():
    """没饵、买不起、也没东西可卖时，老板送五条蚯蚓，免得卡死。"""
    S = g.S
    if (any(n > 0 for n in S["bait_inventory"].values()) or S["points"] >= g.BAITS["basic_worm"]["cost"]
            or any(not locked(S, c) for c in S["catch_inventory"]) or S.get("pending_chests")
            or any(n > 0 and g.ITEMS.get(k, {}).get("sellable") for k, n in S.get("items", {}).items())):
        return ""
    S["bait_inventory"]["basic_worm"] = 5
    g._save()
    return "老板看你两手空空，塞给你五条蚯蚓。"


def chest_row(S, c):
    ev = g.EVENTS.get(c["event_id"]) or g.DIVE_EVENTS.get(c["event_id"]) or {}
    lock = ev.get("lock") or {}
    need = lock.get("requires_item")
    return {"uid": c["chest_uid"], "name": ev.get("name", "宝箱"), "cost": lock.get("or_points") or 0,
            "key": bool(need and S.get("items", {}).get(need, 0) > 0)}


def ruin():
    """潜水途中停在大遗迹前、还没选的那一处。"""
    exp = g.S.get("expedition")
    enc = g._DIVE_ENC_BY_ID.get(exp.get("pending")) if exp else None
    if not enc:
        return None
    return {"name": enc["name"], "intro": enc["intro"], "oxygen": g.S.get("oxygen", 0),
            "options": [{"label": o["label"], "cost": o.get("oxygen", 0)} for o in enc["options"]]}


def state():
    S, no = g.S, numbers()
    gift = rescue()
    locs = []
    for lid, l in g.LOCATIONS.items():
        ok = S["season_id"] in l["available_seasons"]
        normal, legend = g._undiscovered_here(lid, S["season_id"]) if ok else (0, 0)
        locs.append({"id": lid, "name": l["name"], "cost": l["unlock_cost"], "open": lid in S["unlocked_locations"],
                     "here": lid == S["location_id"], "left": normal + legend, "quiet": not ok})
    locs.sort(key=lambda x: (not x["open"], x["cost"]))
    his = {"dex": [], "tanks": [], "ok": False}
    try:
        with open(HIS, encoding="utf-8") as fh:
            H = json.load(fh)
        his = {"dex": dex(H, no), "tanks": tanks(H, no), "ok": True}
    except (OSError, ValueError):
        pass
    return {
        "points": S["points"], "place": g.LOCATIONS[S["location_id"]]["name"], "season": g.SEASONS[S["season_id"]]["name"],
        "baits": [{"id": k, "name": b["name"], "cost": b["cost"], "desc": b["description"], "have": S["bait_inventory"].get(k, 0)} for k, b in g.BAITS.items()],
        "free": S.get("free_bait", 0), "locations": locs,
        "basket": [fish_row(S, c, no) for c in S["catch_inventory"]],
        "items": [{"id": k, "name": g.ITEMS[k]["name"], "n": n, "value": g.ITEMS[k].get("value", 0), "sellable": bool(g.ITEMS[k].get("sellable"))}
                  for k, n in S.get("items", {}).items() if n > 0 and k in g.ITEMS],
        "chests": [chest_row(S, c) for c in S.get("pending_chests", [])],
        "oxygen": S.get("oxygen", 0), "diveOpen": g._dive_unlocked(S["location_id"]),
        "have": S.get("map_fragments", {}).get(S["location_id"], 0), "need": g._dive_frags_needed(g.LOCATIONS[S["location_id"]]),
        "ruin": ruin(),
        "dex": dex(S, no), "tanks": tanks(S, no), "his": his, "gift": gift, "notes": bottle.listing(),
    }


def cast(bait):
    S, no = g.S, numbers()
    seen = set(S["encyclopedia"])
    had = {c["instance_id"] for c in S["catch_inventory"]}
    turn = S["turn"]
    bait = bait if bait in g.BAITS and S["bait_inventory"].get(bait, 0) > 0 else ""
    text = g._run_one(("cast " + bait).strip())
    new = [c for c in S["catch_inventory"] if c["instance_id"] not in had]
    out = {"consumed": S["turn"] > turn, "fish": None, "extra": 0, "text": clean(text)}
    if new:
        c = new[0]
        f = g.FISH[c["fish_id"]]
        first = c["fish_id"] not in seen
        # 把渔获本身那几行去掉，只留下额外发生的事
        own = set(g._format_catch(f, c["size"], c["value"], c["instance_id"], first).split("\n"))
        out["text"] = "\n".join(x for x in out["text"].split("\n") if x not in own and x.strip())
        out["fish"] = dict(fish_row(S, c, no), first=first, latin=f.get("latin", ""), desc=f.get("description", ""))
        out["extra"] = len(new) - 1
    return out


def chest_ids():
    return [c["chest_uid"] for c in g.S.get("pending_chests", [])]


def cast_many(bait, times):
    """一竿一竿走单抛，攒成一份清单；钓到稀有以上就停。"""
    fish, lines, stop, done = [], [], "", 0
    before = chest_ids()
    for i in range(times):
        r = cast(bait)
        if not r["consumed"]:
            stop = r["text"] or "没饵了。"
            break
        done += 1
        if r["text"]:
            lines.append(r["text"])
        if r["fish"]:
            fish.append(r["fish"])
            if g._RARITY_RANK.get(r["fish"]["r"], 0) >= 2:
                stop = "钓到稀有的了，停在第 %d 竿。" % done if i < times - 1 else ""
                break
    return {"title": "连钓 %d 竿" % done, "side": "%d 条" % len(fish), "fish": fish, "lines": lines, "stop": stop,
            "chests": [u for u in chest_ids() if u not in before]}


def diving(line):
    """跑一步潜水指令（下潜 / 抉择 / 上浮），回遗迹或结算。"""
    S, no = g.S, numbers()
    had = {c["instance_id"] for c in S["catch_inventory"]}
    seen = set(S["encyclopedia"])
    boxes = chest_ids()
    ended = {}
    settle = g._exp_settle

    def spy(reason):
        exp = dict(S["expedition"])
        ended.update(exp=exp, reason=reason, points=S["points"], oxygen=S.get("oxygen", 0), items=dict(S.get("items", {})))
        return settle(reason)

    g._exp_settle = spy
    try:
        text = g._run_one(line)
    finally:
        g._exp_settle = settle
    if not ended and not S.get("expedition"):
        return {"message": clean(text)}   # 没下去成（没解锁、没氧气……）
    new = [c for c in S["catch_inventory"] if c["instance_id"] not in had]
    fish, own = [], set()
    for c in new:
        f = g.FISH[c["fish_id"]]
        first = c["fish_id"] not in seen
        seen.add(c["fish_id"])
        for flag in (True, False):
            own.update(g._format_catch(f, c["size"], c["value"], c["instance_id"], flag).split("\n"))
        fish.append(dict(fish_row(S, c, no), first=first, latin=f.get("latin", ""), desc=f.get("description", "")))
    skip = ("🤿 远征", "🐟 渔获", "💰 收益", "———", "✨【", "〔抉择", "  ")
    body = [x for x in text.split("\n") if x not in own and not x.startswith(skip) and " ✨【" not in x]
    lines = [x for x in clean("\n".join(body)).split("\n") if x.strip()]
    out = {"chests": [u for u in chest_ids() if u not in boxes]}
    if not ended:   # 停在遗迹前
        out.update(ruin=ruin(), got={"fish": fish, "lines": lines})
        return out
    exp = ended["exp"]
    value = sum(c["value"] for c in S["catch_inventory"][exp["inv0"]:])
    extra = ended["points"] - exp["pts0"] + sum(
        g.ITEMS.get(k, {}).get("value", 0) * (n - exp["items0"].get(k, 0)) for k, n in ended["items"].items())
    cost = (exp["oxy0"] - ended["oxygen"]) * g.OXYGEN["cost"]
    net = value + extra - cost
    trip = [dict(fish_row(S, c, no), first=c["fish_id"] not in set(exp.get("enc0", []))) for c in S["catch_inventory"][exp["inv0"]:]]
    for row, c in zip(trip, S["catch_inventory"][exp["inv0"]:]):
        f = g.FISH[c["fish_id"]]
        row.update(latin=f.get("latin", ""), desc=f.get("description", ""))
    total = [["渔获估值", value]] + ([["宝物", extra]] if extra else []) + [["氧气", -cost], ["本趟", "%+d" % net]]
    out["haul"] = {"title": "上浮回岸" if ended["reason"] == "主动返航" else "潜水归来", "side": "潜了 %d 瓶" % exp["done"],
                   "stop": "%s，先回来了。" % ended["reason"] if ended["reason"] in ("发现稀有",) else "",
                   "fish": trip, "lines": lines, "sum": total, "chests": out["chests"]}
    return out


def act(req):
    kind = req.get("act", "state")
    arg = lambda k: str(req.get(k, ""))
    ident = lambda k: arg(k) if re.fullmatch(r"c_\d+", arg(k)) else "c_0"
    word = lambda k: re.sub(r"[;\s]+", "", arg(k))[:keeper.NAME_MAX]
    tank = lambda k: str(int(arg(k))) if arg(k) in ("1", "2", "3") else "1"
    if kind == "state":
        return {}
    if kind == "note":
        return {"message": bottle.throw(arg("text"), os.environ.get("FISHING_NAME") or "和你一起钓鱼的人")}
    times = int(req.get("times", 1)) if str(req.get("times", 1)) in ("1", "5", "10") else 1
    if kind == "cast":
        if g.S.get("expedition"):
            return {"ruin": ruin()}
        if times > 1:
            return {"haul": cast_many(arg("bait"), times)}
        before = chest_ids()
        r = cast(arg("bait"))
        r["chest"] = next((u for u in chest_ids() if u not in before), "")
        return {"cast": r}
    if kind == "dive":
        if g.S.get("expedition"):
            return {"ruin": ruin()}
        return diving("dive %d stop=rare" % times)
    if kind == "choose":
        return diving("choose %d" % int(req.get("n", 0)))
    if kind == "surface":
        return diving("surface")
    if kind == "buy":
        what = arg("bait") if arg("bait") in g.BAITS or arg("bait") == "oxygen" else "basic_worm"
        line = "buy %s %d" % (what, max(1, min(50, int(req.get("qty", 1)))))
    elif kind == "goto":
        line = "goto " + (arg("loc") if arg("loc") in g.LOCATIONS else "")
    elif kind == "sell":
        line = "sell all" if req.get("all") else "sell " + ident("id")
    elif kind == "sellItem":
        line = "sell item " + (arg("id") if arg("id") in g.ITEMS else "none")
    elif kind == "open":
        line = "open " + (arg("uid") if re.fullmatch(r"[A-Za-z0-9_\-]+", arg("uid")) else "none")
    elif kind == "lock":
        line = "%s %s" % ("lock" if req.get("on") else "unlock", ident("id"))
    elif kind == "name":
        line = "name %s %s" % (ident("id"), word("name"))
    elif kind == "tankPut":
        line = "tank put %s %s" % (tank("tank"), ident("id"))
    elif kind == "tankTake":
        line = "tank take " + ident("id")
    elif kind == "tankName":
        line = "tank name %s %s" % (tank("tank"), word("name"))
    else:
        return {"message": "不认识的操作"}
    return {"message": clean(g._run_one(line))}


def main():
    req = json.loads(sys.stdin.buffer.read().decode("utf-8") or "{}")
    load()
    result = act(req)
    g._save()
    result["state"] = state()
    sys.stdout.buffer.write(json.dumps(result, ensure_ascii=False).encode("utf-8"))


if __name__ == "__main__":
    main()

"""钓鱼游戏的外挂小插件：给鱼取名、鱼缸、安全锁。
和 fishing.py 放在一起，play.py / api.py 调 install(fishing) 生效；不改游戏引擎本体。
存档里多出来的东西：S["tanks"]（三个鱼缸：名字和鱼）、S["locked_species"]（整种上锁的鱼 id）、
鱼身上的 name（名字）和 locked（锁）。"""
import json

TANK_CAP = 20
TANKS = ("一号缸", "二号缸", "三号缸")
NAME_MAX = 12

HELP = """
【取名·鱼缸·安全锁】
  cmd('name <编号或鱼种名> <名字>')  给一条鱼取名（用鱼种名=渔篓里最新钓到、还没名字的那条）；取了名的鱼自动上锁。也能给改名
  cmd('tank')                      看三个鱼缸（每个最多 %d 条）
  cmd('tank put [缸号或缸名] <编号/名字/鱼种名> ...')  从渔篓放进鱼缸（不写缸就放进第一个有空位的）；缸里的鱼也能这样挪到别的缸
  cmd('tank take <编号/名字> ...')       从鱼缸捞回渔篓
  cmd('tank name <缸号> <名字>')    给鱼缸起名。缸里的鱼卖不掉
  cmd('lock <编号/名字/鱼种名/all>')     上锁：sell all 和 sell species 会跳过。锁鱼种名=这一种以后钓到的也锁
  cmd('unlock <编号/名字/鱼种名/all>')   解锁
没上锁、没取名、没放进鱼缸的鱼，sell all 照样会卖掉。""" % TANK_CAP


def install(g):
    """g 是 fishing 模块。重复调用只装一次。"""
    if getattr(g, "_KEEPER_ON", False):
        return
    g._KEEPER_ON = True

    def st():
        if "tanks" not in g.S:
            g.S["tanks"] = [{"name": x, "fish": []} for x in TANKS]
            g.S["tanks"][0]["fish"] = g.S.pop("tank", [])
        g.S.setdefault("locked_species", [])
        return g.S

    def tanked():
        return [c for t in st()["tanks"] for c in t["fish"]]

    def tank_of(word):
        for i, t in enumerate(st()["tanks"]):
            if word in (str(i + 1), t["name"]):
                return t
        return None

    def bad_name(new, skip=None):
        s = st()
        if not new or len(new) > NAME_MAX:
            return "名字要 1~%d 个字。" % NAME_MAX
        taken = [x.get("name") for x in s["catch_inventory"] + tanked() if x is not skip]
        taken += [t["name"] for t in s["tanks"] if t is not skip]
        if new in taken or new == "all" or new.isdigit() or new.startswith("c_") or g._by_id_or_name(g.FISH, new):
            return "这个名字不能用（和别的鱼、鱼缸、鱼种或编号撞了），换一个。"
        return ""

    def species(c):
        return g.FISH.get(c["fish_id"], {}).get("name", c["fish_id"])

    def species_id(word):
        f = g._by_id_or_name(g.FISH, word)
        # 没钓到过的鱼不认，免得靠试名字剧透
        return f["id"] if f and f["id"] in g.S["encyclopedia"] else None

    def locked(c):
        return bool(c.get("locked")) or c["fish_id"] in st()["locked_species"]

    def label(c):
        n = c.get("name")
        return "「%s」%s" % (n, species(c)) if n else species(c)

    def line(c, mark=True):
        lk = "　🔒" if mark and locked(c) else ""
        return "  %s　%s　%scm　%d点%s" % (c["instance_id"], label(c), c["size"], c["value"], lk)

    def find(word, pool):
        """编号 > 名字 > 鱼种（最新的、优先还没名字的）"""
        for c in pool:
            if c["instance_id"] == word or c.get("name") == word:
                return c
        fid = species_id(word)
        same = [c for c in pool if c["fish_id"] == fid]
        unnamed = [c for c in same if not c.get("name")]
        return (unnamed or same or [None])[-1]

    def do_name(args):
        s = st()
        if len(args) < 2:
            return "用法：name <编号或鱼种名> <名字>（编号看 inventory 或 tank）"
        c = find(args[0], s["catch_inventory"] + tanked())
        if not c:
            return "没找到这条鱼：%s（看 inventory 或 tank 里的编号）" % args[0]
        new = " ".join(args[1:]).strip("「」\"'“” ")
        err = bad_name(new, c)
        if err:
            return err
        old = c.get("name")
        c["name"] = new
        c["locked"] = True
        head = "「%s」改名叫「%s」了。" % (old, new) if old else "这条%s（%s）现在叫「%s」了。" % (species(c), c["instance_id"], new)
        return head + " 已自动上锁。"

    def do_tank(args):
        s = st()
        tanks = s["tanks"]
        sub = args[0].lower() if args else ""
        if sub == "name":
            t = tank_of(args[1]) if len(args) > 2 else None
            if not t:
                return "用法：tank name <缸号 1~3> <名字>"
            new = " ".join(args[2:]).strip("「」\"'“” ")
            err = bad_name(new, t)
            if err:
                return err
            old, t["name"] = t["name"], new
            return "「%s」现在叫「%s」了。" % (old, new)
        if sub not in ("put", "add", "take", "out"):
            out = []
            for i, t in enumerate(tanks):
                body = "\n".join(line(c, False) for c in t["fish"]) or "  （空）"
                out.append("【%d·%s】%d/%d\n%s" % (i + 1, t["name"], len(t["fish"]), TANK_CAP, body))
            return "\n".join(out)
        if s.get("expedition"):
            return "你还在水下远征中——上岸了再弄鱼缸。"
        words = args[1:]
        putting = sub in ("put", "add")
        target = tank_of(words[0]) if putting and words else None
        if target:
            words = words[1:]
        if not words:
            return "用法：tank put [缸号或缸名] <鱼> ... / tank take <鱼> ..."
        out = []
        for word in words:
            if not putting:
                c = find(word, tanked())
                if not c:
                    out.append("鱼缸里没找到：%s" % word)
                    continue
                next(t for t in tanks if c in t["fish"])["fish"].remove(c)
                s["catch_inventory"].append(c)
                out.append("把 %s 捞回了渔篓%s。" % (label(c), "（锁还在）" if locked(c) else "（没锁，sell all 会卖掉它）"))
                continue
            c = find(word, s["catch_inventory"])
            if not c and target:          # 渔篓里没有：当作从别的缸挪过来
                c = find(word, tanked())
            if not c:
                out.append("渔篓里没找到：%s" % word)
                continue
            dst = target or next((t for t in tanks if len(t["fish"]) < TANK_CAP), None)
            if not dst or (c not in dst["fish"] and len(dst["fish"]) >= TANK_CAP):
                out.append("鱼缸满了（每个 %d 条），换个缸或先 tank take 捞几条。" % TANK_CAP)
                break
            src = next((t["fish"] for t in tanks if c in t["fish"]), s["catch_inventory"])
            src.remove(c)
            dst["fish"].append(c)
            out.append("%s 游进了「%s」。" % (label(c), dst["name"]))
        return "\n".join(out) + "\n" + "　".join("%s %d/%d" % (t["name"], len(t["fish"]), TANK_CAP) for t in tanks)

    def do_lock(args, on):
        s = st()
        verb = "上锁" if on else "解锁"
        if not args:
            return "用法：%s <编号/名字/鱼种名/all>" % ("lock" if on else "unlock")
        out = []
        for word in args:
            if word == "all":
                for c in s["catch_inventory"]:
                    c["locked"] = on
                if not on:
                    s["locked_species"] = []
                out.append("渔篓里 %d 条全部%s了。" % (len(s["catch_inventory"]), verb))
                continue
            one = next((c for c in s["catch_inventory"] + tanked() if word in (c["instance_id"], c.get("name"))), None)
            if one:
                one["locked"] = on
                if not on and one["fish_id"] in s["locked_species"]:
                    out.append("%s 这一种是整种锁着的，要 unlock %s 才能卖。" % (label(one), species(one)))
                else:
                    out.append("%s %s了。" % (label(one), verb))
                continue
            fid = species_id(word)
            if not fid:
                out.append("没找到：%s" % word)
                continue
            if on and fid not in s["locked_species"]:
                s["locked_species"].append(fid)
            if not on:
                s["locked_species"] = [x for x in s["locked_species"] if x != fid]
                for c in s["catch_inventory"]:
                    if c["fish_id"] == fid and not c.get("name"):
                        c["locked"] = False
            out.append("%s 这一种%s了%s。" % (g.FISH[fid]["name"], verb, "（以后钓到的也锁）" if on else "（取了名的仍锁着）"))
        return "\n".join(out)

    orig_sell = g._c_sell

    def sell(target):
        s = st()
        target = (target or "").strip()
        inv = s["catch_inventory"]
        if target.startswith("item"):
            return orig_sell(target)
        if target != "all" and not target.startswith("species"):
            c = next((x for x in inv if target and target in (x["instance_id"], x.get("name"))), None)
            if not c:
                return orig_sell(target)
            if locked(c):
                return "🔒 %s 锁着，没卖。真要卖先 unlock %s。" % (label(c), c.get("name") or c["instance_id"])
            return orig_sell(c["instance_id"])
        if target.startswith("species"):
            word = target[len("species"):].lstrip(": ").strip()
            target = "species %s" % (species_id(word) or word)
            in_scope = [c for c in inv if c["fish_id"] == target.split(" ", 1)[1]]
        else:
            in_scope = list(inv)
        kept = [c for c in in_scope if locked(c)]
        if not kept:
            return orig_sell(target)
        s["catch_inventory"] = [c for c in inv if not locked(c)]
        out = orig_sell(target)
        s["catch_inventory"] = [c for c in inv if locked(c) or c in s["catch_inventory"]]
        names = "、".join(label(c) for c in kept[:6]) + ("…" if len(kept) > 6 else "")
        return out + "\n🔒 锁着的 %d 条没卖：%s" % (len(kept), names)

    def inv():
        s = st()
        fish = s["catch_inventory"]
        s["catch_inventory"] = []
        rest = orig_inv()          # 物品、宝箱、碎片还用原来的写法
        s["catch_inventory"] = fish
        blocks = []
        if fish:
            blocks.append("🐟 渔获（🔒=卖不掉）：\n" + "\n".join(line(c) for c in fish))
        if rest.startswith("【渔篓】"):
            blocks.append(rest.split("\n", 1)[1])
        if tanked():
            blocks.append("🫧 鱼缸里还养着 %d 条（tank 查看）" % len(tanked()))
        if not blocks:
            return "渔篓空空。去 cast 抛几竿吧。"
        return "【渔篓】（sell <编号>/sell all/sell species <鱼种>/sell item <物品id>；name 取名、tank put 入缸、lock 上锁）\n" + "\n".join(blocks)

    orig_inv = g._c_inv
    orig_run = g._run_one
    orig_state = g._state_json

    def run_one(text):
        parts = (text or "").strip().split()
        c = parts[0].lower() if parts else ""
        try:
            if c == "name":
                return do_name(parts[1:])
            if c == "tank":
                return do_tank(parts[1:])
            if c in ("lock", "unlock"):
                return do_lock(parts[1:], c == "lock")
        except Exception as e:
            return "这条指令没读懂（%s）。看 cmd('help')。" % e
        return orig_run(text)

    def state_json():
        base = orig_state()
        n = sum(len(t["fish"]) for t in g.S.get("tanks", []))
        if not n:
            return base
        j = json.loads(base[base.index("{"):])
        j["tank"] = n
        return "📊 " + json.dumps(j, ensure_ascii=False)

    g._c_sell = sell
    g._c_inv = inv
    g._run_one = run_one
    g._state_json = state_json
    g._HELP = g._HELP + "\n" + HELP

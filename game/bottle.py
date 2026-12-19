"""漂流瓶纸条：网页那边的人写，AI 钓鱼时捞到。
一张纸条一个文件，捞走靠改名，两边同时动也不会互相写花。和游戏自带的漂流瓶信无关。"""
import json, os, random, time
from datetime import datetime

DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "bottles")
MAX_LEN = 100       # 一张纸条最多几个字
MAX_FLOATING = 3    # 水里最多同时漂几张
CHANCE = 0.25       # 每一竿捞到的机会
SURE = 8            # 抛到第几竿还没捞到，就一定捞到


def _today():
    d = datetime.now()
    return "%d/%d" % (d.month, d.day)


def _names():
    try:
        return sorted(x for x in os.listdir(DIR) if x.endswith(".json"))
    except OSError:
        return []


def _read(name):
    try:
        with open(os.path.join(DIR, name), encoding="utf-8") as fh:
            return json.load(fh)
    except (OSError, ValueError):
        return None


def _write(name, note):
    path = os.path.join(DIR, name)
    with open(path + ".tmp", "w", encoding="utf-8") as fh:
        json.dump(note, fh, ensure_ascii=False)
    os.replace(path + ".tmp", path)


def _floating():
    return [x for x in _names() if x.endswith(".float.json")]


def listing(limit=20):
    """新的在前；got 为空＝还漂着。"""
    notes = (_read(x) for x in reversed(_names()[-limit:]))
    return [{"text": n["text"], "sent": n.get("sent", ""), "got": n.get("got", "")} for n in notes if n]


def throw(text, who):
    text = " ".join(str(text).split())[:MAX_LEN]
    if not text:
        return "纸条还是空的。"
    if len(_floating()) >= MAX_FLOATING:
        return "水里已经漂着 %d 张了，等捞走一张再写。" % MAX_FLOATING
    os.makedirs(DIR, exist_ok=True)
    _write("%d.float.json" % int(time.time() * 1000), {"text": text, "who": who, "sent": _today(), "tries": 0})
    return "扔进水里了。"


def catch(casts, rand=random.random):
    """AI 刚抛了 casts 竿，看有没有捞到最早那张纸条。一次最多捞一张。"""
    waiting = _floating()
    if casts <= 0 or not waiting:
        return ""
    name = waiting[0]
    note = _read(name)
    if not note:
        return ""
    for _ in range(casts):
        note["tries"] = note.get("tries", 0) + 1
        if rand() < CHANCE or note["tries"] >= SURE:
            done = name.replace(".float.json", ".got.json")
            try:
                os.rename(os.path.join(DIR, name), os.path.join(DIR, done))
            except OSError:
                return ""
            note["got"] = _today()
            _write(done, note)
            return "\n🍾 鱼线还缠上来一只小瓶子，里面是%s写给你的纸条：\n「%s」" % (note.get("who") or "钓友", note["text"])
    _write(name, note)
    return ""

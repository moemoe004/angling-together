"""每次调用单独跑一遍：现读最新的插件和存档，改钓鱼玩法不用重启常驻会话。指令从标准输入进。"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fishing
import keeper  # 取名、鱼缸、安全锁
import bottle  # 漂流瓶纸条
keeper.install(fishing)
line = sys.stdin.buffer.read().decode("utf-8")
fishing._load()
before = fishing.S["turn"]
out = fishing.cmd(line)
try:  # 纸条出问题不能连累钓鱼
    out += bottle.catch(fishing.S["turn"] - before)
except Exception:
    pass
sys.stdout.buffer.write(out.encode("utf-8"))  # Windows 默认编码装不下鱼和瓶子的符号

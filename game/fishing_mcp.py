"""钓鱼游戏的 MCP 小接口：只有一个工具 play_fishing(command)，把指令交给 fishing.py 的 cmd()。
游戏本体：https://github.com/tutusagi/ai-fishing-game（PolyForm Noncommercial 1.0.0，Copyright 2026 tutusagi）。
存档 fishing_save.json 在本文件同目录。"""
import os, subprocess, sys
PLAY = os.path.join(os.path.dirname(os.path.abspath(__file__)), "play.py")
try:
    from mcp.server.mcpserver import MCPServer as FastMCP  # mcp 2.x
except ImportError:
    from mcp.server.fastmcp import FastMCP  # mcp 1.x

mcp = FastMCP("fishing")

@mcp.tool()
def play_fishing(command: str) -> str:
    """玩文字钓鱼游戏。command 是一条指令，如 "status"、"cast 10"、"buy basic_worm 10; cast 10"、"goto"、"sell all"。先 "help" 看规则。
    还能给鱼取名（"name <编号或鱼种名> <名字>"）、养在三个鱼缸里（"tank"、"tank put <缸号> <编号>"、"tank take <名字>"、"tank name <缸号> <名字>"）、上安全锁（"lock <编号/鱼种名>"）。
    想留的鱼在 "sell all" 之前先取名、上锁或放进鱼缸。"""
    r = subprocess.run([sys.executable, "-B", PLAY], input=command.encode("utf-8"), capture_output=True, timeout=30)
    if r.returncode:
        return "钓鱼游戏出错了，这一步没做成。\n" + r.stderr.decode("utf-8", "replace")[-300:]
    return r.stdout.decode("utf-8", "replace")

if __name__ == "__main__":
    mcp.run()

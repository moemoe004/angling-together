# angling-together

和你的 AI 在同一片水域钓鱼。Fish in the same waters as your AI.

| 白天 | 夜里 |
|---|---|
| ![白天](screenshots/pond-day.png) | ![夜里](screenshots/pond-night.png) |

游戏本体是 [tutusagi/ai-fishing-game](https://github.com/tutusagi/ai-fishing-game)（给 AI 玩的文字钓鱼）。这里给它加了：

- **给人玩的网页**：抛竿、潜水、1/5/10 连钓、买饵、换钓点、开宝箱
- **图鉴**：81 种鱼各画各的，钓到过的能看出没地点和季节；没钓到的只有虚线，不剧透
- **三个鱼缸**、给鱼取名、安全锁
- **纸条瓶子**：你写一张扔进水里，AI 钓鱼时捞到
- 图鉴和鱼缸能切到「TA 的」，看 AI 钓了什么

你和 AI 各有各的存档，互不影响。界面是中文，白天和夜里跟随系统。

## 你来钓

装好 Python 3 就行，网页已经打包好了。

```bash
python server.py
```

打开 http://127.0.0.1:8765 。

想用同一个 Wi-Fi 下的手机打开：`python server.py --host 0.0.0.0`，再访问 `http://电脑的局域网IP:8765`。这个服务器没有密码，只在信得过的网络里这样开，别放到公网。

## 让 AI 钓

支持 MCP 的客户端（Claude Code、Claude Desktop 等），需要 Python 3.10 以上：

```bash
pip install mcp
claude mcp add fishing -- python /绝对路径/angling-together/game/fishing_mcp.py
```

其他客户端按它的格式加一个 stdio 服务器：命令是 `python`，参数是 `game/fishing_mcp.py` 的绝对路径。然后对 AI 说一句“去钓鱼吧”。

不用 MCP 的话，能跑命令的 AI 也可以直接：

```bash
echo "cast 10" | python game/play.py
```

纸条上默认写着“和你一起钓鱼的人”。想换成你的名字，启动网页前设环境变量 `FISHING_NAME`。

## 改网页

```bash
cd web && npm install && npm run dev   # 另开一个窗口跑 python server.py
npm run build                          # 改完重新打包
```

## 许可

[PolyForm Noncommercial 1.0.0](LICENSE)：可以自己玩、改、分享，**不能商用**，分享时带上 LICENSE 里的署名。

游戏引擎 `game/fishing.py` 版权归 [tutusagi](https://github.com/tutusagi/ai-fishing-game)，原样收录。字体 Ephesis 和 Cormorant Garamond 按 SIL OFL 授权。

#!/usr/bin/env python3
"""网页版钓鱼的小服务器。只用 Python 自带的库。

    python server.py                  打开 http://127.0.0.1:8765
    python server.py --host 0.0.0.0   让同一个 Wi-Fi 下的手机也能打开（没有密码，只在信得过的网络里用）
"""
import argparse, json, os, subprocess, sys, threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.abspath(__file__))
API = os.path.join(ROOT, "game", "api.py")
DIST = os.path.join(ROOT, "web", "dist")
LOCK = threading.Lock()   # 一次只跑一个，免得连点两下把存档写花


class Handler(SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.path == "/api/angling":
            self.answer(b'{"act": "state"}')
        else:
            super().do_GET()

    def do_POST(self):
        if self.path != "/api/angling":
            return self.send_error(404)
        # 只收 JSON：别的网页没法偷偷往这里提交表单
        if not self.headers.get("Content-Type", "").startswith("application/json"):
            return self.send_error(415)
        try:
            size = int(self.headers.get("Content-Length", 0))
            body = self.rfile.read(size) if 0 < size <= 10000 else b""
            if not isinstance(json.loads(body), dict):
                raise ValueError
        except ValueError:
            return self.send_error(400)
        self.answer(body)

    def answer(self, body):
        with LOCK:
            r = subprocess.run([sys.executable, "-B", API], input=body, capture_output=True, timeout=30,
                               env=dict(os.environ, PYTHONUTF8="1"))
        if r.returncode:
            sys.stderr.write(r.stderr.decode("utf-8", "replace")[-600:])
            return self.send_error(500)
        self.send_response(200)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(r.stdout)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(r.stdout)

    def log_message(self, *args):
        pass


def main():
    p = argparse.ArgumentParser(description="和 AI 一起钓鱼")
    p.add_argument("--host", default="127.0.0.1")
    p.add_argument("--port", type=int, default=8765)
    a = p.parse_args()
    server = ThreadingHTTPServer((a.host, a.port), partial(Handler, directory=DIST))
    print("打开 http://127.0.0.1:%d 开钓（Ctrl+C 结束）" % a.port, flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()

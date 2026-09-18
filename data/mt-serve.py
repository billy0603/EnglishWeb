# -*- coding: utf-8 -*-
"""開發用的小伺服器：服務專案根目錄，並且接受 POST 把結果寫成檔案。

瀏覽器裡的內建翻譯模型跑得出結果，但網頁沒辦法自己寫檔到專案目錄，
所以開一個只在本機聽的伺服器讓它 POST 回來。只在批次翻譯時用得到。

    python data/mt-serve.py            # 預設 http://localhost:8766
    然後開 http://localhost:8766/tools/translate-examples.html

POST /save?name=<檔名> 會寫到 data/<檔名>；檔名只允許英數與 .-_，
而且一定寫在 data/ 底下，避免路徑穿越。
"""
import io, os, re, sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
DATA = os.path.join(ROOT, "data")
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8766


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=ROOT, **kw)

    def do_POST(self):
        if not self.path.startswith("/save"):
            self.send_error(404); return
        m = re.search(r"[?&]name=([A-Za-z0-9._-]+)", self.path)
        if not m:
            self.send_error(400, "bad name"); return
        n = int(self.headers.get("Content-Length", 0))
        body = self.rfile.read(n).decode("utf-8")
        path = os.path.join(DATA, m.group(1))
        with io.open(path, "w", encoding="utf-8", newline="\n") as f:
            f.write(body)
        print("寫出 %s（%d bytes）" % (path, len(body.encode("utf-8"))))
        self.send_response(200)
        self.send_header("Content-Type", "text/plain; charset=utf-8")
        self.end_headers()
        self.wfile.write(("ok " + str(len(body))).encode("utf-8"))

    def log_message(self, *a):
        pass


print("root :", ROOT)
print("open : http://localhost:%d/tools/translate-examples.html" % PORT)
ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()

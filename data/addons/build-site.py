# -*- coding: utf-8 -*-
"""把單一檔案的 english-lab.html 拆成多頁網站 site/。

單檔版的問題是每次開啟都要解析 4.6 MB 的單字庫。拆開之後：
  assets/vocab.js   單字庫，瀏覽器快取一次，之後換頁都吃快取
  assets/vocab-stub.js  用不到單字庫的頁面（寫作、發音）載這個空殼，秒開
  assets/app.js     其餘全部程式（含所有 VIEWS）
  assets/app.css    樣式
  每個模組一頁 .html，導覽列點下去就是換頁；狀態仍存在同一個 localStorage。

執行：python data/addons/build-site.py
"""
import io, os, re, shutil, json

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SRC  = os.path.join(ROOT, "english-lab.html")
SITE = os.path.join(ROOT, "site")
ASSETS = os.path.join(SITE, "assets")

PAGES = [
    ("index",    "home",     u"總覽",        True),
    ("grammar",  "grammar",  u"文法",        True),
    ("vocab",    "vocab",    u"單字",        True),
    ("toeic",    "toeic",    u"多益 7000",   True),
    ("packs",    "packs",    u"主題單字包",  True),
    ("roots",    "roots",    u"字根字首",    False),
    ("phrases",  "phrases",  u"片語慣用語",  True),
    ("games",    "games",    u"練習遊戲",    True),
    ("review",   "review",   u"複習",        True),
    ("progress", "progress", u"進度",        True),
    ("reading",  "reading",  u"分級閱讀",    True),
    ("news",     "news",     u"每日新聞",    True),
    ("daily",    "daily",    u"每日一篇",    True),
    ("dialogue", "dialogue", u"情境會話",    True),
    ("discuss",  "discuss",  u"討論題目",    True),
    ("pron",     "pron",     u"發音實驗室",  False),
    ("writing",  "writing",  u"寫作教室",    False),
    ("exam",     "exam",     u"考試模擬",    True),
    # v18：使用者頁只讀 localStorage 裡的進度，用不到單字庫
    ("users",    "users",    u"使用者",      False),
]
PAGEPATH = dict((view, ("index.html" if name == "index" else name + ".html"))
                for name, view, _t, _v in PAGES)

src = io.open(SRC, encoding="utf-8").read()

# ── 1. 切出三塊：head 的 link、shell 標記、script ──────────
i_style = src.index("<style>")
j_style = src.index("</style>") + len("</style>")
head = src[:i_style]                       # meta charset + title + 字型 link
css  = src[i_style + len("<style>"):src.index("</style>")]

i_script = src.index("<script>")
shell = src[j_style:i_script].strip()      # <div class="shell">...</div> + toast
script = src[i_script + len("<script>"):src.rindex("</script>")]

# 標題：原檔的 <title>英文練功房</title> 之外的 link 全部保留
head_links = "\n".join(l for l in head.splitlines()
                       if l.strip().startswith("<link") or "preconnect" in l)

# ── 2. 把單字庫抽出來 ─────────────────────────────────────
i_v = script.index("const VOCAB = ")
j_v = script.index("\nconst GRAMMAR = ", i_v)
vocab_js = script[i_v:j_v].strip()
if not vocab_js.endswith(";"):
    vocab_js += ";"
app_js = script[:i_v] + script[j_v:]

# ── 3. 換頁用的 go() 覆寫 ─────────────────────────────────
boot = 'go(S.view in VIEWS ? S.view : "home");'
assert app_js.count(boot) == 1, "找不到啟動時的 go()"
router = u"""
/* ══════════════════════════════════════════════════════════
   多頁版的路由：一頁一個 view。要求的 view 不是本頁的，就換頁。
   狀態（S）存在同一個 localStorage，所以換頁不會掉進度。
   ══════════════════════════════════════════════════════════ */
const PAGEPATH = %s;
const PAGEVIEW = window.PAGEVIEW || "home";
const _goSite = go;
go = function(v){
  if(v === PAGEVIEW || !PAGEPATH[v]) return _goSite(v);
  S.view = v; save();
  if(TTS.ok) try{ speechSynthesis.cancel(); }catch(e){}
  location.href = PAGEPATH[v];
};
go(PAGEVIEW in VIEWS ? PAGEVIEW : "home");
""" % json.dumps(PAGEPATH, ensure_ascii=False)
app_js = app_js.replace(boot, router)

# ── 4. 寫檔 ───────────────────────────────────────────────
# 只清內容、不刪 site 目錄本身：Windows 上只要有人（例如開著本機伺服器的
# 終端機）把工作目錄設在 site，rmtree 就會 WinError 32 整個建置失敗。
if os.path.isdir(SITE):
    for name in os.listdir(SITE):
        p = os.path.join(SITE, name)
        shutil.rmtree(p) if os.path.isdir(p) else os.remove(p)
else:
    os.makedirs(SITE)
os.makedirs(ASSETS, exist_ok=True)

def wr(path, text):
    with io.open(path, "w", encoding="utf-8", newline="\n") as f:
        f.write(text)

wr(os.path.join(ASSETS, "app.css"), css)
wr(os.path.join(ASSETS, "app.js"), app_js)
wr(os.path.join(ASSETS, "vocab.js"), vocab_js + "\n")
wr(os.path.join(ASSETS, "vocab-stub.js"),
   u"/* 這一頁用不到單字庫，載空殼讓頁面秒開 */\nconst VOCAB = {L1:[],L2:[],L3:[]};\n")

PAGE_TMPL = u"""<meta charset="utf-8">
<title>%(title)s · 英文練功房</title>
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
%(links)s
<link rel="stylesheet" href="assets/app.css">

%(shell)s

<script>window.PAGEVIEW = "%(view)s";</script>
<script src="assets/%(vocab)s"></script>
<script src="assets/app.js"></script>
"""

for name, view, title, needs_vocab in PAGES:
    wr(os.path.join(SITE, name + ".html"), PAGE_TMPL % {
        "title": title,
        "links": head_links,
        "shell": shell,
        "view": view,
        "vocab": "vocab.js" if needs_vocab else "vocab-stub.js",
    })

def kb(p):
    return os.path.getsize(p) / 1024.0

print("site/            :", SITE)
print("pages            :", len(PAGES))
print("assets/app.js    : %.0f KB" % kb(os.path.join(ASSETS, "app.js")))
print("assets/app.css   : %.0f KB" % kb(os.path.join(ASSETS, "app.css")))
print("assets/vocab.js  : %.0f KB（只有需要的頁面才載）" % kb(os.path.join(ASSETS, "vocab.js")))
print("每頁 html        : %.0f KB" % kb(os.path.join(SITE, "index.html")))
print("單檔版           : %.0f KB（仍然可用，離線隨身版）" % kb(SRC))

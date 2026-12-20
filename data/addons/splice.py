# -*- coding: utf-8 -*-
"""把 addons 併進 english-lab.html。可重複執行：每次都從 backup 重建。

v3 新增：
  片語 / 搭配詞 / 慣用語庫、情境會話、寫作教室、發音實驗室、考試模擬
  另外補 16 篇分級閱讀與 14 課文法。
v5 新增：
  主題單字包（12 包 144 字）、字根字首（24 / 18 / 12）
  三個新遊戲（主題速測、字根拆解、對話排序）
  另外補 12 場情境會話與 12 篇分級閱讀。
"""
import io, json, glob, os, sys, re

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SRC  = os.path.join(ROOT, "english-lab.backup-20260824.html")
DST  = os.path.join(ROOT, "english-lab.html")
HERE = os.path.dirname(os.path.abspath(__file__))

def rd(p):
    with io.open(p, encoding="utf-8") as f: return f.read()

def jload(name):
    return json.load(io.open(os.path.join(HERE, name), encoding="utf-8"))

def jsconst(name, obj):
    return "const %s = %s;\n\n" % (name, json.dumps(obj, ensure_ascii=False, separators=(",", ":")))

src = rd(SRC)
n0 = len(src)

# ── 1. 閱讀資料（原 24 篇 + 新增 16 篇）─────────────────────
arts = []
for lv in ("a2", "b1", "b2", "c1"):
    arts += jload("reading-%s.json" % lv)
extra_arts = (jload("reading-more1.json") + jload("reading-more2.json")
              + jload("reading-more3.json"))
arts += extra_arts
reading_js = jsconst("READING", arts)

# ── 2. 新遊戲登錄（v2 的三個）─────────────────────────────
games_js = u"""GAMES.push(
 {id:"dictate", name:"聽力聽打", en:"Dictation", desc:"聽一句英文，把整句打出來，系統逐詞告訴你漏了哪個字。", skill:"listening",
  glyph:'<path d="M4 13a8 8 0 1 1 16 0"/><path d="M4 13v3a2 2 0 0 0 2 2h1v-5H4z"/><path d="M20 13v3a2 2 0 0 1-2 2h-1v-5h3z"/>'},
 {id:"cloze", name:"克漏字", en:"Cloze", desc:"例句挖掉一個字，從四個選項選回去，練的是搭配詞。", skill:"vocab",
  glyph:'<path d="M3 12h5M16 12h5M3 6h18M3 18h18"/><rect x="9.5" y="9.5" width="5" height="5" rx="1"/>'},
 {id:"trans", name:"中翻英", en:"Translate", desc:"看中文寫英文，寫完跟參考句逐詞對照。", skill:"grammar",
  glyph:'<path d="M4 8h12M12 4l4 4-4 4"/><path d="M20 16H8M12 20l-4-4 4-4"/>'}
);

"""

addons  = rd(os.path.join(HERE, "lab-addons.js"))
css     = rd(os.path.join(HERE, "lab-addons.css"))
modules = rd(os.path.join(HERE, "lab-modules.js"))
css3    = rd(os.path.join(HERE, "lab-modules.css"))
backup  = rd(os.path.join(HERE, "lab-backup.js"))
css4    = rd(os.path.join(HERE, "lab-backup.css"))
packs   = rd(os.path.join(HERE, "lab-packs.js"))
css5    = rd(os.path.join(HERE, "lab-packs.css"))
news    = rd(os.path.join(HERE, "lab-news.js"))
css6    = rd(os.path.join(HERE, "lab-news.css"))
vocabx  = rd(os.path.join(HERE, "lab-vocab.js"))
trans   = rd(os.path.join(HERE, "lab-translate.js"))
css8    = rd(os.path.join(HERE, "lab-translate.css"))
toeic   = rd(os.path.join(HERE, "lab-toeic.js"))
css9    = rd(os.path.join(HERE, "lab-toeic.css"))
pics    = rd(os.path.join(HERE, "lab-pics.js"))
css10   = rd(os.path.join(HERE, "lab-pics.css"))
webpic  = rd(os.path.join(HERE, "lab-webpic.js"))
css12   = rd(os.path.join(HERE, "lab-webpic.css"))
discuss = rd(os.path.join(HERE, "lab-discuss.js"))
css15   = rd(os.path.join(HERE, "lab-discuss.css"))
speak   = rd(os.path.join(HERE, "lab-speak.js"))
css17   = rd(os.path.join(HERE, "lab-speak.css"))
users   = rd(os.path.join(HERE, "lab-users.js"))
portable = rd(os.path.join(HERE, "lab-portable.js"))
css18   = rd(os.path.join(HERE, "lab-users.css"))
keys    = rd(os.path.join(HERE, "lab-keys.js"))
css20   = rd(os.path.join(HERE, "lab-keys.css"))
mobile  = rd(os.path.join(HERE, "lab-mobile.js"))
css21   = rd(os.path.join(HERE, "lab-mobile.css"))

# ── 3. v3 的資料層 ────────────────────────────────────────
phrases = {
    "verb":   jload("ph-verb.json"),
    "colloc": jload("ph-colloc.json"),
    "idiom":  jload("ph-idiom.json"),
}
# 情境會話：原 12 場 ＋ 12 場 ＋ v11 的 36 場（職場 12／社交 8／校園 8／旅行 8）
dialogues_new = (jload("dialogues-work.json") + jload("dialogues-social.json")
                 + jload("dialogues-campus.json") + jload("dialogues-travel.json"))
dialogues = jload("dialogues.json") + jload("dialogues-more.json") + dialogues_new
data3_js = (jsconst("PHRASES", phrases)
            + jsconst("DIALOGUES", dialogues)
            + jsconst("WRITING", jload("writing.json"))
            + jsconst("PRON", jload("pron.json"))
            + jsconst("EXAMS", jload("exam.json")))

# ── v5 的資料層 ───────────────────────────────────────────
# 主題單字包：手寫的 12 包 ＋ v14 由 Wiktionary 主題分類切出來的
wordpacks = jload("wordpacks.json")
wordpacks_new = jload("wordpacks-more.json")
# v16：職業別的八包是手寫的 —— 棧板、揀貨、交班、瀏海這些字通用單字庫裡
# 本來就沒有，自動選字只會撈到近義詞，所以連例句與用法提醒一起寫。
wordpacks_job = jload("wordpacks-jobs.json")
# v16：用英文介紹台灣。這兩包的重點不是單字，是「一句話解釋得清楚」——
# 夜市、健保、戶籍、鬼月都沒有現成的英文對應詞，用法提醒寫的就是那一句。
wordpacks_tw = jload("wordpacks-taiwan.json")
wordpacks = wordpacks + wordpacks_new + wordpacks_job + wordpacks_tw
# 字根字首：原 24/18/12 ＋ v13 新增 26/14/12
roots     = jload("roots.json")
roots_new = jload("roots-more.json")
for _k in ("root", "prefix", "suffix"):
    roots[_k] = roots[_k] + roots_new[_k]
data5_js  = jsconst("WORDPACKS", wordpacks) + jsconst("ROOTS", roots)

# ── v8：OpenCC 的台灣用詞表，給內建翻譯的輸出做後處理 ──────
twterms  = jload("tw-terms.json")
data8_js = jsconst("TWTERMS", twterms)

# ── v9：多益必考單字 7000（名單由 data/build-toeic.mjs 產出）──────
toeic7000 = jload("toeic7000.json")
data9_js  = jsconst("TOEIC7000", toeic7000)

# ── v10：單字圖示（名單由 data/build-emoji.mjs 產出）─────────────
wordpics  = jload("wordpics.json")
data10_js = jsconst("WORDPICS", wordpics)

# ── v15：討論題目 ────────────────────────────────────────────────
discuss_data = jload("discuss-life.json") + jload("discuss-society.json")
data15_js = jsconst("DISCUSS", discuss_data)

# v9 的題池掛鉤：exPool 定義在 lab-addons.js 裡，而那支是整檔插進去的，
# 所以要在插進去之前先改它的 return（gamePool 在基底檔，走下面的 pool_reps）。
_ex_old = ("  return core.concat(ws.filter(w => !w.k)"
           ".sort((a,b) => (a.f || 999999) - (b.f || 999999)));")
assert addons.count(_ex_old) == 1, "找不到 exPool 的 return"
addons = addons.replace(_ex_old,
    "  return toeicHookEx(core.concat(ws.filter(w => !w.k)"
    ".sort((a,b) => (a.f || 999999) - (b.f || 999999))));")

# 文法課：把新增的 14 課併進既有的 GRAMMAR
# 文法：原 36 課 ＋ 14 課 ＋ v13 新增 30 課
gextra = jload("grammar-extra.json")
gmore  = jload("grammar-more.json")
for _k in gmore:
    gextra[_k] = gextra.get(_k, []) + gmore[_k]
grammar_js = (jsconst("GRAMMAR_EXTRA", gextra)
              + u"Object.keys(GRAMMAR_EXTRA).forEach(k => { "
                u"if(GRAMMAR[k]) GRAMMAR[k] = GRAMMAR[k].concat(GRAMMAR_EXTRA[k]); });\n\n")

# ── 4. 補上 meta charset ──────────────────────────────────
# 原檔沒有宣告編碼，用 http 開啟時瀏覽器會猜錯，整個 script 會因為
# 中文字串壞掉而拋 SyntaxError。宣告出來才不必依賴瀏覽器猜。
if "charset" not in src[:400].lower():
    assert src.startswith("<title>")
    src = '<meta charset="utf-8">\n' + src

# v21：沒有 viewport，手機會把整頁當成 980px 寬的桌機版縮小顯示。
# viewport-fit=cover 讓 lab-mobile.css 的 env(safe-area-inset-*) 在 iPhone 上有值。
if "viewport" not in src[:600]:
    assert src.count("</title>\n") == 1
    src = src.replace("</title>\n", "</title>\n<meta name=\"viewport\" "
                      "content=\"width=device-width, initial-scale=1, viewport-fit=cover\">\n", 1)

# ── 5. CSS 插在 </style> 前 ───────────────────────────────
assert src.count("</style>") == 1
src = src.replace("</style>", "\n" + css + "\n" + css3 + "\n" + css4
                  + "\n" + css5 + "\n" + css6 + "\n" + css8 + "\n" + css9
                  + "\n" + css10 + "\n" + css12 + "\n" + css15 + "\n" + css17
                  + "\n" + css18 + "\n" + css20 + "\n" + css21 + "\n</style>")

# ── 6. 導覽列 ─────────────────────────────────────────────
def navbtn(view, label, path):
    return ('      <button data-view="%s"><svg class="ico" viewBox="0 0 24 24">%s</svg>%s</button>\n'
            % (view, path, label))

def navgroup(title, items):
    out = '      <div class="nav-en" style="margin-top:14px">%s</div>\n' % title
    for view, label, path in items:
        out += navbtn(view, label, path)
    return out

vocab_btn = ('      <button data-view="vocab"><svg class="ico" viewBox="0 0 24 24">'
             '<rect x="3" y="6" width="14" height="13" rx="2"/>'
             '<path d="M7 3h11a2 2 0 0 1 2 2v11M7 11h6M7 15h4"/></svg>單字</button>\n')
assert src.count(vocab_btn) == 1, "找不到單字按鈕"
src = src.replace(vocab_btn, vocab_btn
    + navbtn("toeic", "多益 7000",
             '<path d="M4 5h13a2 2 0 0 1 2 2v12H6a2 2 0 0 1-2-2z"/><path d="M8 9h7M8 13h5"/>'
             '<path d="M16.5 15.5 18 17l3-3.5"/>')
    + navbtn("packs", "主題單字包",
             '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9h10M7 13h6"/>'
             '<circle cx="17" cy="14.5" r="2"/>')
    + navbtn("roots", "字根字首",
             '<path d="M12 3v7M12 10 6 15v6M12 10l6 5v6"/><circle cx="12" cy="3" r="1.6"/>')
    + navbtn("phrases", "片語慣用語",
             '<path d="M4 6h10M4 12h16M4 18h7"/><circle cx="18.5" cy="6" r="2.2"/>'))

prog_btn = '      <button data-view="progress"><svg class="ico" viewBox="0 0 24 24"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>進度</button>\n'
assert src.count(prog_btn) == 1, "找不到進度按鈕"
review_btn = ('      <button data-view="review"><svg class="ico" viewBox="0 0 24 24">'
              '<path d="M20.5 12a8.5 8.5 0 1 1-2.5-6"/><path d="M20.5 3.5v4.5H16"/>'
              '<path d="M12 8v4l3 2"/></svg>複習</button>\n')
read_group = ('      <div class="nav-en" style="margin-top:14px">Read</div>\n'
              '      <button data-view="reading"><svg class="ico" viewBox="0 0 24 24">'
              '<path d="M12 6.5S9.5 4.5 4 5v13c5.5-1.5 8 1 8 1s2.5-2.5 8-1V5c-5.5-.5-8 1.5-8 1.5z"/>'
              '<path d="M12 6.5V20"/></svg>分級閱讀</button>\n'
              '      <button data-view="news"><svg class="ico" viewBox="0 0 24 24">'
              '<path d="M4 5h13v14H5a1 1 0 0 1-1-1z"/><path d="M17 9h3v8a2 2 0 0 1-3 1.7"/>'
              '<path d="M7 8.5h7M7 12h7M7 15.5h4"/></svg>每日新聞</button>\n'
              '      <button data-view="daily"><svg class="ico" viewBox="0 0 24 24">'
              '<rect x="3" y="5" width="18" height="15" rx="2"/><path d="M7 9.5h5M7 13h10M7 16.5h10"/>'
              '</svg>每日一篇</button>\n')
speak_group = navgroup("Speak", [
    ("dialogue", "情境會話",
     '<path d="M7 15H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>'
     '<rect x="8" y="9" width="13" height="9" rx="2"/><path d="M12 18v3l3-3"/>'),
    ("discuss", "討論題目",
     '<path d="M7 15H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>'
     '<rect x="8" y="9" width="13" height="9" rx="2"/><path d="M11.5 13.5h6M11.5 15.5h3"/>'),
    ("pron", "發音實驗室",
     '<path d="M4 12h3l2-5 2 10 2-7 2 4h5"/>'),
])
write_group = navgroup("Write", [
    ("writing", "寫作教室",
     '<path d="M4 20h4L20 8l-4-4L4 16z"/><path d="M14 6l4 4"/>'),
])
exam_group = navgroup("Exam", [
    ("exam", "考試模擬",
     '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h4"/>'),
])
# v18：多使用者。放在最後一組，因為它不是學習內容，是「這台電腦上是誰在練」
you_group = navgroup("You", [
    ("users", "使用者",
     '<path d="M4 20v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1"/><circle cx="12" cy="7" r="3.6"/>'),
])
src = src.replace(prog_btn, review_btn + prog_btn + read_group + speak_group + write_group
                  + exam_group + you_group)

# ── 6b. 練習範圍：從「精選 63 ＋ 高頻 600」擴到詞頻門檻內的全部 ──
# 題池、單字頁篩選、進度條三處都要跟著改，否則會出現
# 「遊戲抽得到、進度條卻不算」這種對不起來的狀況。
pool_reps = [
    # 題池：固定 600 筆改成詞頻門檻（POOLMAX 定義在 lab-vocab.js）
    ("/* 遊戲取題池：精選字 + 該級最高頻的 600 字。",
     "/* 遊戲取題池：精選字 + 詞頻門檻內的字（見 lab-vocab.js 的 POOLMAX）。"),
    ("const rest = ws.filter(w => !w.k).sort((a,b) => (a.f || 999999) - (b.f || 999999)).slice(0, 600);",
     "const rest = ws.filter(w => !w.k && (w.f || 9e5) <= POOLMAX[S.level])"
     ".sort((a,b) => (a.f || 999999) - (b.f || 999999));"),
    # 拼字挑戰會顯示音標，沒有音標的字別抽進來
    ("const set = pick(gamePool().filter(w => w.w.length >= 4), 6);",
     "const set = pick(gamePool().filter(w => w.w.length >= 4 && w.ipa), 6);"),
    # 單字頁：多一個「練習範圍」篩選
    ("if(S.coreOnly) ws = ws.filter(w => w.k);",
     "if(S.coreOnly) ws = ws.filter(w => w.k);\n  if(S.poolOnly) ws = ws.filter(w => inPool(w));"),
    ('<button class="chip-btn" id="onlyNew" aria-pressed="${!!S.onlyNew}">只看未熟記</button>',
     '<button class="chip-btn" id="poolOnly" aria-pressed="${!!S.poolOnly}">練習範圍'
     '<span class="mono">${count(w => inPool(w))}</span></button>\n'
     '      <button class="chip-btn" id="onlyNew" aria-pressed="${!!S.onlyNew}">只看未熟記</button>'),
    ('document.getElementById("coreOnly").onclick = () => { S.coreOnly = !S.coreOnly; '
     'S.cardIndex[S.level] = 0; save(); go("vocab"); };',
     'document.getElementById("coreOnly").onclick = () => { S.coreOnly = !S.coreOnly; '
     'S.cardIndex[S.level] = 0; save(); go("vocab"); };\n'
     '  document.getElementById("poolOnly").onclick = () => { S.poolOnly = !S.poolOnly; '
     'S.cardIndex[S.level] = 0; save(); go("vocab"); };'),
    # 總覽：進度條改用練習範圍當分母
    ("const coreTotal = core.length;\n"
     "  const coreKnown = core.filter(x => S.known[S.level + \":\" + x.w]).length;",
     "const pool = poolOf(S.level);\n"
     "  const coreTotal = pool.length;\n"
     "  const coreKnown = pool.filter(x => S.known[S.level + \":\" + x.w]).length;"),
    ("<h2>精選字進度</h2>", "<h2>練習範圍進度</h2>"),
    ("${lv().zh}精選 ${coreTotal} 字，已熟記 ${coreKnown} 個",
     "${lv().zh}練習範圍 ${coreTotal} 字，已熟記 ${coreKnown} 個"),
    # 進度頁：同一個分母
    ("const core = VOCAB[l.id].filter(w => w.k);", "const core = poolOf(l.id);"),
    ("<h2>精選字熟記率</h2>", "<h2>練習範圍熟記率</h2>"),
    # 練習遊戲頁的說明要跟著改，不然還寫著 600
    # 例句來源多一種 m：句子取自 Tatoeba（人寫），中譯是瀏覽器內建模型翻的
    ('const ESRC = {k:"手寫例句", t:"例句來自 Tatoeba 語料庫（人工撰寫與翻譯）", a:"例句由 AI 產生"};',
     'const ESRC = {k:"手寫例句", t:"例句來自 Tatoeba 語料庫（人工撰寫與翻譯）", '
     'm:"例句來自 Tatoeba 語料庫，中譯由瀏覽器內建模型翻譯", a:"例句由 AI 產生"};'),
    # 例句來源標示：Tatoeba 有些句子沒有中譯，標籤別說「與翻譯」
    ('<div class="note">${ESRC[w.es] || ESRC.k}</div>',
     '<div class="note">${w.es === "t" && !w.ez '
     '? "例句來自 Tatoeba 語料庫（人工撰寫，這一句沒有中譯）" '
     ': (ESRC[w.es] || ESRC.k)}</div>'),
    (u"單字類遊戲的題目取自該程度的<b>精選字與最高頻 600 字</b>，不會從整個單字庫亂抽 ——",
     u"單字類遊戲的題目取自該程度的<b>練習範圍</b>（字形乾淨、有中譯，且詞頻排名在門檻內的字，"
     u"三級合計一萬三千多字），不會從整個單字庫亂抽 ——"),
]
for old, new in pool_reps:
    assert src.count(old) == 1, "pool replacement not unique/found: %r" % old[:60]
    src = src.replace(old, new)

# ── 6c. v9：多益 7000 ─────────────────────────────────────
# 名單本身是資料，但它要能影響三個地方才算真的接進來：
# 遊戲題池、單字頁的篩選、單字卡上的考試標籤。
toeic_reps = [
    # 遊戲題池：TFOCUS 或「只練多益 7000」時換一份池子
    ("  return core.concat(rest);", "  return toeicHook(core.concat(rest));"),
    # 單字頁篩選：接在練習範圍後面
    ("  if(S.poolOnly) ws = ws.filter(w => inPool(w));",
     "  if(S.poolOnly) ws = ws.filter(w => inPool(w));\n"
     "  if(S.toeicOnly) ws = ws.filter(w => isToeic(w));"),
    # 單字頁篩選鈕
    ('<button class="chip-btn" id="poolOnly" aria-pressed="${!!S.poolOnly}">練習範圍',
     '<button class="chip-btn" id="toeicOnly" aria-pressed="${!!S.toeicOnly}">多益 7000'
     '<span class="mono">${count(w => isToeic(w))}</span></button>\n'
     '      <button class="chip-btn" id="poolOnly" aria-pressed="${!!S.poolOnly}">練習範圍'),
    # 考試標籤：多一個多益（EXAMLABEL 的第二行就夠唯一，不必連第一行一起比）
    ('toefl:"TOEFL", ielts:"IELTS", gre:"GRE"};',
     'toefl:"TOEFL", ielts:"IELTS", gre:"GRE", toeic:"多益"};'),
]
for old, new in toeic_reps:
    assert src.count(old) == 1, "toeic replacement not unique/found: %r" % old[:60]
    src = src.replace(old, new)

# ── 6d. v10：單字圖示 ─────────────────────────────────────
# 圖示要出現在使用者本來就會看的地方，不是另開一頁：
# 單字卡正面、單字清單、單字頁的篩選鈕。
pic_reps = [
    # 單字卡正面：圖放在大字上面
    ('      <div class="row" style="gap:12px">' + chr(10) +
     '        <div class="bigword">${esc(w.w)}</div>',
     '      ${picBlock(w)}' + chr(10) +
     '      <div class="row" style="gap:12px">' + chr(10) +
     '        <div class="bigword">${esc(w.w)}</div>'),
    # 單字清單：字前面帶一個小圖
    ('<span class="dot"></span><b>${esc(w.w)}</b>',
     '<span class="dot"></span>${picTag(w)}<b>${esc(w.w)}</b>'),
    # 單字頁篩選：只看有圖的字
    ('  if(S.toeicOnly) ws = ws.filter(w => isToeic(w));',
     '  if(S.toeicOnly) ws = ws.filter(w => isToeic(w));' + chr(10) +
     '  if(S.picOnly) ws = ws.filter(w => hasPic(w));'),
    # 單字頁篩選鈕
    ('<button class="chip-btn" id="toeicOnly" aria-pressed="${!!S.toeicOnly}">多益 7000',
     '<button class="chip-btn" id="picOnly" aria-pressed="${!!S.picOnly}">有圖'
     '<span class="mono">${count(w => hasPic(w))}</span></button>' + chr(10) +
     '      <button class="chip-btn" id="toeicOnly" aria-pressed="${!!S.toeicOnly}">多益 7000'),
]
for old, new in pic_reps:
    assert src.count(old) == 1, "pic replacement not unique/found: %r" % old[:60]
    src = src.replace(old, new)

# ── 6e. v18：多使用者 ─────────────────────────────────────
# 只改一行：進度的 localStorage 鍵從 const 變成 let。
# 切換使用者就是「換 KEY 再 load() 一次」，所有讀寫進度的程式都不用動，
# 既有的每一個模組（複習、多益、單字包、新聞…）自動就跟著分開了。
old_key = 'const KEY = "eng-lab-v1";'
assert src.count(old_key) == 1, "找不到 localStorage 的 KEY"
src = src.replace(old_key,
    'let KEY = "eng-lab-v1";   /* v18：開機時由 lab-users.js 指到「目前使用者」的鍵 */')

# ── 7. 讓 openGame 走可擴充的派發表 ───────────────────────
old_disp = '({match:playMatch, quiz:playQuiz, build:playBuild, spell:playSpell, rush:playRush})[id](document.getElementById("stage"));'
assert src.count(old_disp) == 1, "找不到 openGame 的派發表"
src = src.replace(old_disp, 'GAMEFN[id](document.getElementById("stage"));')

# ── 8. 進度頁改成四項能力；文案跟著現在的規模更新 ─────────
reps = [
    ('${["grammar","vocab"].map(k => `<div class="skill">',
     '${SKILLKEYS.map(k => `<div class="skill">'),
    ('<span class="n">${k === "grammar" ? "文法判斷" : "單字辨義"}</span>',
     '<span class="n">${SKILLNAME[k]}</span>'),
    ('<div class="v">${S.skill.grammar.t + S.skill.vocab.t}</div>',
     '<div class="v">${SKILLKEYS.reduce((n,k) => n + S.skill[k].t, 0)}</div>'),
    # 鍵盤快捷鍵：現在有十二個遊戲，一到九用數字鍵
    ('if("1234".includes(e.key)', 'if("123456789".includes(e.key)'),
    ('const c = cards[+e.key - 1];', 'const c = cards[+e.key - 1];'),
    # 成就說明跟著更新
    (u'{m:"🎮", n:"全項挑戰", d:"四種遊戲都玩過一次"', u'{m:"🎮", n:"全項挑戰", d:"十六種遊戲都玩過一次"'),
]
for old, new in reps:
    assert src.count(old) == 1, "replacement not unique/found: %r" % old[:60]
    src = src.replace(old, new)

# 進度頁的副標：v4 補上備份後，「換裝置就重新開始」不再是全部的事實
assert src.count(u"紀錄存在這台裝置的瀏覽器裡，換裝置或清除瀏覽資料就會重新開始。") == 1
src = src.replace(u"紀錄存在這台裝置的瀏覽器裡，換裝置或清除瀏覽資料就會重新開始。",
                  u"紀錄存在這台裝置的瀏覽器裡，沒有帳號也不上傳。要換電腦，先到頁面最下面的「備份與還原」匯出一份帶走。")

# ── 9. 練習遊戲頁的文案：現在是十二種玩法 ─────────────────
assert src.count(u"五種玩法") == 1
src = src.replace(u"五種玩法", u"十六種玩法")
anchor = u"<li><b>拼字挑戰</b>"
i = src.index(anchor)
j = src.index(u"</li>", i) + len(u"</li>")
tips = (u"\n         <li><b>聽力聽打</b>是唯一逼你聽出連音與弱讀的練法，先聽兩遍再看逐字稿。</li>"
        u"\n         <li><b>克漏字</b>練的是搭配詞：這個位置母語者會放哪個字。</li>"
        u"\n         <li><b>中翻英</b>先自己寫，再跟參考句對照；分數低不一定是錯，看差在哪。</li>"
        u"\n         <li><b>片語選填</b>的干擾項都是同類片語，硬背中文沒用，要看句子要的是哪個動作。</li>"
        u"\n         <li><b>角色扮演</b>把對話裡你那一方遮起來，練的是「輪到你講」時的反應速度。</li>"
        u"\n         <li><b>病句診所</b>專收台灣人最常寫錯的句子，點出錯字後記原因，不要只記正確版本。</li>"
        u"\n         <li><b>最小對比</b>是聽力的地基：ship 和 sheep 分不出來，聽力再練也是猜的。</li>"
        u"\n         <li><b>主題速測</b>的干擾項都是同一包的字，逼你分辨近義，不是靠排除法。</li>"
        u"\n         <li><b>字根拆解</b>不是要你背字根表，是要你看到生字時願意先拆再猜。</li>"
        u"\n         <li><b>對話排序</b>練的是接話邏輯：問句後面接什麼、哪個字被下一句接走。</li>")
src = src[:j] + tips + src[j:]

# ── 10. 主程式插在「啟動」之前，並在 load() 後跑 migrate() ─
marker = "/* ══════════════════════════════════════════════════════════\n   啟動"
assert src.count(marker) == 1, "找不到啟動區塊"
block = ("/* ══════════════════════════════════════════════════════════\n"
         "   以下為附加模組 v2（閱讀資料、三個新遊戲、複習與每日一篇）\n"
         "   ══════════════════════════════════════════════════════════ */\n"
         + reading_js + games_js + addons + "\n\n"
         + "/* ══════════════════════════════════════════════════════════\n"
           "   以下為附加模組 v3（片語庫、情境會話、寫作、發音、考試）\n"
           "   ══════════════════════════════════════════════════════════ */\n"
         + data3_js + grammar_js + modules + "\n\n"
         + "/* ══════════════════════════════════════════════════════════\n"
           "   以下為附加模組 v4（進度備份與還原）\n"
           "   ══════════════════════════════════════════════════════════ */\n"
         + backup + "\n\n"
         + "/* ══════════════════════════════════════════════════════════\n"
           "   以下為附加模組 v5（主題單字包、字根字首、三個新遊戲）\n"
           "   ══════════════════════════════════════════════════════════ */\n"
         + data5_js + packs + "\n\n"
         + "/* ══════════════════════════════════════════════════════════\n"
           "   以下為附加模組 v6（每日新聞：抓 BBC / CNN 回來分析）\n"
           "   ══════════════════════════════════════════════════════════ */\n"
         + news + "\n\n"
         + "/* ══════════════════════════════════════════════════════════\n"
           "   以下為附加模組 v7（練習範圍：把題池擴到一萬三千字）\n"
           "   ══════════════════════════════════════════════════════════ */\n"
         + vocabx + "\n\n"
         + "/* ══════════════════════════════════════════════════════════\n"
           "   以下為附加模組 v8（內建翻譯：瀏覽器本機模型）\n"
           "   ══════════════════════════════════════════════════════════ */\n"
         + data8_js + trans + "\n\n"
         + "/* ════════════════════════════════════════════════════════\n"
           "   以下為附加模組 v9（多益必考單字 7000）\n"
           "   ════════════════════════════════════════════════════════ */\n"
         + data9_js + toeic + "\n\n"
         + "/* ════════════════════════════════════════════════════════\n"
           "   以下為附加模組 v10（單字圖示：905 個具體字配一個 emoji）\n"
           "   ════════════════════════════════════════════════════════ */\n"
         + data10_js + pics + "\n\n"
         + "/* ════════════════════════════════════════════════════════\n"
           "   以下為附加模組 v12（線上圖片模式，預設關閉）\n"
           "   ════════════════════════════════════════════════════════ */\n"
         + webpic + "\n\n"
         + "/* ════════════════════════════════════════════════════════\n"
           "   以下為附加模組 v15（討論題目：練「講得出自己的看法」）\n"
           "   ════════════════════════════════════════════════════════ */\n"
         + data15_js + discuss + "\n\n"
         + "/* ════════════════════════════════════════════════════════\n"
           "   以下為附加模組 v17（開口練習：瀏覽器內建語音辨識，預設不收音）\n"
           "   ════════════════════════════════════════════════════════ */\n"
         + speak + "\n\n"
         + "/* ════════════════════════════════════════════════════════\n"
           "   以下為附加模組 v18（本機多使用者：一人一份學習紀錄）\n"
           "   ════════════════════════════════════════════════════════ */\n"
         + users + "\n\n"
         + "/* ════════════════════════════════════════════════════════\n"
           "   以下為附加模組 v19（隨身進度檔：資料夾搬到哪，進度就跟到哪）\n"
           "   ════════════════════════════════════════════════════════ */\n"
         + portable + "\n\n"
         + "/* ════════════════════════════════════════════════════════\n"
           "   以下為附加模組 v20（單字卡的鍵盤操作：每一顆鈕都有一個鍵）\n"
           "   ════════════════════════════════════════════════════════ */\n"
         + keys + "\n\n"
         + "/* ════════════════════════════════════════════════════════\n"
           "   以下為附加模組 v21（手機與平板版面：底部分頁列＋側邊抽屜）\n"
           "   ════════════════════════════════════════════════════════ */\n"
         + mobile + "\n\n")
src = src.replace(marker, block + marker)

assert src.count("\nload();\n") == 1
assert src.count("\nmigrate();\n") == 0
# uBoot() 要在 load() 之前：它決定 KEY 指到哪一個使用者。
# uReady() 要在所有 migrate 之後：它畫側邊欄的「目前是誰」，必要時蓋上選人畫面。
src = src.replace("\nload();\n", "\nuBoot();\nload();\nmigrate();\nmigrate3();\nmigrate5();\nmigrate6();\nmigrate7();\nmigrate9();\nmigrate10();\nmigrate12();\nmigrate15();\nmigrate17();\nmigrate19();\nmigrate20();\nuReady();\n")

with io.open(DST, "w", encoding="utf-8", newline="\n") as f:
    f.write(src)

print("articles      : %d（新增 %d）" % (len(arts), len(extra_arts)))
print("grammar extra : %d（v13 新增 %d）" % (sum(len(v) for v in gextra.values()),
                                          sum(len(v) for v in gmore.values())))
print("phrases       : %d" % sum(len(v) for v in phrases.values()))
print("dialogues     : %d（v11 新增 %d）" % (len(dialogues), len(dialogues_new)))
print("discussion    : %d 題 / %d 個引導問題" % (
    len(discuss_data), sum(len(x["ask"]) for x in discuss_data)))
print("word packs    : %d 包 / %d 字（v14 新增 %d 包 / %d 字）" % (
    len(wordpacks), sum(len(x["words"]) for x in wordpacks),
    len(wordpacks_new) + len(wordpacks_job) + len(wordpacks_tw),
    sum(len(x["words"]) for x in wordpacks_new + wordpacks_job + wordpacks_tw)))
print("roots         : %d / %d / %d（v13 新增 %d / %d / %d）" % (
    len(roots["root"]), len(roots["prefix"]), len(roots["suffix"]),
    len(roots_new["root"]), len(roots_new["prefix"]), len(roots_new["suffix"])))
print("exam papers   : %d" % len(jload("exam.json")))
print("size          : %.2f MB -> %.2f MB" % (n0/1048576.0, len(src)/1048576.0))
print("wrote         :", DST)

/* v9 自我檢查：多益必考單字 7000

   要驗的不是「有沒有 7000 這個數字」，是這四件事：
     1. 名單本身乾淨（7000 筆、不重複、字形合法、四個分數帶都在）
     2. 名單上的字真的在單字庫裡（不然卡片是空的）
     3. 單字庫的 toeic 標籤和名單完全對得起來（不多不少）
     4. splice 的四處替換還在（題池、單字頁篩選、篩選鈕、考試標籤）

   讀的是基底檔與 addons，不依賴建置產物，所以建置前就能跑。 */
const fs = require("fs");
const path = require("path");
const HERE = __dirname;
const ROOT = path.join(HERE, "..", "..");

let bad = 0;
const fail = m => { console.log("  ✗ " + m); bad++; };

/* ── 1. 名單 ─────────────────────────────────────────────── */
const T = JSON.parse(fs.readFileSync(path.join(HERE, "toeic7000.json"), "utf8"));
console.log("名單:", T.n, "字 · 建於", T.built,
            "· 來源 TSL", T.src.tsl, "/ BSL", T.src.bsl, "/ NGSL", T.src.ngsl);

if(T.n !== 7000) fail("名單不是 7000 筆（" + T.n + "）");
if(T.words.length !== T.n) fail("words 的長度和 n 對不上：" + T.words.length + " vs " + T.n);

const seen = new Set();
const bandN = [0, 0, 0, 0];
const LEVELS = ["L1", "L2", "L3"];
T.words.forEach(([w, b, s, l]) => {
  if(seen.has(w)) fail("名單裡有重複的字: " + w);
  seen.add(w);
  if(!/^[a-z][a-z'-]{1,19}$/.test(w)) fail("奇怪的字形: " + w);
  if(!(b >= 0 && b <= 3)) fail(w + " 的分數帶超出範圍: " + b);
  else bandN[b]++;
  if(!/^[tbnsf]+$/.test(s)) fail(w + " 的來源標記怪怪的: " + s);
  if(LEVELS.indexOf(l) < 0) fail(w + " 的級別怪怪的: " + l);
});
console.log("分數帶:", bandN.map((n, i) => T.bands[i].score + "→" + n).join(" · "));
T.bands.forEach((b, i) => {
  if(b.n !== bandN[i]) fail(b.score + " 分帶的筆數對不上：宣告 " + b.n + "，實際 " + bandN[i]);
  if(b.n < 800) fail(b.score + " 分帶只有 " + b.n + " 個字，太少了");
});

/* 三份字表都要有代表，否則就是某個來源在建置時被吃掉了 */
["t", "b", "n"].forEach(k => {
  const n = T.words.filter(x => x[2].indexOf(k) >= 0).length;
  if(n < 900) fail("來源 " + k + " 只剩 " + n + " 個字，字表可能沒讀進來");
});

/* ── 2. 名單上的字都在單字庫裡 ──────────────────────────── */
const base = fs.readFileSync(path.join(ROOT, "english-lab.backup-20260824.html"), "utf8");
const i = base.indexOf("const VOCAB = ");
const j = base.indexOf("\nconst GRAMMAR = ", i);
if(i < 0 || j < 0){ console.log("  ✗ 基底檔裡找不到 VOCAB"); process.exit(1); }
const VOCAB = new Function(base.slice(i, j) + "; return VOCAB;")();

const lib = new Map();
LEVELS.forEach(l => VOCAB[l].forEach(e => { if(!lib.has(e.w)) lib.set(e.w, {l, e}); }));
console.log("單字庫:", lib.size, "字");

let miss = 0, wrongLv = 0, noZh = 0, noIpa = 0, hasEx = 0;
T.words.forEach(([w, b, s, l]) => {
  const hit = lib.get(w);
  if(!hit){ miss++; if(miss <= 8) fail("名單上的 " + w + " 不在單字庫裡"); return; }
  if(hit.l !== l){ wrongLv++; if(wrongLv <= 5) fail(w + " 的級別和單字庫不一致：名單 " + l + "、單字庫 " + hit.l); }
  if(!hit.e.zh) noZh++;
  if(!hit.e.ipa) noIpa++;
  if(hit.e.en) hasEx++;
});
if(miss) fail("共有 " + miss + " 個字不在單字庫裡");
if(noZh) fail(noZh + " 個字沒有中譯（卡片會是空的）");
console.log("有音標:", 7000 - noIpa, "· 有例句:", hasEx);
if(noIpa > 500) fail("沒有音標的字太多（" + noIpa + "），拼字挑戰會抽不到題");
if(hasEx < 5000) fail("有例句的字太少（" + hasEx + "），克漏字與聽打會抽不到題");

/* ── 3. toeic 標籤和名單一致 ────────────────────────────── */
const tagged = new Set();
LEVELS.forEach(l => VOCAB[l].forEach(e => {
  if((e.t || "").split(" ").indexOf("toeic") >= 0) tagged.add(e.w);
}));
console.log("單字庫裡帶 toeic 標籤的字:", tagged.size);
const extraTag = [...tagged].filter(w => !seen.has(w));
const lostTag = [...seen].filter(w => !tagged.has(w));
if(extraTag.length) fail("有 " + extraTag.length + " 個字帶了 toeic 標籤卻不在名單上（" + extraTag.slice(0, 5).join(" ") + "）");
if(lostTag.length) fail("有 " + lostTag.length + " 個名單上的字沒有 toeic 標籤（" + lostTag.slice(0, 5).join(" ") + "）");

/* ── 4. 每一級都要湊得出一場練習 ────────────────────────── */
const byLv = {L1:[], L2:[], L3:[]};
T.words.forEach(([w, b, s, l]) => { const hit = lib.get(w); if(hit) byLv[hit.l].push(hit.e); });
LEVELS.forEach(l => {
  const playable = byLv[l].filter(e => /^[a-z]{3,12}$/.test(e.w) && e.zh);
  const gloss = new Set(playable.map(e => e.zh)).size;
  console.log(l, "多益字", byLv[l].length, "· 可出題", playable.length, "· 相異中譯", gloss);
  if(playable.length < 300) fail(l + " 可出題的多益字太少（" + playable.length + "）");
  if(gloss < 200) fail(l + " 的相異中譯太少（" + gloss + "），選擇題會出現兩個都對的選項");
});

/* ── 5. 模組與 splice 的接點 ───────────────────────────── */
const js = fs.readFileSync(path.join(HERE, "lab-toeic.js"), "utf8");
[["題池掛鉤", "function toeicHook("],
 ["例句題池掛鉤", "function toeicHookEx("],
 ["焦點集合", "TFOCUS"],
 ["多益頁", "VIEWS.toeic ="],
 ["跨級進度", "toeicKnown"],
 ["migrate9", "function migrate9("]].forEach(([n, k]) => {
  if(js.indexOf(k) < 0) fail("lab-toeic.js 少了「" + n + "」");
});
/* 名單裡的來源代碼都要有對應的中文標籤，不然卡片上會出現空白 pill */
const codes = new Set();
T.words.forEach(([w, b, s]) => s.split("").forEach(c => codes.add(c)));
[...codes].forEach(c => {
  if(js.indexOf('{t:"') < 0 || js.indexOf(c + ':"') < 0) fail("lab-toeic.js 的 TSRC 少了來源代碼 " + c);
});

const sp = fs.readFileSync(path.join(HERE, "splice.py"), "utf8");
[["遊戲題池", "toeicHook(core.concat(rest))"],
 ["例句題池", "toeicHookEx(core.concat("],
 ["單字頁篩選", "if(S.toeicOnly) ws = ws.filter(w => isToeic(w));"],
 ["單字頁篩選鈕", 'id="toeicOnly"'],
 ["考試標籤", 'toeic:"多益"'],
 ["導覽列", 'navbtn("toeic"'],
 ["資料注入", 'jsconst("TOEIC7000"'],
 ["migrate9", "migrate9();"]].forEach(([n, k]) => {
  if(sp.indexOf(k) < 0) fail("splice.py 少了「" + n + "」的替換");
});

/* 產出檔裡也要真的有 */
const out = path.join(ROOT, "english-lab.html");
if(fs.existsSync(out)){
  const html = fs.readFileSync(out, "utf8");
  ["const TOEIC7000 = ", "VIEWS.toeic =", "toeicHook(core.concat(rest))",
   "toeicHookEx(core.concat(", 'id="toeicOnly"', 'toeic:"多益"', "migrate9();"].forEach(k => {
    if(html.indexOf(k) < 0) fail("english-lab.html 裡找不到 " + k + "（重跑 splice.py）");
  });
} else {
  console.log("（還沒建置 english-lab.html，跳過產出檔檢查）");
}

console.log(bad ? "\n" + bad + " 個問題" : "\n全部通過");
process.exit(bad ? 1 : 0);

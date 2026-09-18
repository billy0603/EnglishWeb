/* 檢查 v7 的「練習範圍」：題池大小、字形乾淨、釋義不重複，
   以及 splice 的三處替換還在（題池、單字頁篩選、進度條分母
   任何一處掉了，就會出現「遊戲抽得到、進度條不算」的狀況）。

   讀的是基底檔裡的 VOCAB，不是建置產物，所以建置前就能跑。 */
const fs = require("fs");
const path = require("path");
const HERE = __dirname;
const ROOT = path.join(HERE, "..", "..");

let bad = 0;
const fail = m => { console.log("  ✗ " + m); bad++; };

/* ── 從基底檔切出 VOCAB ─────────────────────────────────── */
const base = fs.readFileSync(path.join(ROOT, "english-lab.backup-20260824.html"), "utf8");
const i = base.indexOf("const VOCAB = ");
const j = base.indexOf("\nconst GRAMMAR = ", i);
if(i < 0 || j < 0){ console.log("  ✗ 基底檔裡找不到 VOCAB"); process.exit(1); }
const VOCAB = new Function(base.slice(i, j) + "; return VOCAB;")();
const LEVELS = ["L1", "L2", "L3"];

/* ── 和 lab-vocab.js 保持同一組門檻 ─────────────────────── */
const labv = fs.readFileSync(path.join(HERE, "lab-vocab.js"), "utf8");
const m = labv.match(/const POOLMAX = \{L1:(\d+), L2:(\d+), L3:(\d+)\}/);
if(!m){ console.log("  ✗ lab-vocab.js 裡找不到 POOLMAX"); process.exit(1); }
const POOLMAX = {L1:+m[1], L2:+m[2], L3:+m[3]};
const poolOK = w => /^[a-z]{3,12}$/.test(w.w) && !!w.zh;
const poolOf = l => VOCAB[l].filter(w => poolOK(w) && (w.k || (w.f || 9e5) <= POOLMAX[l]));

let total = 0;
LEVELS.forEach(l => {
  const p = poolOf(l);
  total += p.length;
  console.log(l, "練習範圍", p.length, "/ 單字庫", VOCAB[l].length, "· 門檻", POOLMAX[l]);
  if(p.length < 1500) fail(l + " 的練習範圍太小（" + p.length + "）");
  /* 遊戲要湊得出四個中譯不同的選項，實際上綽綽有餘，但還是擋一下 */
  if(new Set(p.map(w => w.zh)).size < 200) fail(l + " 的相異中譯太少");
  /* 拼字挑戰會顯示音標 */
  const ipa = p.filter(w => w.ipa && w.w.length >= 4).length;
  if(ipa < 1000) fail(l + " 有音標、可出拼字題的字太少（" + ipa + "）");
  p.forEach(w => {
    if(!/^[a-z]{3,12}$/.test(w.w)) fail(l + " 池裡有奇怪的字形: " + w.w);
    if(!w.zh) fail(l + " 池裡有沒中譯的字: " + w.w);
  });
});
console.log("三級合計:", total);
if(total < 10000) fail("練習範圍合計不到一萬字（" + total + "）");

/* ── 釋義去重：清理函式真的清得掉 ───────────────────────── */
const dedupe = zh => {
  const parts = String(zh).split("；").map(s => s.trim()).filter(Boolean);
  const uniq = [];
  parts.forEach(p => { if(uniq.indexOf(p) < 0) uniq.push(p); });
  return uniq.join("；");
};
const dupBefore = LEVELS.flatMap(l => VOCAB[l]).filter(w => dedupe(w.zh) !== w.zh);
console.log("原始資料裡重複的釋義:", dupBefore.length, "→ 清理後",
  dupBefore.filter(w => dedupe(dedupe(w.zh)) !== dedupe(w.zh)).length);
if(dedupe("說、講；說、講") !== "說、講") fail("釋義去重的結果不對");
if(dedupe("幻影、虛位；幻覺的") !== "幻影、虛位；幻覺的") fail("釋義去重誤刪了不同的義項");
if(!labv.includes('w.zh.split("；")')) fail("lab-vocab.js 少了釋義去重");

/* ── splice 的替換還在不在 ──────────────────────────────── */
const sp = fs.readFileSync(path.join(HERE, "splice.py"), "utf8");
[["題池", "POOLMAX[S.level]"],
 ["單字頁篩選", "if(S.poolOnly) ws = ws.filter(w => inPool(w));"],
 ["單字頁篩選鈕", 'id="poolOnly"'],
 ["進度條分母", "const core = poolOf(l.id);"],
 ["拼字題音標", "w.w.length >= 4 && w.ipa"],
 ["migrate7", "migrate7();"]].forEach(([name, needle]) => {
  if(sp.indexOf(needle) < 0) fail("splice.py 少了「" + name + "」的替換");
});

/* 產出檔裡也要真的有（替換失敗時 splice 會自己 assert，這裡多一道） */
const out = path.join(ROOT, "english-lab.html");
if(fs.existsSync(out)){
  const html = fs.readFileSync(out, "utf8");
  ["POOLMAX[S.level]", "練習範圍熟記率", "inPool(w)"].forEach(k => {
    if(html.indexOf(k) < 0) fail("english-lab.html 裡找不到 " + k + "（重跑 splice.py）");
  });
}

/* ── v8：內建翻譯 ───────────────────────────────────────── */
const tw = JSON.parse(fs.readFileSync(path.join(HERE, "tw-terms.json"), "utf8"));
console.log("台灣用詞表:", Object.keys(tw).length, "條");
if(Object.keys(tw).length < 500) fail("台灣用詞表太小，轉換會失效");
[["軟件", "軟體"], ["網絡", "網路"], ["視頻", "影片"], ["鼠標", "滑鼠"]].forEach(([k, v]) => {
  if(tw[k] !== v) fail("台灣用詞表缺 " + k + " → " + v);
});
const labt = fs.readFileSync(path.join(HERE, "lab-translate.js"), "utf8");
[["Translator API", "Translator.availability"],
 ["下載要使用者手勢", "TR.enable"],
 ["台灣用詞後處理", "twTerms("],
 ["段落中譯按鈕", "data-mtbtn"],
 ["整篇中譯", "data-mtall"]].forEach(([n, needle]) => {
  if(labt.indexOf(needle) < 0) fail("lab-translate.js 少了「" + n + "」");
});
[["台灣用詞表注入", "jsconst(\"TWTERMS\", twterms)"],
 ["機器翻譯來源標示", 'm:"例句來自 Tatoeba 語料庫，中譯由瀏覽器內建模型翻譯"'],
 ["翻譯模組樣式", "css8"]].forEach(([n, needle]) => {
  if(sp.indexOf(needle) < 0) fail("splice.py 少了「" + n + "」");
});
/* 中翻英不可以拿機器翻譯當參考答案 */
const laba = fs.readFileSync(path.join(HERE, "lab-addons.js"), "utf8");
if(laba.indexOf('w.ez && w.es !== "m"') < 0) fail("中翻英沒有排除機器翻譯的中譯");
/* 例句來源的分布 */
const src = {};
LEVELS.flatMap(l => VOCAB[l]).forEach(e => { if(e.en) src[e.es || "k"] = (src[e.es || "k"] || 0) + 1; });
console.log("例句來源:", JSON.stringify(src));
const withEx = LEVELS.flatMap(l => VOCAB[l]).filter(e => e.en);
const noZh = withEx.filter(e => !e.ez).length;
console.log("有例句", withEx.length, "· 其中沒中譯", noZh);

console.log(bad ? "\n" + bad + " 個問題" : "\n全部檢查通過");
process.exit(bad ? 1 : 0);

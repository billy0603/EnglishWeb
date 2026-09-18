/* v13 自我檢查：文法 50 → 80 課、字根字首 54 → 106 條

   這一支驗的是**合併之後**的結果，不是單獨一個檔案 —— 因為新舊是
   splice 併起來的，撞題與撞字根只會在合併後才看得出來。

   除了結構，還驗兩件會讓題目「有兩個正解」的事：
     · 同一個例字掛在兩個字根底下
     · 字根互相包含（geography 裡有 geo 也有 graph），干擾項湊不出乾淨的三個 */
const fs = require("fs");
const path = require("path");
const HERE = __dirname;
const ROOT = path.join(HERE, "..", "..");

let bad = 0;
const fail = m => { console.log("  ✗ " + m); bad++; };
const j = f => JSON.parse(fs.readFileSync(path.join(HERE, f), "utf8"));

/* ══ 文法 ═══════════════════════════════════════════════ */
const base = fs.readFileSync(path.join(ROOT, "english-lab.backup-20260824.html"), "utf8");
const gi = base.indexOf("const GRAMMAR = ");
if(gi < 0){ console.log("  ✗ 基底檔裡找不到 GRAMMAR"); process.exit(1); }
const GBASE = new Function(base.slice(gi, base.indexOf(";\n", gi) + 1) + "; return GRAMMAR;")();
const GEXTRA = j("grammar-extra.json");
const GMORE = j("grammar-more.json");
const LV = ["L1", "L2", "L3"];

const G = {};
LV.forEach(l => { G[l] = [].concat(GBASE[l] || [], GEXTRA[l] || [], GMORE[l] || []); });
const total = LV.reduce((n, l) => n + G[l].length, 0);
console.log("文法:", LV.map(l => l + " " + G[l].length).join(" · "), "→ 合計", total, "課 ·",
            LV.reduce((n, l) => n + G[l].reduce((m, x) => m + x.quiz.length, 0), 0), "題");
if(total < 80) fail("文法課合計不到 80（" + total + "）");
if(GMORE.L1.length + GMORE.L2.length + GMORE.L3.length < 30)
  fail("v13 新增的文法課不足 30");

LV.forEach(l => {
  const zh = [], en = [];
  G[l].forEach(les => {
    ["t", "zh", "points", "ex", "quiz"].forEach(k => {
      if(!les[k]) fail(l + " 的「" + (les.zh || les.t) + "」缺欄位 " + k);
    });
    if(zh.indexOf(les.zh) >= 0) fail(l + " 中文標題重複: " + les.zh);
    if(en.indexOf(les.t) >= 0) fail(l + " 英文標題重複: " + les.t);
    zh.push(les.zh); en.push(les.t);
    if(!les.points || les.points.length < 3) fail(l + " 「" + les.zh + "」重點少於三條");
    if(!les.ex || les.ex.length < 3) fail(l + " 「" + les.zh + "」例句少於三句");
    (les.ex || []).forEach(e => {
      if(!e.en || !e.zh) fail(l + " 「" + les.zh + "」有例句缺英文或中譯");
      if(!/[一-鿿]/.test(e.zh || "")) fail(l + " 「" + les.zh + "」的例句中譯沒有中文");
    });
    if(!les.quiz || les.quiz.length < 3) fail(l + " 「" + les.zh + "」題目少於三題");
    (les.quiz || []).forEach(q => {
      if(!q.q || !q.o || !q.why) fail(l + " 「" + les.zh + "」有題目欄位不全");
      if(!q.o || q.o.length !== 4) fail(l + " 「" + les.zh + "」的選項不是四個");
      if(!(q.a >= 0 && q.a < (q.o || []).length)) fail(l + " 「" + les.zh + "」的答案索引超出範圍: " + q.a);
      if(q.o && new Set(q.o).size !== q.o.length) fail(l + " 「" + les.zh + "」有重複的選項");
      /* 題幹要看得出在問什麼：填空、問句、冒號引出選項，或以指示動詞開頭 */
      const asks = /___|[?:]|^(Choose|Which|Select|Identify|In |Where|What|How|A )/;
      if(q.q && !asks.test(q.q))
        fail(l + " 「" + les.zh + "」有題目看不出在問什麼: " + q.q);
    });
  });
});

/* ══ 字根字首 ═══════════════════════════════════════════ */
const R0 = j("roots.json"), R1 = j("roots-more.json");
const R = {};
["root", "prefix", "suffix"].forEach(k => { R[k] = [].concat(R0[k] || [], R1[k] || []); });
console.log("字根:", R.root.length, "· 字首:", R.prefix.length, "· 字尾:", R.suffix.length,
            "→ 合計", R.root.length + R.prefix.length + R.suffix.length, "條");
if(R.root.length < 50) fail("字根不足 50（" + R.root.length + "）");
if(R.prefix.length < 32) fail("字首不足 32（" + R.prefix.length + "）");
if(R.suffix.length < 24) fail("字尾不足 24（" + R.suffix.length + "）");

["root", "prefix", "suffix"].forEach(k => {
  const seen = [];
  R[k].forEach(r => {
    if(!r.a || !r.zh) fail(k + " 有條目缺 a / zh");
    if(seen.indexOf(r.a) >= 0) fail(k + " 詞綴重複: " + r.a);
    seen.push(r.a);
    if(!r.words || r.words.length < 3) fail(r.a + " 的例字少於三個");
    (r.words || []).forEach(w => {
      if(!w.w || !w.zh) fail(r.a + " 的例字不完整");
      if(!/^[A-Za-z][A-Za-z -]*$/.test(w.w || "")) fail(r.a + " 的例字不是英文: " + w.w);
      if(k === "root" && !w.split) fail(r.a + " 的例字「" + w.w + "」沒有拆解說明");
    });
  });
});

/* 同一個例字不能掛在兩個字根底下 —— 那會讓「哪個字用到這個字根」有兩個正解 */
const owner = {};
R.root.forEach(r => r.words.forEach(w => (owner[w.w] = owner[w.w] || []).push(r.a)));
Object.entries(owner).forEach(([w, rs]) => {
  if(rs.length > 1) fail("例字「" + w + "」同時掛在 " + rs.join(" 與 ") + " 底下");
});

/* 字根互相包含時，遊戲要湊得出三個乾淨的干擾項。
   這裡照 playRoot 的實際邏輯算一次，確認每一題都有解。 */
const affOf = a => String(a).split("/").map(x => x.trim().toLowerCase()).filter(Boolean);
const inWord = (w, parts) => parts.some(p => String(w).toLowerCase().indexOf(p) >= 0);
let tight = 0;
R.root.forEach(r => {
  const mine = affOf(r.a);
  const pool = R.root.filter(x => x.a !== r.a && x.zh !== r.zh);
  /* 問「哪個字用到這個字根」：干擾字不能含有正解的字根 */
  const usable = pool.filter(o => o.words.some(x => !inWord(x.w, mine)));
  if(usable.length < 3) fail(r.a + " 湊不出三個不含它的干擾字");
  /* 問「這個字裡的字根是什麼意思」：干擾字根的字首不能也出現在題目字裡 */
  r.words.forEach(w => {
    const safe = pool.filter(o => !inWord(w.w, affOf(o.a)));
    if(safe.length < 3) fail("「" + w.w + "」湊不出三個乾淨的干擾字根");
    if(safe.length < pool.length) tight++;
  });
});
console.log("需要避開同形字根的例字:", tight, "個（遊戲會自動換掉干擾項）");

/* 遊戲那一端的修正還在不在 */
const packs = fs.readFileSync(path.join(HERE, "lab-packs.js"), "utf8");
[["干擾項過濾", "const affOf = a =>"],
 ["含字根就排除", "!inWord(it.w.w, affOf(r.a))"],
 ["干擾字過濾", "o.words.filter(x => !inWord(x.w, mine))"]].forEach(([n, k]) => {
  if(packs.indexOf(k) < 0) fail("lab-packs.js 少了「" + n + "」（字根拆解會出現兩個正解）");
});

/* ══ splice 與產出檔 ═══════════════════════════════════ */
const sp = fs.readFileSync(path.join(HERE, "splice.py"), "utf8");
[["文法新檔", "grammar-more.json"], ["字根新檔", "roots-more.json"],
 ["文法合併", "gextra[_k] = gextra.get(_k, []) + gmore[_k]"],
 ["字根合併", 'roots[_k] = roots[_k] + roots_new[_k]']].forEach(([n, k]) => {
  if(sp.indexOf(k) < 0) fail("splice.py 少了「" + n + "」");
});

const out = path.join(ROOT, "english-lab.html");
if(fs.existsSync(out)){
  const html = fs.readFileSync(out, "utf8");
  ["所有格：'s 與 of", "複合名詞：名詞當形容詞用", "資訊結構：舊的在前、重的在後",
   "graph / gram", "ann / enn", "-proof / -worthy", "counter- / contra-"].forEach(k => {
    if(html.indexOf(k) < 0) fail("english-lab.html 裡找不到 " + k + "（重跑 splice.py）");
  });
} else {
  console.log("（還沒建置 english-lab.html，跳過產出檔檢查）");
}

console.log(bad ? "\n" + bad + " 個問題" : "\n全部通過");
process.exit(bad ? 1 : 0);

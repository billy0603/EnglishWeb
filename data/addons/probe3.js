/* 用真實資料跑 v3 模組的純邏輯，確認題池不是空的、答案索引都在範圍內 */
const fs = require("fs");
const path = require("path");
const HERE = __dirname;
const j = n => JSON.parse(fs.readFileSync(path.join(HERE, n), "utf8"));

const PHRASES = {verb:j("ph-verb.json"), colloc:j("ph-colloc.json"), idiom:j("ph-idiom.json")};
const DIALOGUES = j("dialogues.json");
const WRITING = j("writing.json");
const PRON = j("pron.json");
const EXAMS = j("exam.json");
const GX = j("grammar-extra.json");
const ARTS = j("reading-more1.json").concat(j("reading-more2.json"));

/* ── 從 lab-addons.js 借來的最小實作 ─────────────────────── */
const normTok = s => String(s).toLowerCase().replace(/[^a-z0-9']/g, "");
const toks = s => String(s).trim().split(/\s+/).filter(Boolean);
function diffWords(said, target){
  const A = toks(said), B = toks(target);
  const a = A.map(normTok), b = B.map(normTok);
  const n = a.length, m = b.length;
  const dp = Array.from({length:n+1}, () => new Array(m+1).fill(0));
  for(let i = n-1; i >= 0; i--) for(let k = m-1; k >= 0; k--)
    dp[i][k] = a[i] === b[k] ? dp[i+1][k+1] + 1 : Math.max(dp[i+1][k], dp[i][k+1]);
  const parts = []; let i = 0, k = 0;
  while(i < n && k < m){
    if(a[i] === b[k]){ parts.push({t:B[k], s:"ok"}); i++; k++; }
    else if(dp[i+1][k] >= dp[i][k+1]){ parts.push({t:A[i], s:"extra"}); i++; }
    else { parts.push({t:B[k], s:"miss"}); k++; }
  }
  while(i < n){ parts.push({t:A[i], s:"extra"}); i++; }
  while(k < m){ parts.push({t:B[k], s:"miss"}); k++; }
  return {parts};
}
/* isFormOf 的近似版：夠判斷 took/looks/gave 這類變化 */
const IRREG = {took:"take", taken:"take", got:"get", gotten:"get", gave:"give", given:"give",
  went:"go", gone:"go", came:"come", made:"make", put:"put", ran:"run", broke:"break",
  broken:"break", held:"hold", kept:"keep", laid:"lay", drew:"draw", cast:"cast",
  paid:"pay", left:"leave", stood:"stand", sat:"sit", woke:"wake", brought:"bring",
  cut:"cut", felt:"feel", found:"find", spent:"spend", told:"tell", threw:"throw", bore:"bear"};
function lemmas(t){
  const w = normTok(t), out = [w];
  if(IRREG[w]) out.push(IRREG[w]);
  if(/ies$/.test(w)) out.push(w.slice(0,-3) + "y");
  if(/es$/.test(w)) out.push(w.slice(0,-2));
  if(/s$/.test(w)) out.push(w.slice(0,-1));
  if(/ed$/.test(w)){ out.push(w.slice(0,-2)); out.push(w.slice(0,-1)); }
  if(/ing$/.test(w)){ out.push(w.slice(0,-3)); out.push(w.slice(0,-3) + "e"); }
  if(/([a-z])\1(ed|ing)$/.test(w)) out.push(w.replace(/([a-z])\1(ed|ing)$/, "$1"));
  return out;
}
const isFormOf = (t, base) => lemmas(t).indexOf(String(base).toLowerCase()) >= 0;

function findPhrase(sent, phrase){
  const tk = toks(sent), pw = String(phrase).toLowerCase().split(/\s+/);
  for(let i = 0; i + pw.length <= tk.length; i++){
    let ok = true;
    for(let k = 0; k < pw.length; k++){
      const t = normTok(tk[i + k]);
      if(k === 0){ if(!(t === pw[0] || isFormOf(t, pw[0]))){ ok = false; break; } }
      else if(t !== pw[k]){ ok = false; break; }
    }
    if(ok) return {at:i, len:pw.length};
  }
  return null;
}

/* ── 檢查 ───────────────────────────────────────────────── */
let bad = 0;
const fail = m => { console.log("  ✗ " + m); bad++; };

const ALL = Object.keys(PHRASES).flatMap(k => PHRASES[k].map(p => Object.assign({}, p, {g:k})));
console.log("片語總數:", ALL.length);
const noEx = ALL.filter(p => !p.en || !p.ez);
if(noEx.length) fail("缺例句或中譯: " + noEx.map(p => p.p).join(", "));
const badLv = ALL.filter(p => ["A2","B1","B2","C1"].indexOf(p.lv) < 0);
if(badLv.length) fail("程度標記怪異: " + badLv.map(p => p.p + "=" + p.lv).join(", "));
const dupe = {};
ALL.forEach(p => { dupe[p.p] = (dupe[p.p] || 0) + 1; });
const dups = Object.keys(dupe).filter(k => dupe[k] > 1);
if(dups.length) fail("重複條目: " + dups.join(", "));

/* 片語選填的題池：每一級都要抽得出至少 8 題 */
const LVBAND = {L1:["A2","B1"], L2:["B1","B2"], L3:["B2","C1"]};
const unmatched = ALL.filter(p => p.en && !findPhrase(p.en, p.p));
console.log("例句裡找不到片語的:", unmatched.length,
  unmatched.length ? "→ " + unmatched.slice(0, 12).map(p => p.p).join(" / ") : "");
Object.keys(LVBAND).forEach(l => {
  const pool = ALL.filter(p => LVBAND[l].indexOf(p.lv) >= 0 && p.en && findPhrase(p.en, p.p));
  console.log("  " + l + " 片語選填題池:", pool.length);
  if(pool.length < 12) fail(l + " 的片語選填題池太小");
  /* 干擾項要湊得出三個同類、不同中譯的 */
  pool.forEach(p => {
    const others = new Set(ALL.filter(x => x.g === p.g && x.p !== p.p && x.zh !== p.zh).map(x => x.zh));
    if(others.size < 3) fail("干擾項不足: " + p.p);
  });
});

/* 病句診所 */
function fixSpots(b, g){
  const d = diffWords(b, g), spots = new Set();
  let ai = 0;
  d.parts.forEach(p => { if(p.s === "ok") ai++; else if(p.s === "extra"){ spots.add(ai); ai++; } });
  return spots;
}
const fixPool = WRITING.chinglish.map(c => Object.assign({}, c, {spots:[...fixSpots(c.bad, c.good)]}))
  .filter(x => x.spots.length >= 1 && x.spots.length <= 3 && toks(x.bad).length <= 14);
console.log("病句總數:", WRITING.chinglish.length, "· 可出成點字題:", fixPool.length);
if(fixPool.length < 20) fail("病句診所題池太小");
fixPool.forEach(x => {
  const n = toks(x.bad).length;
  x.spots.forEach(s => { if(s < 0 || s >= n) fail("錯字索引超出範圍: " + x.bad); });
});

/* 對話 */
DIALOGUES.forEach(d => {
  ["id","lv","title","zh","scene","roles","turns","patterns","gloss"].forEach(k => {
    if(!d[k]) fail(d.id + " 缺欄位 " + k);
  });
  if(!d.roles.a || !d.roles.b) fail(d.id + " 角色不完整");
  d.turns.forEach(t => { if(t.r !== "a" && t.r !== "b") fail(d.id + " 角色代號怪異: " + t.r); });
  ["a","b"].forEach(r => {
    const mine = d.turns.filter(t => t.r === r);
    if(mine.length < 4) fail(d.id + " 角色 " + r + " 台詞太少（" + mine.length + "）");
  });
});
console.log("對話場數:", DIALOGUES.length,
  "· 平均句數:", (DIALOGUES.reduce((n,d) => n + d.turns.length, 0) / DIALOGUES.length).toFixed(1));

/* 考卷：答案索引與選項數 */
let qn = 0;
EXAMS.forEach(p => {
  p.sections.forEach(s => {
    if(!s.items || !s.items.length) fail(p.id + " 區段沒有題目");
    if((s.type === "cloze" || s.type === "read") && !s.text) fail(p.id + " " + s.name + " 缺文章");
    s.items.forEach(it => {
      qn++;
      if(!it.opts || it.opts.length !== 4) fail(p.id + " 選項不是四個: " + it.q);
      if(!(it.a >= 0 && it.a < it.opts.length)) fail(p.id + " 答案索引錯誤: " + it.q);
      if(!it.why) fail(p.id + " 缺解析: " + it.q);
      const seen = new Set(it.opts);
      if(seen.size !== it.opts.length) fail(p.id + " 選項重複: " + it.q);
    });
    /* 克漏字的空格編號要和題目對得上 */
    if(s.type === "cloze"){
      const joined = (s.text || []).join(" ");
      s.items.forEach(it => {
        const m = it.q.match(/\((\d+)\)/);
        if(m && joined.indexOf("(" + m[1] + ")") < 0) fail(p.id + " 文章裡找不到空格 " + it.q);
      });
    }
  });
});
console.log("考卷:", EXAMS.length, "份 ·", qn, "題");

/* 閱讀新文章 */
ARTS.forEach(a => {
  ["id","lv","title","zh","tags","body","gloss","quiz"].forEach(k => { if(!a[k]) fail(a.id + " 缺 " + k); });
  if(a.body.length < 3) fail(a.id + " 段落太少");
  a.quiz.forEach(q => {
    if(!q.opts || q.opts.length !== 4) fail(a.id + " 選項不是四個");
    if(!(q.a >= 0 && q.a < 4)) fail(a.id + " 答案索引錯誤");
    if(!q.why) fail(a.id + " 缺解析");
  });
});
const ids = ARTS.map(a => a.id);
if(new Set(ids).size !== ids.length) fail("文章 id 重複");
console.log("新文章:", ARTS.length, "· 總字數:",
  ARTS.reduce((n,a) => n + a.body.reduce((x,p) => x + toks(p).length, 0), 0));

/* 文法課 */
Object.keys(GX).forEach(l => GX[l].forEach(les => {
  ["t","zh","points","ex","quiz"].forEach(k => { if(!les[k]) fail(l + " " + les.t + " 缺 " + k); });
  les.quiz.forEach(q => {
    if(!q.o || q.o.length !== 4) fail(les.t + " 選項不是四個");
    if(!(q.a >= 0 && q.a < 4)) fail(les.t + " 答案索引錯誤");
  });
}));
console.log("新文法課:", Object.keys(GX).reduce((n,k) => n + GX[k].length, 0));

/* 發音 */
PRON.pairs.forEach(p => { if(!p.a || !p.b || !p.a.w || !p.b.w) fail("最小對比組不完整"); });
PRON.stress.forEach(s => {
  if(!/^[Oo]+$/.test(s.pat)) fail("重音圖示怪異: " + s.w + " " + s.pat);
  if((s.pat.match(/O/g) || []).length !== 1) fail("重音不是一個: " + s.w);
});
console.log("音標:", PRON.vowels.length + PRON.consonants.length,
  "· 最小對比:", PRON.pairs.length, "· 連音規則:", PRON.flow.length, "· 重音:", PRON.stress.length);

/* 寫作 */
WRITING.patterns.forEach(p => {
  ["id","name","zh","when","skeleton","sample","tips"].forEach(k => { if(!p[k]) fail(p.id + " 缺 " + k); });
  if(!p.sample.en || !p.sample.zh) fail(p.id + " 範例不完整");
});
WRITING.tasks.forEach(t => { if(!t.zh || !t.en || !t.hint) fail("造句題不完整: " + t.zh); });
console.log("寫作骨架:", WRITING.patterns.length, "· 造句題:", WRITING.tasks.length);

console.log(bad ? "\n" + bad + " 個問題" : "\n全部檢查通過");
process.exit(bad ? 1 : 0);

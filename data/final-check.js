const fs = require("fs");
const html = fs.readFileSync("../english-lab.html", "utf8");
const src = html.match(/<script>([\s\S]*)<\/script>/)[1];

let fail = 0;
const bad = m => { console.log("✗ " + m); fail++; };

try { new Function(src); console.log("✓ JS 語法通過"); }
catch(e){ bad("JS 語法錯誤: " + e.message); process.exit(1); }

const D = new Function(src.slice(0, src.indexOf("const KEY")) +
  "; return {LEVELS,BANDS,VOCAB,GRAMMAR,SENTENCES,GAMES};")();

/* 遊戲入口與實作對應 */
["playMatch","playQuiz","playBuild","playSpell","playRush"].forEach(fn => {
  if(!new RegExp("function\\s+" + fn + "\\s*\\(").test(src)) bad("缺少函式 " + fn);
});
D.GAMES.forEach(g => {
  if(!new RegExp("\\b" + g.id + "\\s*:\\s*play", "i").test(src)) bad("遊戲 " + g.id + " 沒有掛上實作");
});
if(D.GAMES.length !== 5) bad("遊戲數量 " + D.GAMES.length);

/* 舊的 topic 篩選必須完全清除 */
["S.topic", "TOPICS"].forEach(t => {
  if(src.includes(t)) bad("殘留舊程式碼: " + t);
});

/* 單字庫 */
const all = Object.values(D.VOCAB).flat();
const core = all.filter(w => w.k);
if(core.length !== 189) bad("精選字數 " + core.length + "（應為 189）");
core.forEach(w => {
  if(!w.en || !w.ez) bad("精選字缺例句: " + w.w);
  if(!w.g) bad("精選字缺主題: " + w.w);
});
all.forEach(w => {
  if(!w.w || !w.zh || !w.c) bad("單字缺必要欄位: " + JSON.stringify(w).slice(0,60));
  if(w.ipa && !/^\/.+\/$/.test(w.ipa)) bad("音標格式: " + w.w + " " + w.ipa);
});
for(const lid of Object.keys(D.VOCAB)){
  const bands = D.BANDS[lid];
  const off = D.VOCAB[lid].filter(w => !bands.includes(w.c) && !w.k);
  if(off.length > 40) bad(lid + " 有 " + off.length + " 個字的 CEFR 不屬於本級");
}
const dupes = (() => {
  const seen = new Map(), out = [];
  all.forEach(w => { if(seen.has(w.w)) out.push(w.w); seen.set(w.w, 1); });
  return out;
})();
if(dupes.length) bad("跨級重複字 " + dupes.length + " 個: " + dupes.slice(0,5));

/* 遊戲取題池：模擬各級是否都取得出足夠題目 */
const poolSim = lid => {
  const ws = D.VOCAB[lid].filter(w => /^[a-z]{3,12}$/.test(w.w) && w.zh);
  const c = ws.filter(w => w.k);
  const r = ws.filter(w => !w.k).sort((a,b) => (a.f||999999)-(b.f||999999)).slice(0,600);
  return c.concat(r);
};
for(const lid of Object.keys(D.VOCAB)){
  const pool = poolSim(lid);
  const gl = new Set(pool.map(w => w.zh));
  if(pool.length < 100) bad(lid + " 取題池只有 " + pool.length + " 字");
  if(gl.size < 50) bad(lid + " 取題池可用的相異釋義只有 " + gl.size);
  const spell = pool.filter(w => w.w.length >= 4);
  if(spell.length < 50) bad(lid + " 拼字可用字只有 " + spell.length);
  console.log("  " + lid + " 取題池 " + pool.length + " 字（相異釋義 " + gl.size + "，拼字可用 " + spell.length + "）");
}

/* 文法 */
let qn = 0;
for(const lid of Object.keys(D.GRAMMAR)){
  if(D.GRAMMAR[lid].length !== 12) bad(lid + " 文法單元 " + D.GRAMMAR[lid].length + " 個");
  D.GRAMMAR[lid].forEach(u => {
    u.quiz.forEach((q,qi) => {
      qn++;
      const tag = lid + " «" + u.t + "» Q" + (qi+1);
      if(q.o.length !== 4) bad("選項非 4: " + tag);
      if(new Set(q.o).size !== 4) bad("選項重複: " + tag);
      if(!(q.a >= 0 && q.a < 4)) bad("答案索引: " + tag);
      if(!q.why) bad("缺解析: " + tag);
    });
    if(u.points.length < 2) bad("重點過少: " + lid + " " + u.t);
    if(u.ex.length < 2) bad("例句過少: " + lid + " " + u.t);
  });
}

/* 重組句 */
for(const lid of Object.keys(D.SENTENCES)){
  if(D.SENTENCES[lid].length !== 12) bad(lid + " 重組句 " + D.SENTENCES[lid].length + " 句");
  D.SENTENCES[lid].forEach(s => {
    const t = s.en.replace(/\s+/g," ").trim().split(" ");
    if(t.join(" ") !== s.en.trim()) bad("無法還原: " + s.en);
  });
}

console.log();
console.log("單字", all.length, "（精選", core.length + "）",
  "| 音標", all.filter(w => w.ipa).length,
  "| 英文釋義", all.filter(w => w.d).length);
console.log("文法單元", Object.values(D.GRAMMAR).flat().length, "| 測驗題", qn,
  "| 例句", Object.values(D.GRAMMAR).flat().reduce((n,u) => n + u.ex.length, 0),
  "| 重組句", Object.values(D.SENTENCES).flat().length);
console.log("檔案", Math.round(html.length/1024), "KB");
console.log(fail ? "\n=== " + fail + " 項失敗 ===" : "\n=== 全部通過 ===");
process.exit(fail ? 1 : 0);

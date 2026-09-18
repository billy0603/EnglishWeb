const fs = require("fs");
const {NEW, ORDER} = require("./grammar-new.js");

const path = "../english-lab.html";
const html = fs.readFileSync(path, "utf8");
const src = html.match(/<script>([\s\S]*)<\/script>/)[1];
const OLD = new Function(src.slice(0, src.indexOf("const GAMES")) + "; return {GRAMMAR, SENTENCES};")();

/* ── 合併並依教學順序排列 ─────────────────────────────── */
const GRAMMAR = {};
let problems = 0;
for(const lid of ["L1","L2","L3"]){
  const merged = OLD.GRAMMAR[lid].concat(NEW[lid]);
  const order = ORDER[lid];
  merged.forEach(u => {
    if(order.indexOf(u.t) < 0){ console.log("!! 未列入順序表:", lid, u.t); problems++; }
  });
  order.forEach(t => {
    if(!merged.some(u => u.t === t)){ console.log("!! 順序表有但找不到單元:", lid, t); problems++; }
  });
  GRAMMAR[lid] = merged.slice().sort((a,b) => order.indexOf(a.t) - order.indexOf(b.t));
}

/* ── 句子重組：每級擴到 12 句 ─────────────────────────── */
const MORE = {
L1:[
 {en:"She usually walks to the market.",zh:"她通常走路去市場。"},
 {en:"My father does not drink coffee.",zh:"我爸爸不喝咖啡。"},
 {en:"How much does this ticket cost?",zh:"這張票多少錢？"},
 {en:"There are two apples in the bag.",zh:"袋子裡有兩顆蘋果。"},
 {en:"We were very tired after the trip.",zh:"旅行之後我們非常累。"},
 {en:"Please bring your umbrella tomorrow.",zh:"明天請帶你的傘。"}
],
L2:[
 {en:"The report was written by two interns.",zh:"這份報告是兩位實習生寫的。"},
 {en:"I have never been to Japan before.",zh:"我以前從沒去過日本。"},
 {en:"While she was cooking, the phone rang.",zh:"她在煮飯的時候電話響了。"},
 {en:"He asked me if I needed help.",zh:"他問我需不需要幫忙。"},
 {en:"This problem is much harder than it looks.",zh:"這個問題比看起來難得多。"},
 {en:"They are looking into the complaint now.",zh:"他們正在調查這則投訴。"}
],
L3:[
 {en:"Despite the delay, the team met the deadline.",zh:"儘管延誤，團隊還是趕上了期限。"},
 {en:"Not only did she finish early, but she also helped others.",zh:"她不只提早完成，還幫了其他人。"},
 {en:"The principle on which the argument rests is questionable.",zh:"這個論點所依據的原則很有問題。"},
 {en:"I wish I had asked for more details.",zh:"真希望我當時多問了一些細節。"},
 {en:"The findings suggest a link, but not a cause.",zh:"這些發現顯示有關聯，但不是因果。"},
 {en:"Having considered every option, they chose to wait.",zh:"考慮過所有選項後，他們選擇等待。"}
]};
const SENTENCES = {};
for(const lid of ["L1","L2","L3"]) SENTENCES[lid] = OLD.SENTENCES[lid].concat(MORE[lid]);

/* ── 驗證 ─────────────────────────────────────────────── */
for(const lid of ["L1","L2","L3"]){
  GRAMMAR[lid].forEach((u,ui) => {
    if(!u.t || !u.zh || !u.points || !u.ex || !u.quiz){ console.log("!! 缺欄位", lid, ui, u.t); problems++; }
    if(u.quiz.length !== 3){ console.log("!! 題數非 3", lid, u.t, u.quiz.length); problems++; }
    u.quiz.forEach((q,qi) => {
      const tag = lid + " «" + u.t + "» Q" + (qi+1);
      if(q.o.length !== 4){ console.log("!! 選項非 4 個", tag, q.o.length); problems++; }
      if(new Set(q.o).size !== q.o.length){ console.log("!! 選項重複", tag); problems++; }
      if(!(q.a >= 0 && q.a < q.o.length)){ console.log("!! 答案索引超範圍", tag); problems++; }
      if(!q.why){ console.log("!! 缺解析", tag); problems++; }
    });
    u.ex.forEach(e => { if(!e.en || !e.zh){ console.log("!! 例句缺欄位", lid, u.t); problems++; } });
  });
  SENTENCES[lid].forEach(s => {
    const t = s.en.replace(/\s+/g," ").trim().split(" ");
    if(t.join(" ") !== s.en.trim()){ console.log("!! 重組句無法還原", lid, s.en); problems++; }
    if(t.length < 4){ console.log("!! 重組句過短", lid, s.en); problems++; }
  });
}

if(problems){ console.log("\n共 " + problems + " 個問題，未寫入。"); process.exit(1); }

const out = "const GRAMMAR = " + JSON.stringify(GRAMMAR).replace(/\},\{/g, "},\n{") + ";\n\n"
          + "const SENTENCES = " + JSON.stringify(SENTENCES).replace(/\},\{/g, "},\n{") + ";\n";
fs.writeFileSync("grammar-full.js", out);

console.log("文法單元:", ["L1","L2","L3"].map(l => l + "=" + GRAMMAR[l].length).join("  "),
  "| 總計", ["L1","L2","L3"].reduce((n,l) => n + GRAMMAR[l].length, 0));
console.log("測驗題數:", ["L1","L2","L3"].map(l =>
  l + "=" + GRAMMAR[l].reduce((n,u) => n + u.quiz.length, 0)).join("  "),
  "| 總計", ["L1","L2","L3"].reduce((n,l) => n + GRAMMAR[l].reduce((m,u) => m + u.quiz.length, 0), 0));
console.log("例句數:", ["L1","L2","L3"].reduce((n,l) => n + GRAMMAR[l].reduce((m,u) => m + u.ex.length, 0), 0));
console.log("重組句:", ["L1","L2","L3"].map(l => l + "=" + SENTENCES[l].length).join("  "));
console.log("輸出:", Math.round(fs.statSync("grammar-full.js").size/1024), "KB");

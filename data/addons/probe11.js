/* v10 / v11 / v12 自我檢查
     v10 單字圖示：對照表乾淨、字都在單字庫裡、字型畫得出來、
                   看圖記憶湊得出四個不撞圖的選項
     v11 情境會話：新增 36 場的結構、id 不重複、生字與句型
                   真的出現在對話裡（不然那張卡是憑空冒出來的）
     v12 線上圖片：預設關閉、快取和進度分開存、接點還在

   讀的是 addons 與基底檔，不依賴建置產物。 */
const fs = require("fs");
const path = require("path");
const HERE = __dirname;
const ROOT = path.join(HERE, "..", "..");

let bad = 0;
const fail = m => { console.log("  ✗ " + m); bad++; };
const j = f => JSON.parse(fs.readFileSync(path.join(HERE, f), "utf8"));

/* ══ v10：單字圖示 ══════════════════════════════════════ */
const WP = j("wordpics.json");
const pics = WP.pics;
const der = WP.derived || {};
const words = Object.keys(pics);
console.log("圖示:", WP.n, "筆（直接）＋", Object.keys(der).length, "筆（同源字借用）· 建於", WP.built);
if(words.length !== WP.n) fail("n 和實際筆數對不上：" + WP.n + " vs " + words.length);
if(WP.n < 600) fail("有圖的字太少（" + WP.n + "），圖像記憶會撐不起一個遊戲");

words.forEach(w => {
  if(!/^[a-z]{3,14}$/.test(w)) fail("奇怪的字形: " + w);
  const e = pics[w];
  if(!e) fail(w + " 沒有圖示");
  /* 一個圖示最多兩個碼位（本體 + 變異選擇符）。ZWJ 組合（🧑‍⚕️）
     例外放行，那是刻意收的職業類圖示。 */
  const cps = [...e].length;
  if(cps > 2 && e.indexOf("‍") < 0) fail(w + " 的圖示碼位太多: " + e);
  if(!/\p{Extended_Pictographic}/u.test(e)) fail(w + " 的值不是 emoji: " + e);
});

/* 字型畫不出來的新 emoji 不該混進來 */
const TEST = path.join(HERE, "..", "pic-src", "emoji-test.txt");
if(fs.existsSync(TEST)){
  const bare = e => String(e).replace(/[︎️]/g, "");
  const tooNew = new Set();
  for(const line of fs.readFileSync(TEST, "utf8").split("\n")){
    const m = line.match(/;\s*\S+\s*#\s*(\S+)\s+E(\d+\.\d+)/);
    if(m && parseFloat(m[2]) > 14.0) tooNew.add(bare(m[1]));
  }
  const late = words.filter(w => tooNew.has(bare(pics[w])));
  if(late.length) fail("有 " + late.length + " 個圖示是 E14 之後才有的，舊系統會變空白方框（"
    + late.slice(0, 6).map(w => w + " " + pics[w]).join(" ") + "）");
  else console.log("圖示版本: 全部在 E14.0 以內");
} else {
  console.log("（沒有 data/pic-src/emoji-test.txt，跳過版本檢查）");
}

/* 圖示要對得回單字庫，否則卡片上永遠不會出現 */
const base = fs.readFileSync(path.join(ROOT, "english-lab.backup-20260824.html"), "utf8");
const iv = base.indexOf("const VOCAB = ");
const jv = base.indexOf("\nconst GRAMMAR = ", iv);
if(iv < 0 || jv < 0){ console.log("  ✗ 基底檔裡找不到 VOCAB"); process.exit(1); }
const VOCAB = new Function(base.slice(iv, jv) + "; return VOCAB;")();
const LV = ["L1", "L2", "L3"];
const lib = new Map();
LV.forEach(l => VOCAB[l].forEach(e => { if(!lib.has(e.w)) lib.set(e.w, {l, e}); }));

const orphan = words.filter(w => !lib.has(w));
if(orphan.length) fail(orphan.length + " 個有圖的字不在單字庫裡（" + orphan.slice(0, 8).join(" ") + "）");
const byLv = {L1:0, L2:0, L3:0};
words.forEach(w => { if(lib.has(w)) byLv[lib.get(w).l]++; });
console.log("分佈:", JSON.stringify(byLv));

/* 看圖記憶：每一級都要湊得出一局，而且干擾項不能跟答案撞圖 */
const POOLMAX = {L1:25000, L2:15000, L3:15000};
LV.forEach(l => {
  const pool = VOCAB[l].filter(w =>
    /^[a-z]{3,12}$/.test(w.w) && w.zh && (w.k || (w.f || 9e5) <= POOLMAX[l]) && pics[w.w]);
  const distinct = new Set(pool.map(w => pics[w.w])).size;
  console.log(l, "有圖且在練習範圍:", pool.length, "· 相異圖示:", distinct);
  if(distinct < 20) fail(l + " 的相異圖示只有 " + distinct + " 個，出不了一局看圖記憶");
});

/* 同一個圖示對到太多字，選項就會有兩個都算對 */
const rev = {};
words.forEach(w => (rev[pics[w]] = rev[pics[w]] || []).push(w));
const busy = Object.entries(rev).filter(([, ws]) => ws.length > 8);
if(busy.length) fail("有圖示對到超過八個字：" + busy.map(([e, ws]) => e + " " + ws.length).join(" "));

/* 同源字借用：來源必須自己有圖，而且不能自己借自己 */
let dbad = 0;
for(const [w, base] of Object.entries(der)){
  if(!/^[a-z]{3,14}$/.test(w)) { fail("同源字鍵怪異: " + w); dbad++; }
  if(!pics[base]){ fail(w + " 借自 " + base + "，但 " + base + " 自己沒有圖"); dbad++; }
  if(pics[w]){ fail(w + " 自己有圖，不該再借"); dbad++; }
  if(w === base){ fail(w + " 借自己"); dbad++; }
  if(dbad > 6) break;
}
if(!dbad) console.log("同源字借用: 來源都成立");
if(Object.keys(der).length < 200) fail("同源字借用只有 " + Object.keys(der).length + " 筆，太少");

/* 模組與 splice 的接點 */
const js = fs.readFileSync(path.join(HERE, "lab-pics.js"), "utf8");
[["取圖", "function picTag("], ["卡片區塊", "function picBlock("],
 ["同源字來源", "const picBase ="], ["題池", "function picPool("],
 ["看圖記憶", "function playPic("], ["登錄遊戲", "GAMEFN.pic"],
 ["migrate10", "function migrate10("]].forEach(([n, k]) => {
  if(js.indexOf(k) < 0) fail("lab-pics.js 少了「" + n + "」");
});
const sp = fs.readFileSync(path.join(HERE, "splice.py"), "utf8");
[["卡片正面", "${picBlock(w)}"], ["單字清單", "${picTag(w)}<b>"],
 ["單字頁篩選", "if(S.picOnly) ws = ws.filter(w => hasPic(w));"],
 ["篩選鈕", 'id="picOnly"'], ["資料注入", 'jsconst("WORDPICS"'],
 ["migrate10", "migrate10();"], ["十六種玩法", "十六種玩法"]].forEach(([n, k]) => {
  if(sp.indexOf(k) < 0) fail("splice.py 少了「" + n + "」");
});

/* 從原型長出可能的詞形。規則變化用構詞，不規則的只列這裡真的用到的
   —— 這是自我檢查，不是詞形分析器，寧可少列也不要假裝完整。 */
const IRREG = {
  be:["am", "is", "are", "was", "were", "been"], hold:["held"], leave:["left"],
  keep:["kept"], send:["sent"], get:["got"], take:["took", "taken"],
  come:["came"], run:["ran"], pay:["paid"], find:["found"], bring:["brought"],
  buy:["bought"], catch:["caught"], teach:["taught"], think:["thought"],
  fall:["fell", "fallen"], split:["split"], put:["put"], cut:["cut"], cost:["cost"]
};
function forms(w){
  const out = [w, w + "s", w + "es", w + "ed", w + "ing", w + "d"];
  if(/e$/.test(w)) out.push(w.slice(0, -1) + "ing", w.slice(0, -1) + "ed");
  if(/y$/.test(w)) out.push(w.slice(0, -1) + "ies", w.slice(0, -1) + "ied");
  if(/[^aeiou][aeiou][^aeiouwxy]$/.test(w)) out.push(w + w.slice(-1) + "ed", w + w.slice(-1) + "ing");
  return out.concat(IRREG[w] || []);
}

/* ══ v11：情境會話 ═════════════════════════════════════ */
const NEWFILES = ["dialogues-work.json", "dialogues-social.json",
                  "dialogues-campus.json", "dialogues-travel.json"];
const DNEW = NEWFILES.flatMap(f => j(f));
const DALL = j("dialogues.json").concat(j("dialogues-more.json"), DNEW);
console.log("\n對話:", DALL.length, "場（v11 新增 " + DNEW.length + "）");
if(DNEW.length < 36) fail("v11 新增的場數不足 36（" + DNEW.length + "）");

const ids = DALL.map(d => d.id);
if(new Set(ids).size !== ids.length){
  const seen = new Set(), dup = [];
  ids.forEach(i => { if(seen.has(i)) dup.push(i); seen.add(i); });
  fail("對話 id 重複: " + dup.join(" "));
}

const lvCount = {};
DNEW.forEach(d => {
  ["id", "lv", "title", "zh", "tags", "scene", "roles", "turns", "patterns", "gloss"].forEach(k => {
    if(!d[k]) fail(d.id + " 缺欄位 " + k);
  });
  if(!/^(A2|B1|B2|C1)$/.test(d.lv)) fail(d.id + " 的分級怪異: " + d.lv);
  else lvCount[d.lv] = (lvCount[d.lv] || 0) + 1;
  if(!d.roles.a || !d.roles.b) fail(d.id + " 角色不完整");
  if(d.turns.length < 10) fail(d.id + " 只有 " + d.turns.length + " 句，太短");
  ["a", "b"].forEach(r => {
    const mine = d.turns.filter(t => t.r === r);
    if(mine.length < 4) fail(d.id + " 角色 " + r + " 台詞太少（" + mine.length + "）");
  });
  d.turns.forEach((t, i) => {
    if(t.r !== "a" && t.r !== "b") fail(d.id + " 第 " + (i + 1) + " 句角色代號怪異: " + t.r);
    if(!t.en || !t.zh) fail(d.id + " 第 " + (i + 1) + " 句缺英文或中譯");
    if(!/[一-鿿]/.test(t.zh || "")) fail(d.id + " 第 " + (i + 1) + " 句的中譯沒有中文");
  });
  if(d.patterns.length !== 5) fail(d.id + " 的句型卡不是 5 張（" + d.patterns.length + "）");
  if(d.gloss.length !== 5) fail(d.id + " 的生字不是 5 個（" + d.gloss.length + "）");
  d.patterns.forEach(p => { if(!p.en || !p.zh || !p.note) fail(d.id + " 有句型卡欄位不全"); });
  d.gloss.forEach(g => { if(!g.w || !g.zh) fail(d.id + " 有生字欄位不全"); });

  /* 生字要真的出現在這場對話裡，否則那張卡是憑空冒出來的。
     對話裡多半是變化形（hold up → held everything up），所以比對的是
     一組候選詞形，不是原字。 */
  const text = " " + d.turns.map(t => t.en).join(" ").toLowerCase().replace(/[^a-z ]/g, " ")
    .replace(/\s+/g, " ") + " ";
  const inText = f => text.indexOf(" " + f + " ") >= 0;
  d.gloss.forEach(g => {
    /* 連字號當成分隔（carry-on 在對話裡就是 carry on 兩個詞），
       每一段都各自比對詞形 —— open item 在對話裡是 open items。 */
    const parts = g.w.toLowerCase().replace(/[^a-z]+/g, " ").split(" ").filter(Boolean);
    if(!parts.length) return;
    const miss = parts.filter(x => !forms(x).some(inText));
    if(miss.length) fail(d.id + " 的生字「" + g.w + "」沒有出現在對話裡（缺 " + miss.join(" ") + "）");
  });
});
console.log("v11 分級:", JSON.stringify(lvCount),
  "· 平均句數:", (DNEW.reduce((n, d) => n + d.turns.length, 0) / DNEW.length).toFixed(1));

/* 主題要真的分散，不然「補了 36 場」等於補了同一場 36 次 */
const tags = {};
DNEW.forEach(d => (d.tags || []).forEach(t => tags[t] = (tags[t] || 0) + 1));
console.log("v11 主題:", Object.entries(tags).sort((a, b) => b[1] - a[1])
  .map(([t, n]) => t + n).join(" "));
if(Object.keys(tags).length < 10) fail("主題只有 " + Object.keys(tags).length + " 種，太集中");

/* 對話排序遊戲要抽得到題 */
const orderable = DALL.filter(d => d.turns.length >= 6);
if(orderable.length < 30) fail("可出對話排序的場次只有 " + orderable.length);

if(sp.indexOf("dialogues-work.json") < 0) fail("splice.py 沒有載入 v11 的對話檔");

/* ══ v12：線上圖片 ═════════════════════════════════════ */
const wp = fs.readFileSync(path.join(HERE, "lab-webpic.js"), "utf8");
[["批次抓取", "async function wpRun("], ["卡片繪製", "function wpPaint("],
 ["預取鄰近字", "function wpNeighbors("], ["出處連結", "function wpCredit("],
 ["失敗冷卻", "wpCooldown"], ["消歧義過濾", "disambiguation"],
 ["migrate12", "function migrate12("]].forEach(([n, k]) => {
  if(wp.indexOf(k) < 0) fail("lab-webpic.js 少了「" + n + "」");
});
/* 預設一定要是關閉的：這是唯一會連外的單字功能 */
if(!/S\.webpic === undefined\) S\.webpic = false/.test(wp))
  fail("lab-webpic.js 沒有把 S.webpic 預設成 false");
/* 每一條連外的路都要被開關擋住 */
const fetchLines = wp.split("\n").filter(l => l.indexOf("fetch(") >= 0);
if(fetchLines.length !== 1) fail("lab-webpic.js 裡有 " + fetchLines.length + " 個 fetch，應該只有一個");
if(wp.indexOf("if(wpBusy || !S.webpic") < 0) fail("wpRun 沒有檢查 S.webpic 就可能連外");
if(!/function wpQueue[^]{0,60}if\(!S\.webpic\) return;/.test(wp))
  fail("wpQueue 沒有檢查 S.webpic");
/* 圖片快取要和進度分開存，否則備份檔會被塞爆 */
if(wp.indexOf('const WPKEY = "eng-lab-pic-v1"') < 0) fail("圖片快取沒有用自己的 localStorage 鍵");
if(wp.indexOf("S.pics") >= 0 || wp.indexOf("S.wpic") >= 0) fail("圖片快取不該存進 S（會進備份檔）");
/* 有 emoji 的字不該連外 */
if(wp.indexOf("!picOf(w)") < 0) fail("wpEligible 沒有排除已經有 emoji 的字");

const spw = sp.indexOf("lab-webpic.js") >= 0 && sp.indexOf("migrate12();") >= 0;
if(!spw) fail("splice.py 沒有接上 lab-webpic");

/* 產出檔裡也要真的有 */
const out = path.join(ROOT, "english-lab.html");
if(fs.existsSync(out)){
  const html = fs.readFileSync(out, "utf8");
  ["const WORDPICS = ", "function playPic(", 'id="picOnly"', "migrate10();",
   "Checking In with Overweight Baggage", "Going Through Immigration",
   "function picBlock(", "圖示借自同源字",
   "function wpRun(", "migrate12();", "eng-lab-pic-v1"].forEach(k => {
    if(html.indexOf(k) < 0) fail("english-lab.html 裡找不到 " + k + "（重跑 splice.py）");
  });
} else {
  console.log("（還沒建置 english-lab.html，跳過產出檔檢查）");
}

console.log(bad ? "\n" + bad + " 個問題" : "\n全部通過");
process.exit(bad ? 1 : 0);

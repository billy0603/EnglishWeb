/* v10 / v11 / v12 自我檢查
     v10 單字圖示：對照表乾淨、字都在單字庫裡、字型畫得出來、
                   看圖記憶湊得出四個不撞圖的選項
     v11 情境會話：新增 36 場的結構、id 不重複、生字與句型
                   真的出現在對話裡（不然那張卡是憑空冒出來的）
     v12 線上圖片：三段式抓圖的接點都在、評分擋得掉已知的壞圖、
                   清單縮圖不會自己連外、快取和進度分開存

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
[["A 段：維基百科批次", "async function wpStageA("],
 ["B/C 段：Wikidata 閘門與 Commons 搜尋", "async function wpStageBC("],
 ["排程", "async function wpRun("], ["候選評分", "function wpScore("],
 ["上位詞關鍵字", "function wpCtx("], ["類別閘門", "function wpCatOk("],
 ["卡片繪製", "function wpPaint("], ["換下一張候選", "function wpSkip("],
 ["清單縮圖", "function wpThumbs("], ["預取鄰近字", "function wpNeighbors("],
 ["出處連結", "function wpCredit("], ["失敗冷卻", "wpCooldown"],
 ["消歧義過濾", "disambiguation"], ["migrate12", "function migrate12("]].forEach(([n, k]) => {
  if(wp.indexOf(k) < 0) fail("lab-webpic.js 少了「" + n + "」");
});
/* v12.1：預設改成開啟，所以「講一次這會連外」變成硬性要求 ——
   預設值與那句說明是一組的，少了任何一半都不該過。 */
if(!/S\.webpic === undefined\) S\.webpic = true/.test(wp))
  fail("lab-webpic.js 沒有把 S.webpic 預設成 true");
if(wp.indexOf("S.webpicSeen") < 0)
  fail("改預設值卻沒有一次性旗標：舊使用者存著的 false 不會被翻過來");
if(wp.indexOf("function wpNotice(") < 0 || wp.indexOf("維基媒體會知道你查了哪個字") < 0)
  fail("預設開啟卻沒有第一次的連外說明");
/* 每一條連外的路都要被開關擋住。三段抓取共用同一個 wpJson，
   所以整個檔案裡還是只該有一個 fetch。 */
const fetchLines = wp.split("\n").filter(l => l.indexOf("fetch(") >= 0);
if(fetchLines.length !== 1) fail("lab-webpic.js 裡有 " + fetchLines.length + " 個 fetch，應該只有一個");
if(wp.indexOf("if(wpBusy || !S.webpic") < 0) fail("wpRun 沒有檢查 S.webpic 就可能連外");
if(!/function wpQueue[^]{0,60}if\(!S\.webpic\) return;/.test(wp))
  fail("wpQueue 沒有檢查 S.webpic");
if(!/function wpThumbs[^]{0,80}if\(!S\.webpic/.test(wp))
  fail("wpThumbs 沒有檢查 S.webpic");
/* 清單一頁 120 列，要是縮圖也會觸發抓取，捲一下就是上百次請求。
   清單只准用「已經查到的」結果。 */
const thumbFn = wp.slice(wp.indexOf("function wpThumbs("), wp.indexOf("function wpWatchLists("));
if(thumbFn.indexOf("wpQueue") >= 0) fail("wpThumbs 會觸發抓取：清單只該用查過的結果");
if(thumbFn.indexOf("if(!wpCur(word)) return;") < 0) fail("wpThumbs 沒有擋掉還沒查到圖的字");
if(wp.indexOf("IntersectionObserver") < 0) fail("清單縮圖沒有做捲到才載入");
/* 圖片快取要和進度分開存，否則備份檔會被塞爆 */
if(wp.indexOf('const WPKEY  = "eng-lab-pic-v2"') < 0) fail("圖片快取沒有用自己的 localStorage 鍵");
if(wp.indexOf("S.pics") >= 0 || wp.indexOf("S.wpic") >= 0) fail("圖片快取不該存進 S（會進備份檔）");
/* 有 emoji 的字不該連外 */
if(!/wpEligible = w => \{[^]{0,80}picOf\(w\)/.test(wp)) fail("wpEligible 沒有排除已經有 emoji 的字");
/* 非名詞一律不找圖：honest 會配到一枚叫 Honest John 的飛彈、
   negotiate 配到一款叫 Negotiate 的字體，而且分數都很高，評分分不出來。 */
if(wp.indexOf("const wpNounish = pos =>") < 0) fail("沒有 wpNounish：非名詞的閑門不見了");
if(!/wpEligible = w => \{[^]{0,240}wpNounish\(/.test(wp))
  fail("wpEligible 沒有用 wpNounish 擋掉非名詞");
const wpNounish = new Function(
  wp.slice(wp.indexOf("const wpNounish = pos =>"), wp.indexOf("const wpEligible = w =>"))
  + "; return wpNounish;")();
[["n.", 1], ["v. / n.", 1], ["n. / v.", 1], ["", 1], [undefined, 1],
 ["adj.", 0], ["v.", 0], ["adv.", 0], ["prep.", 0], ["conj.", 0]].forEach(([pos, want]) => {
  if(!!wpNounish(pos) !== !!want)
    fail("詞性閑門：「" + pos + "」應該" + (want ? "過" : "擋"));
});

/* ── 評分是這個模組唯一的判斷力，所以拿實際踩過的例子當回歸測試：
      把 WPJUNK / wpForms / wpScore 這一段切出來直接跑。 */
const wpScore = new Function(
  wp.slice(wp.indexOf("const WPJUNK = new Set("), wp.indexOf("const wpMime = t =>"))
  + "; return wpScore;")();
const WMIN = 20;
/* [檔名, 字, 期望, 為什麼] —— 期望 1 = 該收，0 = 該擋 */
[["File:Stapler.jpg",                  "stapler",  1, "檔名就是那個字，最理想的情況"],
 ["File:McGill Stapler.jpg",           "stapler",  1, "前面掛一個品牌還是收"],
 ["File:Lautrec in bed 1893.jpg",      "blanket",  0, "羅特列克那張油畫（v12 第一版的首圖）"],
 ["File:Blanket, Texas.jpg",           "blanket",  0, "德州一個叫 Blanket 的小鎮"],
 ["File:Commons-logo.svg",             "blanket",  0, "維基自己的介面圖示"],
 ["File:Question book-new.svg",        "invoice",  0, "維基的模板圖示"],
 ["File:Pressure cooker.jpg",          "cooker",   1, "加一個修飾語的具體物件"],
 ["File:Hostel Dormitory.jpg",         "hostel",   1, ""],
 ["File:ReceiptSwiss.jpg",             "receipt",  1, "檔名連在一起也要認得出來"],
 ["File:Ladder (2259246071).jpg",      "ladder",   1, "Commons 的流水號不該扣到不及格"],
 ["File:US-BEP-Receipt for currency (23 July 1915).jpg", "receipt", 0, "年份＋館藏編號＝老文件"],
 ["File:WW2-Holocaust-Europe.png",     "steel",    0, "完全沒提到那個字"],
 ["File:Monet dejeunersurlherbe.jpg",  "blanket",  0, "莫內那張畫"],
 ["File:Rap allstars (2).jpg",         "rap",      1, ""],
 ["File:Signature Paul von Hindenburg.jpg", "signature", 1, "人名在前，但那確實是一個簽名"]
].forEach(([f, w, want, why]) => {
  const mime = /\.jpe?g$/i.test(f) ? "image/jpeg"
    : /\.png$/i.test(f) ? "image/png" : /\.svg$/i.test(f) ? "image/svg+xml" : "";
  const got = wpScore(f, w, [], mime, 0);
  if(want ? got < WMIN : got >= WMIN)
    fail("評分：" + f.replace(/^File:/, "") + " 對 " + w + " 得 " + got
      + "，應該" + (want ? "收（≥" + WMIN + "）" : "擋（<" + WMIN + "）")
      + (why ? " —— " + why : ""));
});
/* 類別閘門：Blankets 對得回 blanket；Honesty 那一區是一種植物，不能過 */
const wpCatOk = new Function(
  wp.slice(wp.indexOf("const wpForms = w =>"), wp.indexOf("/* 單字庫的英文釋義"))
  + wp.slice(wp.indexOf("function wpCatOk("), wp.indexOf("async function wpStageBC("))
  + "; return wpCatOk;")();
[["Blankets", "blanket", 1], ["Staplers", "stapler", 1], ["Invoices", "invoice", 1],
 ["Drawers (furniture)", "drawer", 1], ["The Holocaust", "holocaust", 1],
 ["Honesty", "honest", 0], ["Buildings in Brisbane, Queensland", "building", 0],
 ["Films directed by Steven Spielberg", "film", 0]].forEach(([c, w, want]) => {
  if(!!wpCatOk(c, w) !== !!want)
    fail("類別閘門：「" + c + "」對 " + w + " 應該" + (want ? "過" : "擋"));
});

/* ── 「畫得出來嗎」的閘門：抽象名詞照樣會抓回分數很高但沒用的圖，
      所以這一關擋的是概念，不是檔名。實測踩過的字全部列進來當回歸測試。 */
var REALD = {
  blanket:"n. bedding that keeps a person warm in bed",
  stapler:"n. a machine that inserts staples into sheets of paper in order to fasten them",
  drawer:"n. a boxlike container in a piece of furniture; made so as to slide in and out",
  bedroom:"n. a room used primarily for sleeping",
  ladder:"n. steps consisting of two parallel members connected by rungs; for climbing up",
  invoice:"v. send an bill to",
  paycheck:"n. a check issued in payment of wages or salary",
  pine:"n. a coniferous tree",
  start:"n. the beginning of anything",
  name:"n. a language unit by which a person or thing is known",
  plan:"n. a series of steps to be carried out or goals to be accomplished",
  son:"n. a male human offspring",
  news:"n. information about recent and important events",
  future:"n. the time yet to come",
  message:"n. a communication (usually brief) that is written or spoken or signaled",
  habit:"n. an established custom",
  homework:"n. preparatory school work done outside school (especially at home)",
  efficiency:"n. the ratio of the output to the input of any system",
  awareness:"n. having knowledge of",
  nothing:""
};
/* 這幾個字的英文釋義照單字庫原文抄下來 —— 閘門判的就是這一段文字 */
const wpReal = new Function("REALD",
  wp.slice(wp.indexOf("const WPREAL = new Set("), wp.indexOf("/* 有 emoji 就不必連外"))
    .replace("const e = wpEntry(word);", "const e = {d:(REALD[word] || \"\")};")
  + "; return wpReal;")(REALD);
[["blanket", 1], ["stapler", 1], ["drawer", 1], ["bedroom", 1], ["ladder", 1],
 ["invoice", 1], ["paycheck", 1], ["pine", 1],
 ["rope", 1], ["street", 1],                    /* 字本身就是實體類別 */
 ["start", 0], ["name", 0], ["plan", 0], ["son", 0], ["news", 0], ["future", 0],
 ["message", 0], ["habit", 0], ["homework", 0], ["efficiency", 0], ["awareness", 0],
 ["nothing", 0]].forEach(([w, want]) => {
  if(!!wpReal(w) !== !!want)
    fail("畫得出來嗎：" + w + " 應該" + (want ? "過" : "擋"));
});

/* 閘門在真實單字庫上放行多少 —— 這個數字就是線上圖片的天花板 */
const realIdx = {};
for(const l of ["L1", "L2", "L3"]) for(const it of VOCAB[l]) if(!realIdx[it.w]) realIdx[it.w] = it;
const wpRealLive = new Function("realIdx",
  wp.slice(wp.indexOf("const WPREAL = new Set("), wp.indexOf("/* 有 emoji 就不必連外"))
    .replace("const e = wpEntry(word);", "const e = realIdx[word];")
  + "; return wpReal;")(realIdx);
{
  const lent = WP.derived || {};
  let noun = 0, pass = 0, gap = 0;
  for(const w in realIdx){
    const e = realIdx[w];
    if(!/\bn\./.test(e.pos || "")) continue;
    noun++;
    if(!wpRealLive(w)) continue;
    pass++;
    if(!pics[w] && !pics[lent[w]]) gap++;     /* 沒有 emoji，正是線上圖片要補的洞 */
  }
  console.log("\n線上圖片閘門: 名詞 " + noun + " 個，判定畫得出來 " + pass
    + "（" + Math.round(pass / noun * 100) + "%）· 其中沒有 emoji 的 " + gap + " 個是要去網路上找的");
}

const spw = sp.indexOf("lab-webpic.js") >= 0 && sp.indexOf("migrate12();") >= 0;
if(!spw) fail("splice.py 沒有接上 lab-webpic");

/* 產出檔裡也要真的有 */
const out = path.join(ROOT, "english-lab.html");
if(fs.existsSync(out)){
  const html = fs.readFileSync(out, "utf8");
  ["const WORDPICS = ", "function playPic(", 'id="picOnly"', "migrate10();",
   "Checking In with Overweight Baggage", "Going Through Immigration",
   "function picBlock(", "圖示借自同源字",
   "async function wpStageA(", "migrate12();", "eng-lab-pic-v2"].forEach(k => {
    if(html.indexOf(k) < 0) fail("english-lab.html 裡找不到 " + k + "（重跑 splice.py）");
  });
} else {
  console.log("（還沒建置 english-lab.html，跳過產出檔檢查）");
}

console.log(bad ? "\n" + bad + " 個問題" : "\n全部通過");
process.exit(bad ? 1 : 0);

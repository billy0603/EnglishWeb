/* v15 自我檢查：討論題目

   這個模組的資料結構比別的深（題目 / 背景 / 引導問題 / 正反 / 句型 / 字彙），
   缺一塊在畫面上不會壞掉、只會少一段，所以要逐層驗。

   另外驗兩件會讓內容失去意義的事：
     · 正反論點不能重複（兩邊講一樣的話，就不是討論）
     · 關鍵字彙要查得到單字庫，否則排不進複習 */
const fs = require("fs");
const path = require("path");
const HERE = __dirname;
const ROOT = path.join(HERE, "..", "..");

let bad = 0;
const fail = m => { console.log("  ✗ " + m); bad++; };
const j = f => JSON.parse(fs.readFileSync(path.join(HERE, f), "utf8"));

const D = j("discuss-life.json").concat(j("discuss-society.json"));
console.log("討論題目:", D.length, "題 ·",
            D.reduce((n, d) => n + d.ask.length, 0), "個引導問題 ·",
            D.reduce((n, d) => n + d.words.length, 0), "個字彙");
if(D.length < 16) fail("題目不足 16（" + D.length + "）");

const base = fs.readFileSync(path.join(ROOT, "english-lab.backup-20260824.html"), "utf8");
const iv = base.indexOf("const VOCAB = ");
const jv = base.indexOf("\nconst GRAMMAR = ", iv);
if(iv < 0 || jv < 0){ console.log("  ✗ 基底檔裡找不到 VOCAB"); process.exit(1); }
const VOCAB = new Function(base.slice(iv, jv) + "; return VOCAB;")();
const lib = new Map();
["L1", "L2", "L3"].forEach(l => VOCAB[l].forEach(e => { if(!lib.has(e.w)) lib.set(e.w, {l, e}); }));

const ids = [], lvN = {}, tagN = {};
let orphan = 0;
D.forEach(d => {
  ["id", "n", "en", "lv", "tags", "q", "zh", "brief", "ask", "pro", "con", "useful", "words"].forEach(k => {
    if(!d[k]) fail("題目「" + (d.n || d.id) + "」缺欄位 " + k);
  });
  if(ids.indexOf(d.id) >= 0) fail("id 重複: " + d.id);
  ids.push(d.id);
  if(!/^(A2|B1|B2|C1)$/.test(d.lv || "")) fail(d.n + " 的分級怪異: " + d.lv);
  else lvN[d.lv] = (lvN[d.lv] || 0) + 1;
  (d.tags || []).forEach(t => tagN[t] = (tagN[t] || 0) + 1);

  /* 題目本身要是問句 —— 這一頁的重點就是那一句話 */
  if(!/\?$/.test(d.q || "")) fail(d.n + " 的題目不是問句: " + d.q);
  if(!/[一-鿿]/.test(d.zh || "")) fail(d.n + " 的題目中譯沒有中文");

  const pairs = [["brief", 3], ["ask", 5], ["pro", 3], ["con", 3], ["useful", 4], ["words", 6]];
  pairs.forEach(([k, n]) => {
    if((d[k] || []).length !== n) fail(d.n + " 的 " + k + " 不是 " + n + " 筆（" + (d[k] || []).length + "）");
  });
  ["brief", "ask", "pro", "con"].forEach(k => (d[k] || []).forEach(x => {
    if(!x.en || !x.zh) fail(d.n + " 的 " + k + " 有缺英文或中譯");
    if(!/[一-鿿]/.test(x.zh || "")) fail(d.n + " 的 " + k + " 有中譯沒有中文");
  }));
  /* 引導問題要真的是問題，不然使用者不知道要回答什麼 */
  (d.ask || []).forEach(x => {
    if(!/\?/.test(x.en || "")) fail(d.n + " 的引導問題不是問句: " + x.en);
  });
  /* 句型卡要有「什麼時候用」的說明，只給句子等於沒給 */
  (d.useful || []).forEach(x => {
    if(!x.en || !x.zh || !x.note) fail(d.n + " 的句型卡欄位不全");
    if(!/[一-鿿]/.test(x.note || "")) fail(d.n + " 的句型說明沒有中文");
  });
  /* 正反不能講一樣的話 */
  const pro = (d.pro || []).map(x => x.en), con = (d.con || []).map(x => x.en);
  pro.forEach(x => { if(con.indexOf(x) >= 0) fail(d.n + " 的正反論點重複: " + x); });
  if(new Set(pro.concat(con)).size !== pro.length + con.length)
    fail(d.n + " 的論點有重複");

  /* 字彙查得到單字庫才排得進複習 */
  const seen = new Set();
  (d.words || []).forEach(x => {
    if(!x.w || !x.zh) fail(d.n + " 的字彙缺 w / zh");
    if(seen.has(x.w)) fail(d.n + " 的字彙重複: " + x.w);
    seen.add(x.w);
    if(!/^[a-z][a-z-]{2,19}$/.test(x.w || "")) fail(d.n + " 的字彙字形怪異: " + x.w);
    if(!lib.has(x.w)) orphan++;
  });
});
const totalWords = D.reduce((n, d) => n + d.words.length, 0);
console.log("分級:", JSON.stringify(lvN));
console.log("主題:", Object.entries(tagN).sort((a, b) => b[1] - a[1]).map(([t, n]) => t + n).join(" "));
console.log("字彙查得到單字庫:", totalWords - orphan, "/", totalWords);
if(orphan > totalWords * 0.15)
  fail("有 " + orphan + " 個字彙不在單字庫裡（超過 15%），那些字排不進複習");

/* 主題要分得開，不然篩選鈕沒有意義 */
if(Object.keys(tagN).length < 6) fail("主題只有 " + Object.keys(tagN).length + " 種，太集中");

/* ── 模組與建置的接點 ───────────────────────────────────── */
const js = fs.readFileSync(path.join(HERE, "lab-discuss.js"), "utf8");
[["列表", "VIEWS.discuss ="], ["單題", "function openDiscuss("],
 ["五分鐘計時", "function startDTimer("], ["換頁停計時", "function(view){ stopDTimer();"],
 ["字彙查表", "function dLookup("], ["跨級別的盒子", "const dKey ="],
 ["migrate15", "function migrate15("]].forEach(([n, k]) => {
  if(js.indexOf(k) < 0) fail("lab-discuss.js 少了「" + n + "」");
});
const sp = fs.readFileSync(path.join(HERE, "splice.py"), "utf8");
[["資料注入", 'jsconst("DISCUSS"'], ["兩個資料檔", "discuss-life.json"],
 ["導覽列", 'navbtn 不檢查'.slice(0, 0) || '("discuss", "討論題目"'],
 ["migrate15", "migrate15();"]].forEach(([n, k]) => {
  if(sp.indexOf(k) < 0) fail("splice.py 少了「" + n + "」");
});
const bs = fs.readFileSync(path.join(HERE, "build-site.py"), "utf8");
if(bs.indexOf('"discuss"') < 0) fail("build-site.py 沒有加討論題目那一頁");

const out = path.join(ROOT, "english-lab.html");
if(fs.existsSync(out)){
  const html = fs.readFileSync(out, "utf8");
  ["const DISCUSS = ", "VIEWS.discuss =", "migrate15();", D[0].q].forEach(k => {
    if(html.indexOf(k) < 0) fail("english-lab.html 裡找不到 " + k.slice(0, 30) + "（重跑 splice.py）");
  });
} else {
  console.log("（還沒建置 english-lab.html，跳過產出檔檢查）");
}

console.log(bad ? "\n" + bad + " 個問題" : "\n全部通過");
process.exit(bad ? 1 : 0);

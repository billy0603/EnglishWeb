/* v16 / v17 自我檢查
     v16 職業別與台灣主題單字包（手寫，不走自動選字）
     v17 開口練習（瀏覽器內建語音辨識）

   v17 最重要的一條是**不支援的瀏覽器不能壞**：Firefox 與 Safari 沒有
   SpeechRecognition，那時這一關不該出現在遊戲清單上，也不該在對話頁
   多一顆點不動的按鈕。這件事只能靠靜態檢查「有沒有把整段包在 if 裡」。 */
const fs = require("fs");
const path = require("path");
const HERE = __dirname;
const ROOT = path.join(HERE, "..", "..");

let bad = 0;
const fail = m => { console.log("  ✗ " + m); bad++; };
const j = f => JSON.parse(fs.readFileSync(path.join(HERE, f), "utf8"));

/* ══ v16：手寫的職業別與台灣包 ═════════════════════════ */
const JOBS = j("wordpacks-jobs.json");
const TW = j("wordpacks-taiwan.json");
const HAND = JOBS.concat(TW);
console.log("手寫包:", JOBS.length, "個職業別 ＋", TW.length, "個台灣主題 =",
            HAND.length, "包 ·", HAND.reduce((n, p) => n + p.words.length, 0), "字");
if(JOBS.length < 8) fail("職業別的包不足 8（" + JOBS.length + "）");
if(TW.length < 2) fail("台灣主題的包不足 2（" + TW.length + "）");

const ids = [];
HAND.forEach(p => {
  ["id", "n", "en", "lv", "tags", "d", "words"].forEach(k => {
    if(!p[k]) fail("包「" + (p.n || p.id) + "」缺欄位 " + k);
  });
  if(ids.indexOf(p.id) >= 0) fail("包 id 重複: " + p.id);
  ids.push(p.id);
  if(p.words.length < 12) fail(p.n + " 只有 " + p.words.length + " 個字");
  const gloss = new Set();
  p.words.forEach(w => {
    /* 手寫包的價值就在於每個字都有音標、例句與用法提醒 —— 少一項就沒意義 */
    ["w", "ipa", "pos", "zh", "en", "ez", "note"].forEach(k => {
      if(!w[k]) fail(p.n + " 的「" + (w.w || "?") + "」缺 " + k);
    });
    if(gloss.has(w.zh)) fail(p.n + " 裡有兩個字的中譯都是「" + w.zh + "」");
    gloss.add(w.zh);
    ["zh", "ez", "note"].forEach(k => {
      if(w[k] && !/[一-鿿]/.test(w[k])) fail(p.n + " 的「" + w.w + "」的 " + k + " 沒有中文");
    });
    if(w.ipa && !/^\/.*\/$/.test(w.ipa)) fail(p.n + " 的「" + w.w + "」音標沒有用斜線包起來");
    /* 例句要真的用到這個字（片語比對第一個字，允許連字號與變化形） */
    const head = String(w.w).toLowerCase().split(/[\s-]/)[0].replace(/[^a-z]/g, "");
    if(head.length >= 3){
      const stem = head.length > 5 ? head.slice(0, head.length - 2) : head;
      if(String(w.en).toLowerCase().indexOf(stem) < 0)
        fail(p.n + " 的例句沒有用到「" + w.w + "」: " + w.en);
    }
  });
});

/* 和自動產生的包不能撞 id */
const AUTO = j("wordpacks-more.json").concat(j("wordpacks.json"));
AUTO.forEach(p => { if(ids.indexOf(p.id) >= 0) fail("和既有的包撞 id: " + p.id); });

/* ══ v17：開口練習 ═════════════════════════════════════ */
const sp = fs.readFileSync(path.join(HERE, "lab-speak.js"), "utf8");
[["能力偵測", "const SPEAKOK ="], ["辨識封裝", "function spListen("],
 ["關鍵詞抽取", "const spKeys ="], ["遊戲本體", "function playSpeak("],
 ["migrate17", "function migrate17("]].forEach(([n, k]) => {
  if(sp.indexOf(k) < 0) fail("lab-speak.js 少了「" + n + "」");
});
/* 不支援的瀏覽器：這一關不能出現在遊戲清單，對話頁也不能多按鈕 */
if(sp.indexOf("if(SPEAKOK){\n  GAMES.push(") < 0)
  fail("GAMES.push 沒有包在 if(SPEAKOK) 裡，Firefox 會看到點不動的關卡");
if(sp.indexOf("if(SPEAKOK && typeof openDialogue === \"function\")") < 0)
  fail("對話頁的開口鈕沒有同時檢查 SPEAKOK 與 openDialogue");
/* 收音必須由使用者觸發，不能自動開始 */
if(/rec\.start\(\)/.test(sp) && sp.indexOf("go.onclick") < 0)
  fail("找不到「按鈕才開始收音」的進入點");
if(sp.indexOf("continuous = false") < 0)
  fail("沒有把 continuous 設成 false，麥克風會一直開著");
/* 隱私必須寫在畫面上，不能只寫在註解裡 */
if(sp.indexOf("送到 Google 的伺服器") < 0)
  fail("畫面上沒有告知辨識會把音訊送到第三方");
/* 評分不能用逐字相等 */
if(sp.indexOf("SPSTOP") < 0) fail("沒有忽略功能詞的清單，評分會過於嚴苛");

const sy = fs.readFileSync(path.join(HERE, "splice.py"), "utf8");
[["讀檔", "lab-speak.js"], ["樣式", "lab-speak.css"], ["migrate17", "migrate17();"],
 ["職業別包", "wordpacks-jobs.json"], ["台灣包", "wordpacks-taiwan.json"]].forEach(([n, k]) => {
  if(sy.indexOf(k) < 0) fail("splice.py 少了「" + n + "」");
});

const out = path.join(ROOT, "english-lab.html");
if(fs.existsSync(out)){
  const html = fs.readFileSync(out, "utf8");
  ["function playSpeak(", "migrate17();", "GAMEFN.speak", JOBS[0].n, TW[0].n].forEach(k => {
    if(html.indexOf(k) < 0) fail("english-lab.html 裡找不到 " + k + "（重跑 splice.py）");
  });
} else {
  console.log("（還沒建置 english-lab.html，跳過產出檔檢查）");
}

console.log(bad ? "\n" + bad + " 個問題" : "\n全部通過");
process.exit(bad ? 1 : 0);

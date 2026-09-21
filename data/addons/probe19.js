/* v19 隨身進度檔 自我檢查

   這個模組的正確性幾乎全在「跨環境的可行性」上，而那些事實是實測出來的，
   不是猜的（見 lab-portable.js 檔頭）。所以這裡守的就是那幾條實測結論
   不要在後續改動中被弄掉：

     - file:// 的單檔版 fetch 不到旁邊的檔案，只有 <script src> 載得到
       → 這個檔裡不准出現 fetch
     - file:// 上 indexedDB.open() 不回應，所以一定要有逾時
     - 相對路徑要同時涵蓋單檔版（進度/）與多頁版（../進度/）
     - 合併要沿用 v4 的取大規則（冪等），不然「每次開機都讀」會爆掉
     - 隨身檔是 .js，內容要能被 <script> 載入後由 uParseAll 收下

   讀的是 addons 與建置產物。 */
const fs = require("fs");
const path = require("path");
const HERE = __dirname;
const ROOT = path.join(HERE, "..", "..");

let bad = 0;
const fail = m => { console.log("  ✗ " + m); bad++; };
const ok = m => console.log("  ok   " + m);

const pg = fs.readFileSync(path.join(HERE, "lab-portable.js"), "utf8");
/* 檔頭的說明裡就寫著「fetch 會被擋」，所以要檢查程式碼本身，
   得先把註解拿掉，不然會被自己的說明文字騙到。 */
const code = pg.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

/* ── 接點都在 ───────────────────────────────────────────── */
[["開機讀入", "async function pgBootRead("], ["套用", "function pgAdopt("],
 ["寫回", "async function pgWrite("], ["綁資料夾", "async function pgBind("],
 ["還原把手", "async function pgRestore("], ["候選路徑", "function pgPaths("],
 ["注入 script", "function pgLoadScript("], ["隨身檔內容", "function pgPayload("],
 ["自動寫回", "function pgTouch("], ["migrate19", "function migrate19("]
].forEach(([n, k]) => { if(pg.indexOf(k) < 0) fail("lab-portable.js 少了「" + n + "」"); });

/* ── file:// 的兩條硬限制 ────────────────────────────────── */
if(code.indexOf("fetch(") >= 0)
  fail("lab-portable.js 裡有 fetch —— file:// 的單檔版抓不到旁邊的檔案，只能用 <script src>");
else ok("沒有用 fetch（file:// 上會被擋）");

if(code.indexOf("indexedDB.open") < 0) fail("找不到 indexedDB.open");
if(!/PGIDBMS[\s\S]{0,400}setTimeout\([\s\S]{0,120}IndexedDB/.test(pg))
  fail("indexedDB.open 沒有逾時 —— file:// 上它不回應，promise 會永遠掛著");
else ok("IndexedDB 有逾時（file:// 上開不起來）");

/* ── 相對路徑要涵蓋兩種產出 ──────────────────────────────── */
const paths = new Function(
  pg.slice(pg.indexOf("const PGFILE"), pg.indexOf("const PGVAR"))
  + pg.slice(pg.indexOf('const PGDIR'), pg.indexOf("const PGIDB"))
  + pg.slice(pg.indexOf("function pgPaths("), pg.indexOf("function pgLoadScript("))
  + "; return pgPaths;")();
let pathBad = 0;
for(const [href, want] of [["/F:/English/english-lab.html", "%E9%80%B2%E5%BA%A6/english-lab-progress.js"],
                           ["/F:/English/site/progress.html", "../%E9%80%B2%E5%BA%A6/english-lab-progress.js"]]){
  global.location = {pathname: href};
  const got = paths();
  if(got[0] !== want){ pathBad = 1; fail("路徑：" + href + " 的第一個候選是 " + got[0] + "，應該是 " + want); }
  if(got.length < 3){ pathBad = 1; fail("路徑：候選少於三個（單檔版、多頁版、同層各一）"); }
}
if(!pathBad) ok("相對路徑：單檔版與多頁版各自先試對的那一個");

/* ── 合併要沿用 v4 的取大規則 ───────────────────────────── */
if(pg.indexOf("bkMerge") < 0) fail("沒有用 bkMerge —— 自動讀入必須是冪等的取大合併");
if(pg.indexOf("uRunAll") < 0 || pg.indexOf("uPlanAll") < 0)
  fail("沒有走 v18 的 uPlanAll / uRunAll，多使用者的檔會套錯人");
/* 單人檔帶名字時不能直接倒進「目前這個人」 */
if(pg.indexOf("const named =") < 0)
  fail("單人檔沒有照名字歸戶：billy 的進度會被默默倒進目前這個人");
else ok("單人檔照名字歸戶，不會倒錯人");

/* ── 隨身檔的格式 ───────────────────────────────────────── */
if(!/window\." \+ PGVAR \+ " = /.test(pg))
  fail("隨身檔沒有寫成 window.ENGLAB_PROGRESS 的賦值，<script> 載進來也拿不到");
if(pg.indexOf('kind:"users"') < 0)
  fail("隨身檔不是「全部使用者」那一包 —— 換電腦的重點是整包搬走");
else ok("隨身檔帶全部使用者");
if(!/PGFILE\s*=\s*"english-lab-progress\.js"/.test(pg))
  fail("隨身檔的檔名不固定，開機就找不到它");

/* 清除進度之後會被補回來，這件事一定要寫在畫面上 */
if(pg.indexOf("開機自動讀入") < 0 || pg.indexOf("又會被補回來") < 0)
  fail("沒有把「清除進度後又會被補回來」這個代價寫在進度頁上");
else ok("代價（清除後會被補回來）與關掉的方法都寫在畫面上");

/* ── splice 接線 ────────────────────────────────────────── */
const sp = fs.readFileSync(path.join(HERE, "splice.py"), "utf8");
if(sp.indexOf("lab-portable.js") < 0) fail("splice.py 沒有載入 lab-portable.js");
if(sp.indexOf("migrate19();") < 0) fail("splice.py 沒有呼叫 migrate19()");
/* lab-portable 用得到 lab-users 的 const（uParseAll 等），順序反了會踩 TDZ */
if(sp.indexOf("+ portable") < 0 || sp.indexOf("+ users") < 0
   || sp.indexOf("+ users") > sp.indexOf("+ portable"))
  fail("splice.py 裡 lab-portable 必須排在 lab-users 後面（會用到它的 const）");
else ok("splice.py：portable 排在 users 後面");

/* ── 產出檔裡也要真的有 ─────────────────────────────────── */
for(const f of ["english-lab.html", path.join("site", "assets", "app.js")]){
  const p = path.join(ROOT, f);
  if(!fs.existsSync(p)){ console.log("（還沒建置 " + f + "，跳過）"); continue; }
  const html = fs.readFileSync(p, "utf8");
  ["function pgAdopt(", "migrate19();", "ENGLAB_PROGRESS"].forEach(k => {
    if(html.indexOf(k) < 0) fail(f + " 裡找不到 " + k + "（重跑 splice.py / build-site.py）");
  });
}
if(!bad) ok("產出檔都接上了");

console.log(bad ? "\n" + bad + " 個問題" : "\n全部通過");
process.exit(bad ? 1 : 0);

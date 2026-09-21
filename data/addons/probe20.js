/* v20 單字卡鍵盤操作 自我檢查

   這個模組只有一個賣點：**鍵盤和滑鼠是同一條路**。所以這裡守的就是
   那句話不要在後續改動中變成兩句：

     - 每一個鍵按下去，做的事是去 click 畫面上那顆鈕，不是自己改 S
     - 卡片上的鈕（上一個 / 下一個 / 隨機 / 標記熟記）加發音，都有鍵
     - 畫面上那行提示列的鍵，和真的接起來的鍵一致（說的和做的一樣）
     - 新加的字母鍵不能和基底的 A–D（選擇題）、1–4（遊戲清單）撞
     - 焦點在輸入框裡時，這些鍵一律讓路 —— 否則搜尋框打不出空白
     - 監聽一定要掛在捕獲階段，不然攔不到基底那個 document 的處理

   後面幾條是拿真的程式跑出來的：把 lab-keys.js 餵給一個假的 document，
   再按幾個鍵看它去點了誰。 */
const fs = require("fs");
const path = require("path");
const HERE = __dirname;
const ROOT = path.join(HERE, "..", "..");

let bad = 0;
const fail = m => { console.log("  ✗ " + m); bad++; };
const ok = m => console.log("  ok   " + m);

const kb = fs.readFileSync(path.join(HERE, "lab-keys.js"), "utf8");
/* 檔頭的說明裡就寫著 S.known、TTS.say 這些字，所以要檢查程式碼本身，
   得先把註解拿掉，不然會被自己的說明文字騙到。 */
const code = kb.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

/* ── 接點都在 ───────────────────────────────────────────── */
console.log("\n[1] 接點");
[["判斷在不在打字", "function kbdTyping("], ["卡片在不在", "const kbdOn ="],
 ["按鈕", "function kbdHit("], ["發音", "function kbdSay("],
 ["提示行", "function kbdHintHTML("], ["收合提示", "function kbdToggleHint("],
 ["接到單字頁", "function kbdDeck("], ["初始值", "function migrate20("]
].forEach(([n, k]) => { if(kb.indexOf(k) < 0) fail("lab-keys.js 少了「" + n + "」"); });
if(!bad) ok("八個接點都在");

/* ── 鍵盤走的是畫面上的鈕，不是另一條路 ──────────────────── */
console.log("\n[2] 同一條路");
/* 自己改進度就表示有第二套流程：XP、只看未熟記時的重畫都會對不起來 */
[["S.known", "熟記"], ["S.cardIndex", "目前是第幾張"], ["TTS.say(", "發音"]].forEach(([k, n]) => {
  if(code.indexOf(k) >= 0)
    fail("lab-keys.js 自己動了「" + n + "」（" + k + "）—— 鍵盤該去按畫面上那顆鈕，不是另寫一份");
});
if(!/\.click\(\)/.test(code)) fail("找不到 .click() —— 鍵盤沒有去按鈕，那就是第二套流程");
else ok("每個鍵都是去按畫面上那顆鈕");

/* ── 說的和做的一樣 ─────────────────────────────────────── */
console.log("\n[3] 提示行與實際接的鍵一致");
const wired = new Set((code.match(/case "([A-Z])":/g) || []).map(m => m.slice(6, 7)));
["S", "E", "R", "K"].forEach(k => { if(!wired.has(k)) fail("沒有接 " + k + " 鍵"); });
const hintBlock = kb.slice(kb.indexOf("const KBDHINT"), kb.indexOf("function kbdHintHTML"));
const listed = new Set((hintBlock.match(/\["([A-Z])",/g) || []).map(m => m.slice(2, 3)));
wired.forEach(k => { if(!listed.has(k)) fail(k + " 鍵接了但提示行沒寫，使用者不會知道"); });
listed.forEach(k => { if(!wired.has(k)) fail("提示行寫了 " + k + " 鍵，但沒有接"); });
/* 基底就有的那兩個也要寫進去，不然提示行只講一半 */
["← →", "space"].forEach(k => {
  if(hintBlock.indexOf('["' + k + '"') < 0) fail("提示行少了基底本來就有的「" + k + "」");
});
if(!bad) ok("提示行列的鍵 = 真的接起來的鍵（含基底的 ← → 與空白）");

/* ── 不能和基底的全域鍵撞 ───────────────────────────────── */
console.log("\n[4] 不撞鍵");
wired.forEach(k => {
  if("ABCD".includes(k)) fail(k + " 鍵撞到基底的選擇題作答（A–D）");
  if("1234".includes(k)) fail(k + " 鍵撞到基底的遊戲清單（1–4）");
});
if(!bad) ok("沒有撞到 A–D 與 1–4");

/* ── 捕獲階段 ───────────────────────────────────────────── */
console.log("\n[5] 攔得到基底的處理");
if(!/document\.addEventListener\("keydown"[\s\S]*?\}, true\);/.test(kb))
  fail("keydown 不是掛在捕獲階段（少了 true）—— 攔不住基底那個處理，搜尋框照樣打不出空白");
else ok("掛在捕獲階段");

/* ══ 真的按幾個鍵看看 ═════════════════════════════════════ */
console.log("\n[6] 按下去會發生什麼");
function boot(opts){
  opts = opts || {};
  const log = [];
  const btn = id => ({id, disabled:false, click(){ log.push(id); }, classList:{add(){}}, dataset:{}});
  const say = tag => ({click(){ log.push(tag); }});
  const faces = {
    faceFront: {querySelectorAll: () => [say("說:字"), say("說:字慢")]},
    faceBack:  {querySelectorAll: () => opts.noEx ? [] : [say("說:例句"), say("說:例句慢")]},
  };
  const ID = id => {
    if(id === "ulock") return opts.lock ? {} : null;
    if(id === "flip" || id === "nextW") return opts.nocard ? null : btn(id);
    if(faces[id]) return faces[id];
    return btn(id);
  };
  const harness = `
    let H = null, CAP = null;
    const VIEWS = {vocab: () => {}};
    const document = {addEventListener: (t, f, c) => { if(t === "keydown"){ H = f; CAP = c; } },
                      getElementById: ID};
    const S = {}, TTS = {ok:true};
    const toasts = [];
    function save(){}
    function toast(m){ toasts.push(m); }
    ${kb}
    return {H, CAP, S, toasts, kbdHintHTML};`;
  const env = new Function("ID", harness)(ID);
  env.log = log;
  env.press = (key, more) => {
    const e = Object.assign({key, shiftKey:false, target:{tagName:"BODY"},
                             preventDefault(){ log.push("preventDefault"); },
                             stopPropagation(){ log.push("stopPropagation"); }}, more || {});
    env.H(e);
    return log;
  };
  return env;
}

function press(key, more, opts){
  const env = boot(opts);
  env.press(key, more);
  return {hit: env.log.filter(x => !/^(preventDefault|stopPropagation)$/.test(x)),
          stopped: env.log.includes("stopPropagation"), toasts: env.toasts};
}
if(boot().CAP !== true) fail("監聽沒有掛在捕獲階段");
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
function want(label, got, expect){
  if(same(got, expect)) ok(label + " → " + (expect.join(" ") || "（不動）"));
  else fail(label + " → " + got.join(" ") + "，應該是 " + (expect.join(" ") || "（不動）"));
}
want("按 R", press("R").hit, ["randW"]);
want("按 k（小寫也算）", press("k").hit, ["knowW"]);
want("按 S", press("S").hit, ["說:字"]);
want("Shift+S", press("S", {shiftKey:true}).hit, ["說:字慢"]);
want("按 E", press("E").hit, ["說:例句"]);
want("Shift+E", press("E", {shiftKey:true}).hit, ["說:例句慢"]);
want("按 A（留給選擇題）", press("A").hit, []);
want("按 3（留給遊戲清單）", press("3").hit, []);
want("按 ←（交給基底換卡）", press("ArrowLeft").hit, []);
want("Ctrl+R（留給瀏覽器重新整理）", press("R", {ctrlKey:true}).hit, []);

const noEx = press("E", null, {noEx:true});
if(noEx.hit.length || !noEx.toasts.length) fail("沒有例句時按 E 應該只出一行提示");
else ok("沒有例句時按 E 只出提示，不會靜悄悄沒反應");

/* ── 在輸入框裡打字時一律讓路 ───────────────────────────── */
console.log("\n[7] 在搜尋框裡打字");
let typingBad = 0;
["INPUT", "TEXTAREA", "SELECT"].forEach(tag => {
  [" ", "s", "ArrowLeft", "3"].forEach(k => {
    const r = press(k, {target:{tagName:tag}});
    if(r.hit.length){ typingBad = 1; fail(tag + " 裡按「" + k + "」竟然動到了卡片：" + r.hit.join(" ")); }
    if(!r.stopped){ typingBad = 1; fail(tag + " 裡按「" + k + "」沒有攔下來，基底會把它搶走"); }
  });
});
["Enter", "Escape", "Tab"].forEach(k => {
  if(press(k, {target:{tagName:"INPUT"}}).stopped){
    typingBad = 1; fail("輸入框裡的 " + k + " 被攔掉了 —— 好幾個輸入框自己接這個鍵");
  }
});
if(!press("s", {target:{tagName:"DIV", isContentEditable:true}}).stopped){
  typingBad = 1; fail("contenteditable 裡打字沒有讓路");
}
if(!typingBad) ok("輸入框（含 contenteditable）裡打字時快捷鍵全部讓路，Enter 照樣送得出去");

/* ── 選人畫面蓋著時不該有鍵在動卡片 ─────────────────────── */
console.log("\n[8] 選人畫面蓋著的時候");
let lockBad = 0;
["R", "K", "S", " ", "ArrowLeft"].forEach(k => {
  const r = press(k, null, {lock:true});
  if(r.hit.length){ lockBad = 1; fail("選人畫面蓋著時按「" + k + "」還是動到了後面的卡片"); }
  if(!r.stopped){ lockBad = 1; fail("選人畫面蓋著時按「" + k + "」沒有攔下來"); }
});
/* 不在單字頁（多頁版換頁之後）就完全不插手 */
["R", "K", "S"].forEach(k => {
  const r = press(k, null, {nocard:true});
  if(r.hit.length || r.stopped){ lockBad = 1; fail("不在單字卡上按「" + k + "」不該有任何動作"); }
});
if(!lockBad) ok("選人畫面蓋著時全擋；不在單字卡上時完全不插手");

/* ── 提示行可以收起來，而且收起來也還叫得回來 ───────────── */
console.log("\n[9] 提示行");
const env = boot();
env.S.kbdHint = 1;
const open = env.kbdHintHTML();
env.S.kbdHint = 0;
const shut = env.kbdHintHTML();
if(open.indexOf("<kbd>") < 0 || shut.indexOf("<kbd>?</kbd>") < 0)
  fail("提示行收起來之後看不到「按 ? 展開」，就再也叫不回來了");
else ok("提示行收得起來，收起來還留著 ? 叫得回來");
if(kb.indexOf("p.onclick = kbdToggleHint") < 0)
  fail("提示行不能用點的收起來 —— 這個模組講的就是鍵盤滑鼠二選一");

/* ── 接線 ───────────────────────────────────────────────── */
console.log("\n[10] 接線");
const sp = fs.readFileSync(path.join(HERE, "splice.py"), "utf8");
[["lab-keys.js", "沒有載入 lab-keys.js"], ["lab-keys.css", "沒有載入 lab-keys.css"],
 ["migrate20();", "沒有呼叫 migrate20()"], ["+ keys", "沒有把 lab-keys.js 併進去"],
 ["+ css20", "沒有把 lab-keys.css 併進去"]
].forEach(([k, m]) => { if(sp.indexOf(k) < 0) fail("splice.py " + m); });
/* 包住 VIEWS.vocab 的要排在所有改單字頁的模組後面，提示行才會在最下面 */
if(sp.indexOf("+ keys") < sp.indexOf("+ portable")) fail("splice.py 裡 lab-keys 必須排在最後");
const us = fs.readFileSync(path.join(HERE, "lab-users.js"), "utf8");
if(us.indexOf("migrate20()") < 0) fail("lab-users.js 的 uMigrateAll 少了 migrate20（換人之後提示行會不見）");

/* ── 產出檔裡也要真的有 ─────────────────────────────────── */
console.log("\n[11] 產出檔");
for(const f of ["english-lab.html", path.join("site", "assets", "app.js")]){
  const p = path.join(ROOT, f);
  if(!fs.existsSync(p)){ console.log("（還沒建置 " + f + "，跳過）"); continue; }
  const html = fs.readFileSync(p, "utf8");
  ["function kbdDeck(", "migrate20();", 'case "R":'].forEach(k => {
    if(html.indexOf(k) < 0) fail(f + " 裡找不到 " + k + "（重跑 splice.py / build-site.py）");
  });
}
for(const f of ["english-lab.html", path.join("site", "assets", "app.css")]){
  const p = path.join(ROOT, f);
  if(!fs.existsSync(p)) continue;
  if(fs.readFileSync(p, "utf8").indexOf(".kbdhint") < 0) fail(f + " 裡找不到 .kbdhint 的樣式");
}
if(!bad) ok("接線與產出檔都對得上");

console.log(bad ? "\n" + bad + " 個問題" : "\n全部通過");
process.exit(bad ? 1 : 0);

/* ══════════════════════════════════════════════════════════
   附加模組 v18：本機多使用者（一人一份學習紀錄）

   為什麼需要這個：進度原本全部存在一個 localStorage 鍵（eng-lab-v1），
   所以一台電腦上兩個人輪流練，練的是同一份紀錄 —— 熟記、複習盒子、
   連續天數、錯題本、遊戲成績全部混在一起，兩個人的進度都看不準。

   這一版把那一個鍵拆成一人一個：

     eng-lab-users-v1   名冊：誰、PIN 雜湊、上次是誰、要不要每次先問
     eng-lab-v1:<id>    那個人的整包進度（結構和原本的一模一樣）
     eng-lab-v1         舊的單人進度。第一次開啟時「複製」成第一個使用者，
                        原鍵留著不動，等於一份不會再被寫到的備份

   關鍵是不去動既有的模組：基底檔的 KEY 由 splice.py 從 const 改成 let，
   切換使用者就是「換 KEY 再 load() 一次」。讀寫進度的程式一行都不必改，
   所以複習、多益、單字包、新聞、討論這些模組自動就跟著分開了。

   PIN 是四位數，作用是「別按到別人的」，不是資料保護 ——
   進度就明擺在同一台電腦的 localStorage 裡，會開 devtools 的人一定看得到，
   四位數也只有一萬種。存雜湊只是不讓它一眼被看見。所以使用者頁上的
   「匯出」不要 PIN：PIN 擋的是誤按，不是人。這件事畫面上要寫清楚，
   不能讓人以為它是密碼。

   不分開的東西：新聞快取、翻譯快取、線上圖片快取。
   那是內容快取不是學習紀錄，分開只會讓每個人各抓一次。
   ══════════════════════════════════════════════════════════ */

const UKEY  = "eng-lab-users-v1";      /* 名冊 */
const ULEG  = "eng-lab-v1";            /* 舊的單人鍵，同時是每個人的鍵前綴 */
const USES  = "eng-lab-user-v1";       /* sessionStorage：這個分頁已經解鎖的人 */
const UMAX  = 12;                      /* 再多就不是「一家人共用一台」了 */
const UNAMEMAX = 12;

let U = null;                          /* 名冊 */
let ULOCKED = false;                   /* 鎖住時不讀也不寫進度，畫面後面是空的 */

const uStateKey = id => ULEG + ":" + id;
const uFind = id => (U.users.find(u => u.id === id) || null);
const uCur  = () => uFind(U.cur) || U.users[0];
const uCurName = () => { try{ return uCur().name; }catch(e){ return ""; } };
const uAvatar = u => (Array.from(String((u && u.name) || "?"))[0] || "?");

/* 名字決定色相，換一個人整塊顏色就不一樣，切錯人比較容易發現 */
function uHue(u){
  const s = String((u && u.id) || "") + String((u && u.name) || "");
  let h = 0;
  for(let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h % 360;
}

/* ── 名冊的讀寫 ─────────────────────────────────────────── */
function uRead(){
  let o = null;
  try{ o = JSON.parse(localStorage.getItem(UKEY) || "null"); }catch(e){}
  if(!o || typeof o !== "object" || !Array.isArray(o.users))
    o = {v:1, cur:"", ask:false, users:[]};
  o.users = o.users.filter(u => u && typeof u.id === "string" && typeof u.name === "string");
  if(typeof o.cur !== "string") o.cur = "";
  o.ask = !!o.ask;
  return o;
}
function uWrite(){
  try{ localStorage.setItem(UKEY, JSON.stringify(U)); }catch(e){}
}
function uNewId(){
  return "u" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

/* ── PIN ────────────────────────────────────────────────── */
/* 存雜湊而不是明碼，但這只是「不讓它一眼被看見」。四位數共一萬種，
   而且資料就在本機，任何肯花五分鐘的人都繞得過去。畫面上照實寫。 */
function uHash(pin, salt){
  const s = String(salt) + "·" + String(pin) + "·eng-lab";
  let h = 0x811c9dc5;
  for(let i = 0; i < s.length; i++){
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return "h1:" + h.toString(16).padStart(8, "0");
}
const uPinOk = (u, pin) => !u.pin || u.pin === uHash(pin, u.id);
const uPinValid = pin => /^\d{4}$/.test(String(pin || ""));

/* ── sessionStorage：同一個分頁不要一直問 ───────────────── */
/* 多頁版換頁等於重開一次程式，每換一頁問一次 PIN 沒有人受得了。
   sessionStorage 綁在分頁上，關掉分頁就沒了，剛好是「這一趟」的範圍。 */
function uSessionUser(){ try{ return sessionStorage.getItem(USES) || ""; }catch(e){ return ""; } }
function uMarkSession(id){ try{ sessionStorage.setItem(USES, id); }catch(e){} }
function uClearSession(){ try{ sessionStorage.removeItem(USES); }catch(e){} }

/* ── 某個人的整包進度（不必切過去也讀得到，比較表要用）──── */
function uRaw(id){
  try{
    const raw = localStorage.getItem(uStateKey(id));
    if(!raw) return null;
    const o = JSON.parse(raw);
    return (o && typeof o === "object") ? o : null;
  }catch(e){ return null; }
}
function uRawSize(id){
  try{ return (localStorage.getItem(uStateKey(id)) || "").length; }catch(e){ return 0; }
}
function uPutRaw(id, state){
  try{ localStorage.setItem(uStateKey(id), JSON.stringify(state)); return true; }
  catch(e){ return false; }
}
/* 目前這個人要讀記憶體裡的 S，不能讀 localStorage —— 剛答完還沒 save 的
   那幾題會少掉，比較表就會和進度頁對不起來。 */
const uStateOf = id => ((id === U.cur && !ULOCKED) ? S : (uRaw(id) || {}));

/* 比較表的一列。bkStat 來自 v4，多補一個正確率與資料大小 */
function uStat(id){
  const st = uStateOf(id);
  const b = bkStat(st);
  const sk = st.skill || {};
  const c = SKILLKEYS.reduce((n, k) => n + (((sk[k] || {}).c) | 0), 0);
  b.acc  = b.ans ? Math.round(c / b.ans * 100) : 0;
  b.size = Math.round(uRawSize(id) / 1024);
  return b;
}

/* ── 第一次開啟：把舊的單人進度收成第一個使用者 ─────────── */
/* 用複製的，不是搬的：舊鍵留著不刪，萬一這一版有什麼沒想到的，
   舊進度還原封不動在 eng-lab-v1 裡。代價只是多佔一份空間。 */
function uAdopt(){
  let raw = null;
  try{ raw = localStorage.getItem(ULEG); }catch(e){}
  const u = {id:uNewId(), name:"我", pin:"", made:today(), seen:today()};
  U.users.push(u);
  U.cur = u.id;
  if(raw) try{ localStorage.setItem(uStateKey(u.id), raw); }catch(e){}
  uWrite();
  return u;
}

/* ── 開機：在 load() 之前決定 KEY 指到誰 ────────────────── */
function uBoot(){
  U = uRead();
  if(!U.users.length) uAdopt();
  if(!uFind(U.cur)) U.cur = U.users[0].id;
  uWrite();
  KEY = uStateKey(U.cur);

  const cur = uCur();
  const unlocked = uSessionUser() === U.cur;
  /* 要先問人的兩種情況：這個人設了 PIN，或使用者不只一個而且開了「每次先問」 */
  ULOCKED = !unlocked && !!(cur.pin || (U.ask && U.users.length > 1));
  if(!ULOCKED) uMarkSession(U.cur);
}

/* 換人之前一定要先把 S 清乾淨。基底的 load() 是「讀得到才蓋上去」——
   對原本的單人版是對的（開機時 S 本來就是空的），但切到一個還沒練過的人
   就會讀不到東西、S 原封不動，那個人一進去就看到上一個人的 XP 與熟記，
   而且下一次 save() 會把別人的紀錄寫進他的鍵裡。

   鎖住的時候不讀也不寫：畫面後面是一份空的 S，不會露出上一個人的紀錄，
   也不會因為 go() 順手 save() 就把空的蓋回去。 */
const _uLoad = load, _uSave = save;
load = function(){ S = blank(); if(ULOCKED) return; _uLoad(); };
save = function(){ if(ULOCKED) return; _uSave(); };

/* 切換使用者之後要把所有 migrate 再跑一次 —— 另一個人的存檔可能是更早的
   版本存下來的，少了哪個欄位就會在別的模組炸開。
   這份清單和 splice.py 開機時跑的那一串必須一致（probe18 會比對）。 */
function uMigrateAll(){
  if(typeof migrate   === "function") migrate();
  if(typeof migrate3  === "function") migrate3();
  if(typeof migrate5  === "function") migrate5();
  if(typeof migrate6  === "function") migrate6();
  if(typeof migrate7  === "function") migrate7();
  if(typeof migrate9  === "function") migrate9();
  if(typeof migrate10 === "function") migrate10();
  if(typeof migrate12 === "function") migrate12();
  if(typeof migrate15 === "function") migrate15();
  if(typeof migrate17 === "function") migrate17();
  if(typeof migrate19 === "function") migrate19();
  if(typeof migrate20 === "function") migrate20();
}

/* ── 進到某個人 ─────────────────────────────────────────── */
function uEnter(id, view){
  const u = uFind(id);
  if(!u) return;
  ULOCKED = false;
  U.cur = id;
  u.seen = today();
  uWrite();
  uMarkSession(id);

  KEY = uStateKey(id);
  load();
  uMigrateAll();

  /* 配色是每個人自己的偏好，跟著換 */
  if(S.theme) document.documentElement.setAttribute("data-theme", S.theme);
  else document.documentElement.removeAttribute("data-theme");

  paintRail();
  uChip();
  const box = document.getElementById("ulock");
  if(box) box.remove();

  /* 多頁版：留在目前這一頁（window.PAGEVIEW 由每一頁的 inline script 設）。
     用 window.PAGEVIEW 而不是裸的 PAGEVIEW —— 後者是 const，在它還沒初始化
     之前連 typeof 都會丟 ReferenceError。 */
  const want = view || (typeof window !== "undefined" && window.PAGEVIEW) || S.view;
  go(want in VIEWS ? want : "home");
}

/* ── 側邊欄的「目前是誰」────────────────────────────────── */
function uChip(){
  const foot = document.querySelector(".railfoot");
  if(!foot) return;
  let b = document.getElementById("uChip");
  if(!b){
    b = document.createElement("button");
    b.id = "uChip";
    b.className = "uchip";
    b.onclick = () => go("users");
    foot.insertBefore(b, foot.firstChild);
  }
  const u = uCur();
  b.style.setProperty("--uh", uHue(u));
  b.innerHTML = `<span class="uav">${esc(uAvatar(u))}</span>
    <span class="uwho"><b>${esc(u.name)}</b><small>${U.users.length > 1 ? "切換使用者" : "使用者"}</small></span>`;
}

/* ── 開機時的選人畫面 ───────────────────────────────────── */
function uReady(){
  uChip();
  if(ULOCKED) uLock(U.cur);
}

function uLock(preselect){
  const old = document.getElementById("ulock");
  if(old) old.remove();
  const box = document.createElement("div");
  box.id = "ulock";
  box.className = "ulock";
  box.innerHTML = `
    <div class="ulockbox">
      <p class="eyebrow">英文練功房</p>
      <h1>今天是誰在練？</h1>
      <p class="sub">每個人的熟記、複習盒子、連續天數與錯題本都分開記。</p>
      <div class="ulist">${U.users.map(u => `
        <button class="ubig" data-uid="${esc(u.id)}" style="--uh:${uHue(u)}">
          <span class="uav lg">${esc(uAvatar(u))}</span>
          <span class="uwho"><b>${esc(u.name)}</b>
            <small>${u.pin ? "要 PIN · " : ""}${u.seen ? "上次 " + esc(u.seen) : "還沒練過"}</small></span>
        </button>`).join("")}</div>
      <div id="upin"></div>
      ${U.users.length < UMAX ? `<div class="row" style="margin-top:16px">
        <button class="btn line sm" id="uLockAdd">新增使用者</button></div>` : ""}
      <p class="faint" style="font-size:12px;margin:14px 0 0">
        PIN 擋的是「別按到別人的」，不是資料保護：進度就存在這台電腦的瀏覽器裡，沒有加密。</p>
    </div>`;
  document.body.appendChild(box);

  const pin = box.querySelector("#upin");
  box.querySelectorAll("[data-uid]").forEach(b => b.onclick = () => {
    const u = uFind(b.dataset.uid);
    if(!u) return;
    box.querySelectorAll("[data-uid]").forEach(x => x.classList.toggle("on", x === b));
    if(!u.pin){ uEnter(u.id); return; }
    uPinPad(pin, u, () => uEnter(u.id));
  });
  const add = box.querySelector("#uLockAdd");
  if(add) add.onclick = () => uPromptName(pin, name => {
    const u = uCreate(name);
    if(u) uEnter(u.id, "home");
  });

  /* 已經指定了是誰（開機時的上一個人、或使用者頁上按了「切換到他」）就直接問
     PIN —— 不要讓人在同一畫面上把同一個人點兩次。清單仍然留著，可以改選別人。 */
  const pre = preselect && uFind(preselect);
  if(pre && pre.pin){
    const row = box.querySelector('[data-uid="' + pre.id + '"]');
    if(row) row.classList.add("on");
    uPinPad(pin, pre, () => uEnter(pre.id));
  }
}

/* 四位數的輸入框。不用 prompt()：那個對話框會把整個分頁卡住，
   在多頁版換頁時看起來像當掉。 */
function uPinPad(box, u, ok){
  box.innerHTML = `
    <div class="upin">
      <label for="upinIn">${esc(u.name)} 的 PIN</label>
      <input id="upinIn" type="password" inputmode="numeric" pattern="\\d*" maxlength="4"
             autocomplete="off" placeholder="••••">
      <button class="btn sm" id="upinGo">進去</button>
      <span class="upinmsg" id="upinMsg"></span>
    </div>`;
  const inp = box.querySelector("#upinIn");
  const msg = box.querySelector("#upinMsg");
  const tryIt = () => {
    if(uPinOk(u, inp.value)){ ok(); return; }
    msg.textContent = "PIN 不對";
    inp.value = "";
    inp.focus();
    inp.classList.add("bad");
    setTimeout(() => inp.classList.remove("bad"), 600);
  };
  box.querySelector("#upinGo").onclick = tryIt;
  inp.onkeydown = e => { if(e.key === "Enter"){ e.preventDefault(); tryIt(); } };
  inp.oninput = () => { msg.textContent = ""; if(inp.value.length === 4) tryIt(); };
  inp.focus();
}

/* 取名字用同一種內嵌輸入框 */
function uPromptName(box, ok, init){
  box.innerHTML = `
    <div class="upin">
      <label for="unameIn">使用者名稱</label>
      <input id="unameIn" type="text" maxlength="${UNAMEMAX}" autocomplete="off"
             placeholder="例如：小明" value="${esc(init || "")}">
      <button class="btn sm" id="unameGo">確定</button>
      <span class="upinmsg" id="unameMsg"></span>
    </div>`;
  const inp = box.querySelector("#unameIn");
  const msg = box.querySelector("#unameMsg");
  const goIt = () => {
    const err = uNameError(inp.value, init);
    if(err){ msg.textContent = err; return; }
    ok(inp.value.trim());
  };
  box.querySelector("#unameGo").onclick = goIt;
  inp.onkeydown = e => { if(e.key === "Enter"){ e.preventDefault(); goIt(); } };
  inp.oninput = () => { msg.textContent = ""; };
  inp.focus();
}

function uNameError(name, except){
  const n = String(name || "").trim();
  if(!n) return "名稱不能是空的。";
  if(Array.from(n).length > UNAMEMAX) return "名稱最多 " + UNAMEMAX + " 個字。";
  const same = U.users.find(u => u.name.trim().toLowerCase() === n.toLowerCase());
  if(same && same.name !== except) return "已經有一個叫「" + n + "」的使用者了。";
  return "";
}

/* ── 新增 / 改名 / PIN / 刪除 ───────────────────────────── */
function uCreate(name){
  if(U.users.length >= UMAX) return null;
  if(uNameError(name)) return null;
  const u = {id:uNewId(), name:String(name).trim(), pin:"", made:today(), seen:""};
  U.users.push(u);
  uWrite();
  return u;
}
function uRename(id, name){
  const u = uFind(id);
  if(!u || uNameError(name, u.name)) return false;
  u.name = String(name).trim();
  uWrite();
  return true;
}
function uSetPin(id, pin){
  const u = uFind(id);
  if(!u) return false;
  if(pin && !uPinValid(pin)) return false;
  u.pin = pin ? uHash(pin, u.id) : "";
  uWrite();
  return true;
}
/* 刪掉一個人要連他的進度一起刪，不然那包資料會變成沒有人認得的孤兒。
   最後一個人不能刪：刪光了下次開啟又會自動生一個，等於什麼也沒發生。 */
function uDelete(id){
  if(U.users.length <= 1) return false;
  const i = U.users.findIndex(u => u.id === id);
  if(i < 0) return false;
  U.users.splice(i, 1);
  try{ localStorage.removeItem(uStateKey(id)); }catch(e){}
  if(U.cur === id){
    U.cur = U.users[0].id;
    uWrite();
    uEnter(U.cur, "users");
    return true;
  }
  uWrite();
  return true;
}

/* ── 匯出 / 匯入：可以對「任何一個人」做，不必先切過去 ──── */
const uSafe = s => String(s).replace(/[\\\/:*?"<>|\s]+/g, "_").slice(0, 20);

function uDownload(obj, fname){
  const blob = new Blob([JSON.stringify(obj, null, 1)], {type:"application/json"});
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = fname;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  return blob.size;
}
function uExportOne(id){
  const u = uFind(id);
  if(!u) return 0;
  return uDownload({app:BK_APP, fmt:BK_FMT, at:new Date().toISOString(),
                    user:u.name, state:uStateOf(id)},
                   "english-lab-" + uSafe(u.name) + "-" + bkStamp() + ".json");
}
/* 全部使用者一包。PIN 不跟著走 —— 雜湊是用 id 加鹽的，換一台也對不起來，
   而且一個只防誤按的東西沒有必要帶進備份檔。 */
function uExportAll(){
  return uDownload({
    app:BK_APP, fmt:BK_FMT, kind:"users", at:new Date().toISOString(),
    users:U.users.map(u => ({name:u.name, state:uStateOf(u.id)}))
  }, "english-lab-all-" + bkStamp() + ".json");
}

/* 把一包進度寫進某個人。就是目前這個人的話，順便更新記憶體裡的 S */
function uApplyTo(id, state){
  if(id === U.cur && !ULOCKED){ bkApply(state); return true; }
  return uPutRaw(id, state);
}

/* 全部使用者的備份檔：同名的合併，沒有的新增 */
function uParseAll(text){
  let o;
  try{ o = JSON.parse(text); }
  catch(e){ throw "這不是有效的 JSON 檔，可能選錯檔案或檔案壞了。"; }
  if(!o || typeof o !== "object") throw "檔案內容不是進度檔。";
  if(o.app && o.app !== BK_APP) throw "這是別的網站的存檔（app = " + String(o.app) + "）。";
  if(!Array.isArray(o.users))
    throw "這是單一使用者的進度檔，請用那個人旁邊的「匯入」。";
  const users = o.users
    .filter(x => x && typeof x === "object" && x.state && typeof x.state === "object")
    .map(x => ({name:String(x.name || "").trim() || "未命名", state:x.state}));
  if(!users.length) throw "檔案裡沒有任何使用者。";
  return {users, at:o.at || ""};
}
/* 先算好每一筆會發生什麼事，畫面上列出來，按下去才真的寫 */
function uPlanAll(users){
  let room = UMAX - U.users.length;
  return users.map(x => {
    const hit = U.users.find(u => u.name.trim().toLowerCase() === x.name.toLowerCase());
    if(hit) return {name:x.name, state:x.state, id:hit.id, act:"merge"};
    if(room <= 0) return {name:x.name, state:x.state, id:"", act:"skip"};
    room--;
    return {name:x.name, state:x.state, id:"", act:"new"};
  });
}
function uRunAll(plan){
  let merged = 0, added = 0;
  plan.forEach(p => {
    if(p.act === "skip") return;
    if(p.act === "merge"){
      uApplyTo(p.id, bkMerge(uStateOf(p.id), p.state));
      merged++;
    }else{
      const u = uCreate(p.name);
      if(!u) return;
      uPutRaw(u.id, p.state);
      added++;
    }
  });
  uWrite();
  return {merged, added};
}

/* ══════════════════════════════════════════════════════════
   使用者頁
   ══════════════════════════════════════════════════════════ */
const UROW = [
  ["xp",     "XP"],
  ["known",  "熟記"],
  ["srs",    "複習中"],
  ["wrongs", "錯題"],
  ["ans",    "作答"],
  ["acc",    "正確率"],
  ["read",   "讀完"],
  ["dlg",    "會話"],
  ["streak", "連續"],
  ["last",   "最後練習"]
];
const uFmt = (k, v) => (k === "acc" ? (v ? v + "%" : "—") : String(v));

VIEWS.users = () => {
  const stats = U.users.map(u => ({u, s:uStat(u.id)}));
  const maxXp = Math.max(1, ...stats.map(x => x.s.xp));
  const maxKn = Math.max(1, ...stats.map(x => x.s.known));
  const me = uCur();

  main.innerHTML = header("Users", "使用者",
    `這台電腦上有 <b>${U.users.length}</b> 個使用者，每個人的進度完全分開 ——
     熟記、複習盒子、錯題本、連續天數、遊戲成績、多益進度都各自一份。
     現在是 <b>${esc(me.name)}</b>。`, false) + `

    <div class="statrow">
      <div class="stat"><div class="k">使用者</div><div class="v">${U.users.length}</div></div>
      <div class="stat"><div class="k">目前</div><div class="v" style="font-size:20px">${esc(me.name)}</div></div>
      <div class="stat"><div class="k">這台合計 XP</div><div class="v">${stats.reduce((n, x) => n + x.s.xp, 0)}</div></div>
      <div class="stat"><div class="k">合計熟記</div><div class="v">${stats.reduce((n, x) => n + x.s.known, 0)}</div></div>
    </div>

    <h2 style="margin:26px 0 12px">比較</h2>
    <section class="card">
      <div class="utabwrap">
        <table class="bktab utab">
          <tr><th>使用者</th>${UROW.map(([, n]) => `<th>${esc(n)}</th>`).join("")}<th></th></tr>
          ${stats.map(({u, s}) => `<tr${u.id === U.cur ? ' class="now"' : ""}>
            <td><span class="uav sm" style="--uh:${uHue(u)}">${esc(uAvatar(u))}</span>${esc(u.name)}${u.pin ? ' <span class="faint">🔒</span>' : ""}</td>
            ${UROW.map(([k]) => `<td class="mono">${esc(uFmt(k, s[k]))}</td>`).join("")}
            <td>${u.id === U.cur ? '<span class="faint">目前</span>'
                 : `<button class="btn line sm" data-ugo="${esc(u.id)}">切換</button>`}</td>
          </tr>`).join("")}
        </table>
      </div>
      <div class="ubars">
        ${stats.map(({u, s}) => `<div class="ubar">
          <div class="ubarname">${esc(u.name)}</div>
          <div class="ubartrack"><div class="ubarfill" style="--uh:${uHue(u)};width:${Math.round(s.xp / maxXp * 100)}%"></div></div>
          <div class="mono faint">XP ${s.xp}</div>
          <div class="ubartrack"><div class="ubarfill kn" style="--uh:${uHue(u)};width:${Math.round(s.known / maxKn * 100)}%"></div></div>
          <div class="mono faint">熟記 ${s.known}</div>
        </div>`).join("")}
      </div>
    </section>

    <h2 style="margin:26px 0 12px">每個人</h2>
    <div class="ugrid">
      ${stats.map(({u, s}) => `
        <section class="card ucard${u.id === U.cur ? " now" : ""}" style="--uh:${uHue(u)}">
          <div class="row" style="gap:12px;align-items:center">
            <span class="uav lg">${esc(uAvatar(u))}</span>
            <div>
              <b style="font-size:18px">${esc(u.name)}</b>
              <div class="faint mono" style="font-size:11.5px">
                ${u.id === U.cur ? "目前使用中 · " : ""}${u.pin ? "有 PIN · " : ""}最後練習 ${esc(s.last)} · ${s.size} KB</div>
            </div>
          </div>
          <p class="faint mono" style="font-size:12px;margin:12px 0 0">
            XP ${s.xp} · 熟記 ${s.known} · 複習中 ${s.srs} · 錯題 ${s.wrongs} · 作答 ${s.ans}${s.acc ? "（正確率 " + s.acc + "%）" : ""}</p>
          <div class="row" style="gap:8px;margin-top:14px;flex-wrap:wrap">
            ${u.id === U.cur ? "" : `<button class="btn sm" data-ugo="${esc(u.id)}">切換到他</button>`}
            <button class="btn line sm" data-uren="${esc(u.id)}">改名</button>
            <button class="btn line sm" data-upin="${esc(u.id)}">${u.pin ? "改／取消 PIN" : "設 PIN"}</button>
            <button class="btn line sm" data-uout="${esc(u.id)}">匯出</button>
            <button class="btn line sm" data-uin="${esc(u.id)}">匯入</button>
            ${U.users.length > 1 ? `<button class="btn line sm" data-udel="${esc(u.id)}">刪除</button>` : ""}
          </div>
          <div class="upanel" id="upanel-${esc(u.id)}"></div>
        </section>`).join("")}
    </div>

    <div class="row" style="margin-top:16px;gap:8px;flex-wrap:wrap">
      ${U.users.length < UMAX
        ? `<button class="btn" id="uAdd">新增使用者</button>`
        : `<span class="faint">已經有 ${UMAX} 個使用者，這是上限。</span>`}
      <button class="btn line" id="uAllOut">匯出全部使用者</button>
      <button class="btn line" id="uAllIn">還原全部使用者</button>
      <input type="file" id="uAllFile" accept=".json,application/json" style="display:none">
    </div>
    <div id="uAddBox"></div>
    <div id="uAllPanel"></div>

    <h2 style="margin:26px 0 12px">這一頁在做什麼</h2>
    <section class="card">
      <p class="sub" style="margin:0">
        每個使用者是一份獨立的進度，存在這台電腦的瀏覽器裡（鍵是 <span class="mono">eng-lab-v1:&lt;id&gt;</span>）。
        <b>沒有帳號伺服器，也不會上傳到任何地方</b>，所以換一台電腦仍然要用匯出檔帶過去 ——
        差別只在於現在可以一個人一個檔，或用「匯出全部使用者」一次帶走。</p>
      <ul class="sub" style="margin:12px 0 0;padding-left:20px">
        <li><b>分開記的</b>：熟記、複習盒子、錯題本、XP、連續天數、遊戲成績、閱讀與考試紀錄、
            多益進度、每日一篇、配色與語音設定 —— 也就是整包 <span class="mono">S</span>。</li>
        <li><b>共用的</b>：每日新聞、翻譯與線上圖片的快取。那是內容快取不是學習紀錄，
            分開只會讓每個人各抓一次。</li>
        <li><b>PIN 擋得住什麼</b>：只擋「切換到這個人」時的誤按。進度在本機沒有加密，
            會開開發者工具的人一定看得到，匯出也不需要 PIN。
            當成「別動我的紀錄」的提醒就好，不要當密碼用。</li>
        <li><b>忘記 PIN</b>：資料不會不見，用旁邊的「匯出」還是拿得到；
            要重新進去就先取消 PIN（需要原來的 PIN），或刪掉重建再把匯出檔匯回來。</li>
      </ul>
      <label class="urow" style="margin-top:14px">
        <input type="checkbox" id="uAsk" ${U.ask ? "checked" : ""}>
        <span>每個分頁第一次開啟時先問「今天是誰在練」（只有一個使用者時不會問）</span>
      </label>
    </section>`;

  /* ── 事件 ── */
  main.querySelectorAll("[data-ugo]").forEach(b => b.onclick = () => {
    const u = uFind(b.dataset.ugo);
    if(!u) return;
    if(u.pin){ uLock(u.id); return; }        /* 有 PIN 就走選人畫面問一次 */
    uEnter(u.id, "users");
    toast("已切換到 " + u.name);
  });

  main.querySelectorAll("[data-uren]").forEach(b => b.onclick = () => {
    const u = uFind(b.dataset.uren);
    uPromptName(document.getElementById("upanel-" + u.id), name => {
      uRename(u.id, name);
      toast("改好了");
      go("users");
    }, u.name);
  });

  main.querySelectorAll("[data-upin]").forEach(b => b.onclick = () => {
    const u = uFind(b.dataset.upin);
    uPinForm(document.getElementById("upanel-" + u.id), u);
  });

  main.querySelectorAll("[data-uout]").forEach(b => b.onclick = () => {
    const u = uFind(b.dataset.uout);
    const n = uExportOne(u.id);
    const p = document.getElementById("upanel-" + u.id);
    p.innerHTML = `<p class="faint" style="font-size:12.5px;margin:12px 0 0">
      已匯出 ${u.name} 的進度（約 ${(n / 1024).toFixed(0)} KB），檔案在瀏覽器的下載資料夾。</p>`;
  });

  main.querySelectorAll("[data-uin]").forEach(b => b.onclick = () => {
    const u = uFind(b.dataset.uin);
    uImportOne(document.getElementById("upanel-" + u.id), u);
  });

  main.querySelectorAll("[data-udel]").forEach(b => b.onclick = e => {
    const u = uFind(b.dataset.udel);
    const btn = e.currentTarget;
    /* 刪掉的是整份學習紀錄，所以要按兩次。用按鈕本身當確認，不開 confirm */
    if(btn.dataset.armed !== "1"){
      btn.dataset.armed = "1";
      btn.textContent = "連進度一起刪？再按一次";
      btn.classList.add("bkdanger");
      document.getElementById("upanel-" + u.id).innerHTML =
        `<p class="faint" style="font-size:12.5px;margin:12px 0 0">
           刪掉之後 ${esc(u.name)} 的熟記、複習盒子與錯題本都救不回來。
           要留底就先按「匯出」。</p>`;
      setTimeout(() => {
        if(!btn.isConnected || btn.dataset.armed !== "1") return;
        btn.dataset.armed = ""; btn.textContent = "刪除"; btn.classList.remove("bkdanger");
      }, 6000);
      return;
    }
    const wasCur = u.id === U.cur;
    uDelete(u.id);
    toast("已刪除 " + u.name);
    if(!wasCur) go("users");                 /* 是目前這個人的話，uDelete 已經切過去了 */
  });

  const addBtn = document.getElementById("uAdd");
  if(addBtn) addBtn.onclick = () => uPromptName(document.getElementById("uAddBox"), name => {
    const u = uCreate(name);
    if(!u) return;
    toast("已新增 " + u.name);
    go("users");
  });

  document.getElementById("uAsk").onchange = e => {
    U.ask = e.target.checked;
    uWrite();
  };

  document.getElementById("uAllOut").onclick = () => {
    const n = uExportAll();
    document.getElementById("uAllPanel").innerHTML =
      `<p class="faint" style="font-size:12.5px;margin:12px 0 0">
         已匯出 ${U.users.length} 個使用者（約 ${(n / 1024).toFixed(0)} KB）。
         這個檔要用「還原全部使用者」讀回來。</p>`;
  };
  const allFile = document.getElementById("uAllFile");
  document.getElementById("uAllIn").onclick = () => allFile.click();
  allFile.onchange = () => {
    const f = allFile.files && allFile.files[0];
    allFile.value = "";
    if(!f) return;
    const rd = new FileReader();
    rd.onerror = () => { document.getElementById("uAllPanel").innerHTML =
      `<p class="faint" style="margin-top:12px">讀不到這個檔案。</p>`; };
    rd.onload = () => {
      let got;
      try{ got = uParseAll(String(rd.result)); }
      catch(err){
        document.getElementById("uAllPanel").innerHTML =
          `<p class="faint" style="margin-top:12px">無法還原：${esc(String(err))}</p>`;
        return;
      }
      uPaintAllPanel(document.getElementById("uAllPanel"), got, f.name);
    };
    rd.readAsText(f);
  };
};

/* ── 設定 / 取消 PIN ────────────────────────────────────── */
function uPinForm(box, u){
  box.innerHTML = `
    <div class="upin col">
      ${u.pin ? `<label for="uOldPin">原來的 PIN</label>
                 <input id="uOldPin" type="password" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="••••">` : ""}
      <label for="uNewPin">${u.pin ? "新的 PIN（留空＝取消 PIN）" : "設一組四位數 PIN"}</label>
      <input id="uNewPin" type="password" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="••••">
      <button class="btn sm" id="uPinSave">儲存</button>
      <span class="upinmsg" id="uPinMsg"></span>
    </div>
    <p class="faint" style="font-size:12px;margin:10px 0 0">
      PIN 只擋切換時的誤按，不是密碼：進度在本機沒有加密，匯出也不需要 PIN。</p>`;
  const msg = box.querySelector("#uPinMsg");
  box.querySelector("#uPinSave").onclick = () => {
    if(u.pin){
      const old = box.querySelector("#uOldPin").value;
      if(!uPinOk(u, old)){ msg.textContent = "原來的 PIN 不對"; return; }
    }
    const np = box.querySelector("#uNewPin").value.trim();
    if(np && !uPinValid(np)){ msg.textContent = "PIN 要正好四位數字"; return; }
    uSetPin(u.id, np);
    toast(np ? "已設定 PIN" : "已取消 PIN");
    go("users");
  };
}

/* ── 單一使用者的匯入（先比對再決定）────────────────────── */
function uImportOne(box, u){
  box.innerHTML = `<div class="row" style="margin-top:12px">
      <input type="file" class="ufile" accept=".json,application/json">
    </div><div class="upanel2"></div>`;
  const file = box.querySelector(".ufile");
  const panel = box.querySelector(".upanel2");
  file.onchange = () => {
    const f = file.files && file.files[0];
    if(!f) return;
    const rd = new FileReader();
    rd.onerror = () => { panel.innerHTML = `<p class="faint">讀不到這個檔案。</p>`; };
    rd.onload = () => {
      let got;
      try{ got = bkParse(String(rd.result)); }
      catch(err){ panel.innerHTML = `<p class="faint">無法還原：${esc(String(err))}</p>`; return; }
      const cur = uStateOf(u.id);
      const a = bkStat(cur), b = bkStat(got.state), m = bkStat(bkMerge(cur, got.state));
      panel.innerHTML = `
        <div class="bkbox">
          <div class="between">
            <b>${esc(f.name)} → ${esc(u.name)}</b>
            <span class="faint mono" style="font-size:12px">${got.at ? "匯出於 " + esc(got.at.slice(0, 16).replace("T", " ")) : "（沒有匯出時間）"}</span>
          </div>
          <table class="bktab">
            <tr><th></th><th>${esc(u.name)} 現在</th><th>檔案裡</th><th>合併後</th></tr>
            ${BKROW.map(([k, n]) => `<tr>
              <td>${esc(n)}</td>
              <td class="mono">${esc(String(a[k]))}</td>
              <td class="mono${String(b[k]) !== String(a[k]) ? " hi" : ""}">${esc(String(b[k]))}</td>
              <td class="mono">${esc(String(m[k]))}</td></tr>`).join("")}
          </table>
          <p class="faint" style="font-size:12.5px;margin:12px 0 0">
            <b>合併</b>每一項各取兩邊比較高的那個，同一個檔匯入兩次結果一樣。
            <b>覆蓋</b>則是丟掉 ${esc(u.name)} 現有的全部進度。不確定就選合併。</p>
          <div class="row" style="margin-top:14px">
            <button class="btn" data-udo="merge">合併進來</button>
            <button class="btn line" data-udo="replace">整個覆蓋</button>
          </div>
        </div>`;
      panel.querySelector('[data-udo="merge"]').onclick = () => {
        uApplyTo(u.id, bkMerge(uStateOf(u.id), got.state));
        toast("已把檔案合併進 " + u.name);
        go("users");
      };
      panel.querySelector('[data-udo="replace"]').onclick = e => {
        const btn = e.currentTarget;
        if(btn.dataset.armed !== "1"){
          btn.dataset.armed = "1";
          btn.textContent = "確定覆蓋？再按一次";
          btn.classList.add("bkdanger");
          setTimeout(() => {
            if(!btn.isConnected || btn.dataset.armed !== "1") return;
            btn.dataset.armed = ""; btn.textContent = "整個覆蓋"; btn.classList.remove("bkdanger");
          }, 5000);
          return;
        }
        uApplyTo(u.id, got.state);
        toast(u.name + " 的進度已換成檔案裡的那一份");
        go("users");
      };
    };
    rd.readAsText(f);
  };
  file.click();
}

/* ── 全部使用者的還原（先列出會發生什麼事）──────────────── */
function uPaintAllPanel(panel, got, fname){
  const plan = uPlanAll(got.users);
  const label = {merge:"合併進既有的", new:"新增一個使用者", skip:"略過（超過 " + UMAX + " 個上限）"};
  panel.innerHTML = `
    <div class="bkbox">
      <div class="between">
        <b>${esc(fname)}</b>
        <span class="faint mono" style="font-size:12px">${got.at ? "匯出於 " + esc(got.at.slice(0, 16).replace("T", " ")) : "（沒有匯出時間）"}</span>
      </div>
      <table class="bktab">
        <tr><th>檔案裡的人</th><th>XP</th><th>熟記</th><th>會怎麼處理</th></tr>
        ${plan.map(p => {
          const s = bkStat(p.state);
          return `<tr>
            <td>${esc(p.name)}</td>
            <td class="mono">${s.xp}</td>
            <td class="mono">${s.known}</td>
            <td class="mono${p.act === "skip" ? "" : " hi"}">${esc(label[p.act])}</td></tr>`;
        }).join("")}
      </table>
      <p class="faint" style="font-size:12.5px;margin:12px 0 0">
        名字一樣的就<b>合併</b>（每一項各取比較高的那個，不會重複計算），
        名字沒見過的就<b>新增</b>。這台現有但檔案裡沒有的人不會被動到。</p>
      <div class="row" style="margin-top:14px">
        <button class="btn" id="uAllGo">照這樣還原</button>
        <button class="btn line sm" id="uAllCancel">取消</button>
      </div>
    </div>`;
  panel.querySelector("#uAllCancel").onclick = () => { panel.innerHTML = ""; };
  panel.querySelector("#uAllGo").onclick = () => {
    const r = uRunAll(plan);
    toast("已合併 " + r.merged + " 人、新增 " + r.added + " 人");
    go("users");
  };
}

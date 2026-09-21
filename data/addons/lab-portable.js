/* ══════════════════════════════════════════════════════════
   附加模組 v19：隨身進度檔

   v4 的備份／還原解決了「換電腦進度不見」，但代價是兩邊都要動手：
   在 A 匯出、把檔案帶走、在 B 按「從檔案還原」再選檔。這個模組要拿掉
   後面那一半 —— **把整個資料夾複製到另一台，打開就已經是你的進度**。

   ── 為什麼是 .js 而不是 .json ────────────────────────────
   自動讀取的難處全在 file:// 上。單檔版是雙擊開的，而 Chrome 對
   file:// 頁面去 fetch 另一個 file:// 檔案是直接擋掉的（來源是 opaque，
   過不了 CORS）。實測：

       <script src="進度/xxx.js">   →  載得到
       fetch("進度/xxx.js")         →  TypeError，擋下

   子資源載入不受那條限制，所以隨身檔寫成一支**只有一行賦值**的 .js：

       window.ENGLAB_PROGRESS = { ...和匯出的 JSON 一模一樣... };

   開機時注入一個 <script> 去載它，載到就合併。這樣 file:// 的單檔版和
   http 的多頁版都成立，而且新電腦上**一個鈕都不用按**。

   ── 合併規則沿用 v4 ─────────────────────────────────────
   一律取兩邊比較高的那個（bkMerge），所以「每次開機都合併一次」是安全的：
   同一個檔讀一百次結果和讀一次一樣。代價講清楚：這也表示**清除進度之後
   只要隨身檔還在，下次開機又會被補回來** —— 所以進度頁那一段寫了怎麼停用。

   ── 寫回 ───────────────────────────────────────────────
   瀏覽器不能隨意寫檔，所以寫回分兩條路：

     1. 綁定資料夾（File System Access，Chrome / Edge 的 http 版）
        選一次資料夾之後，練習過程中會自動寫回，完全不用管。
     2. 匯出隨身檔（到處都能用，包括 file:// 的單檔版）
        下載一個固定檔名的 .js，自己丟進資料夾覆蓋掉舊的。

   單檔版走第二條：file:// 的來源是 opaque，showDirectoryPicker 用不了。
   不支援時會自己退回去，畫面上也會寫現在是哪一種。
   ══════════════════════════════════════════════════════════ */

const PGFILE = "english-lab-progress.js";      /* 檔名固定，開機才找得到 */
const PGVAR  = "ENGLAB_PROGRESS";
const PGDIR  = "進度";                          /* 預設放進度檔的資料夾 */
const PGIDB  = "eng-lab-fs";                   /* 資料夾把手存這裡（localStorage 存不了把手） */
const PGWAIT = 4000;                           /* 自動寫回的合併等待：別每按一次都寫檔 */

let PGgot   = null;     /* 這次開機讀到的隨身檔：{at, kind, n, who} */
let PGdir   = null;     /* 綁定的資料夾把手（FileSystemDirectoryHandle） */
let PGstore = null;     /* 把手存不存得起來（file:// 上 IndexedDB 開不起來） */
let PGwhy   = "";       /* 綁不起來的原因，寫在畫面上，不要讓人猜 */

function migrate19(){
  if(S.pgAuto === undefined) S.pgAuto = true;   /* 開機自動讀入 */
  save();
}

/* ── 資料夾把手要存在 IndexedDB ───────────────────────────
   FileSystemDirectoryHandle 是結構化複製得動、但 JSON 化不了的物件，
   所以 localStorage 存不了它，只能用 IndexedDB。

   而 file:// 上 IndexedDB 是**開不起來的** —— 實測 `indexedDB.open()`
   既不 onsuccess 也不 onerror，就這樣掛著。所以一定要自己上一個逾時，
   不然 pgRestore() 的 promise 會永遠不回來。 */
const PGIDBMS = 1500;
function pgIdb(){
  return new Promise((ok, no) => {
    let rq, settled = false;
    const fin = f => (...a) => { if(!settled){ settled = true; f(...a); } };
    const good = fin(ok), bad = fin(no);
    setTimeout(() => bad(new Error("IndexedDB 沒有回應（file:// 開啟時不支援）")), PGIDBMS);
    try{ rq = indexedDB.open(PGIDB, 1); }catch(e){ return bad(e); }
    rq.onupgradeneeded = () => { rq.result.createObjectStore("h"); };
    rq.onsuccess = () => good(rq.result);
    rq.onerror = () => bad(rq.error);
    rq.onblocked = () => bad(new Error("IndexedDB 被其他分頁卡住"));
  });
}
function pgIdbDo(mode, fn){
  return pgIdb().then(db => new Promise((ok, no) => {
    const tx = db.transaction("h", mode);
    const rq = fn(tx.objectStore("h"));
    rq.onsuccess = () => ok(rq.result);
    rq.onerror = () => no(rq.error);
  }));
}
const pgHandleSave = h => pgIdbDo("readwrite", st => st.put(h, "dir"));
const pgHandleLoad = () => pgIdbDo("readonly", st => st.get("dir"));
const pgHandleDrop = () => pgIdbDo("readwrite", st => st.delete("dir"));

/* ── 開機：把隨身檔載進來 ─────────────────────────────────
   候選路徑要兩種都試：單檔版在 F:\English\english-lab.html，旁邊就是
   進度\；多頁版在 site\ 底下，要往上一層找。哪個先試按目前網址決定，
   純粹是為了少一次 console 上的載入失敗訊息。 */
function pgPaths(){
  const here = String(location.pathname || "");
  const inSite = /\/site\//.test(here);
  const rel = [PGDIR + "/" + PGFILE, "../" + PGDIR + "/" + PGFILE, PGFILE];
  if(inSite) rel.unshift(rel.splice(1, 1)[0]);
  return rel.map(p => p.split("/").map(encodeURIComponent).join("/"));
}
function pgLoadScript(src){
  return new Promise(done => {
    const s = document.createElement("script");
    s.src = src;
    s.async = true;
    s.onload  = () => { s.remove(); done(true); };
    s.onerror = () => { s.remove(); done(false); };
    document.head.appendChild(s);
  });
}
async function pgBootRead(){
  if(!S.pgAuto) return;
  for(const p of pgPaths()){
    const ok = await pgLoadScript(p);
    if(!ok) continue;
    const data = window[PGVAR];
    if(!data) continue;
    try{ pgAdopt(data); }catch(e){ toast("隨身進度檔讀不進來：" + e); }
    return;
  }
}

/* 讀到的內容套進去。兩種格式都收：全部使用者（kind:"users"）走 v18 那一套，
   單人檔走 v4 那一套。合併一律取大的，所以重複開機不會出事。 */
function pgAdopt(data){
  const text = JSON.stringify(data);
  if(ULOCKED){
    /* 鎖定畫面還在的時候不碰進度：解鎖之後 uEnter 會再叫一次 */
    PGgot = {at:data.at || "", kind:"locked", n:0};
    return;
  }
  /* 單人檔如果寫了名字，就當成「只有一個人的全部使用者檔」來套 ——
     這樣 billy 的進度會進到 billy，找不到那個名字就新增一個人。
     直接 bkMerge 進「目前這個人」是錯的：自動讀入沒有人在旁邊確認，
     把別人的 1,543 XP 默默倒進「我」裡面，之後誰也說不清那是誰練的。 */
  const named = !Array.isArray(data.users) && data.state && String(data.user || "").trim();
  if(Array.isArray(data.users) || named){
    const got = named
      ? uParseAll(JSON.stringify({app:data.app, fmt:data.fmt, at:data.at,
          users:[{name:data.user, state:data.state}]}))
      : uParseAll(text);
    const plan = uPlanAll(got.users).filter(p => p.act !== "skip");
    uRunAll(plan);
    PGgot = {at:got.at, kind:"users", n:plan.length,
             who:got.users.map(u => u.name).join("、")};
  }else{
    /* 沒有名字的檔（v4 早期的匯出、或自己從 devtools 複製出來的）
       就只能套進目前這個人 */
    const got = bkParse(text);
    bkApply(bkMerge(S, got.state));
    PGgot = {at:got.at, kind:"one", n:1, who:uCurName()};
  }
  if(S.view) go(S.view);
  toast("已讀入隨身進度檔"
    + (PGgot.at ? "（匯出於 " + String(PGgot.at).slice(0, 16).replace("T", " ") + "）" : "")
    + (PGgot.who ? "：" + PGgot.who : ""));
}

/* ── 寫回 ─────────────────────────────────────────────── */
/* 隨身檔的內容就是「匯出全部使用者」那一包，只是外面包一行賦值。
   帶全部使用者而不是只帶目前這個人：換電腦的重點就是整包搬走。 */
function pgPayload(){
  const obj = {
    app:BK_APP, fmt:BK_FMT, kind:"users", at:new Date().toISOString(),
    users:U.users.map(u => ({name:u.name, state:uStateOf(u.id)}))
  };
  return "/* 英文練功房 · 隨身進度檔 —— 放在 " + PGDIR + "\\ 裡，開站時會自動讀入。\n"
    + "   這是一支 .js 而不是 .json，因為 file:// 的單檔版 fetch 不到旁邊的檔案，\n"
    + "   只有 <script src> 載得到。內容和「匯出全部使用者」的 JSON 一模一樣。 */\n"
    + "window." + PGVAR + " = " + JSON.stringify(obj, null, 1) + ";\n";
}

/* 有綁資料夾就直接覆蓋，沒有就退回下載。回傳做了哪一種。 */
async function pgWrite(){
  const text = pgPayload();
  if(PGdir){
    try{
      const perm = await PGdir.requestPermission({mode:"readwrite"});
      if(perm !== "granted") throw "資料夾權限被拒";
      const fh = await PGdir.getFileHandle(PGFILE, {create:true});
      const w  = await fh.createWritable();
      await w.write(text);
      await w.close();
      return {how:"dir", size:text.length};
    }catch(e){
      PGwhy = String((e && e.message) || e);
    }
  }
  const blob = new Blob([text], {type:"text/javascript"});
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = PGFILE;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  return {how:"download", size:text.length};
}

/* 綁資料夾。file:// 的來源是 opaque，showDirectoryPicker 根本不存在
   或一叫就丟例外，所以這裡把原因記下來顯示，不要讓人以為是自己選錯。 */
async function pgBind(){
  if(typeof window.showDirectoryPicker !== "function"){
    PGwhy = "這個開啟方式不支援選資料夾（單檔版用 file:// 開，瀏覽器不給）";
    return false;
  }
  try{
    const h = await window.showDirectoryPicker({mode:"readwrite", id:"englab-progress"});
    /* 先認這次開站，再試著存起來 —— 存不起來（file://）也不該讓這次白選 */
    PGdir = h;
    PGwhy = "";
    try{ await pgHandleSave(h); PGstore = true; }
    catch(e2){
      PGstore = false;
      PGwhy = "這次可以用，但下次開站記不住（這個開啟方式存不住資料夾授權）";
    }
    return true;
  }catch(e){
    /* 使用者自己按取消不算錯，不要留下嚇人的訊息 */
    PGwhy = (e && e.name === "AbortError") ? "" : String((e && e.message) || e);
    return false;
  }
}
async function pgRestore(){
  try{
    const h = await pgHandleLoad();
    PGstore = true;                      /* 把手存得起來，綁資料夾這條路才走得通 */
    if(!h) return;
    PGdir = h;
    /* 這裡只「查」不「要」：要權限必須有使用者手勢，開機時沒有。
       所以開機不寫檔，等你按鈕或真的有進度變動時再要。 */
    if(typeof h.queryPermission === "function"){
      const p = await h.queryPermission({mode:"readwrite"});
      if(p !== "granted") PGwhy = "資料夾還在，但這次開站還沒授權（按一次「立即寫回」就好）";
    }
  }catch(e){
    PGdir = null;
    PGstore = false;
    PGwhy = "這個開啟方式存不住資料夾授權（" + String((e && e.message) || e) + "）";
  }
}

/* ── 自動寫回 ─────────────────────────────────────────────
   進度是每答一題就 save() 一次的，所以不能每次都寫檔。包一層合併等待，
   而且只有「資料夾已經授權過」才會自動寫 —— 沒授權時預設不打擾，
   不然每次開站都會跳權限框。 */
let pgTimer = 0;
let pgOK = false;          /* 這次開站已經拿到 readwrite 權限了嗎 */
function pgTouch(){
  if(!PGdir || !pgOK) return;
  clearTimeout(pgTimer);
  pgTimer = setTimeout(() => { pgWrite().catch(() => {}); }, PGWAIT);
}
const _save19 = save;
save = function(){
  const r = _save19.apply(this, arguments);
  pgTouch();
  return r;
};

/* ── 進度頁：隨身進度檔 ───────────────────────────────────── */
const _progress19 = VIEWS.progress;
VIEWS.progress = () => {
  _progress19();
  /* file:// 上 showDirectoryPicker 這個函式「存在」但一叫就丟例外（來源是 opaque），
     而且把手也存不起來，所以要看 PGstore 而不是只看函式在不在。 */
  const canBind = typeof window.showDirectoryPicker === "function" && PGstore !== false;
  const box = document.createElement("div");
  box.innerHTML = `
    <h2 style="margin:26px 0 12px">隨身進度檔</h2>
    <section class="card">
      <p class="sub" style="margin:0">
        把整個資料夾複製到另一台電腦，打開就已經是你的進度 ——
        <b>不必再按一次「從檔案還原」</b>。做法是在 <code>${esc(PGDIR)}\\</code> 裡放一支固定檔名的
        <code>${esc(PGFILE)}</code>，開站時自動讀入並<b>合併</b>（一律取兩邊較高的那個，
        所以同一個檔讀幾次結果都一樣）。</p>
      <p class="sub" style="margin:10px 0 0">
        ${PGgot
          ? `這次開站<b>讀到了</b>隨身檔${PGgot.at ? `（匯出於 ${esc(String(PGgot.at).slice(0, 16).replace("T", " "))}）` : ""}${
              PGgot.kind === "locked" ? "，但當時還在鎖定畫面，選了人之後才會套用"
                : PGgot.who ? `，套用到 <b>${esc(PGgot.who)}</b>` : ""}。`
          : `這次開站<b>沒有</b>讀到隨身檔。先按下面的鈕產生一個，放進 <code>${esc(PGDIR)}\\</code> 就會生效。`}</p>
      <div class="row" style="margin-top:14px;align-items:center;gap:10px;flex-wrap:wrap">
        <button class="btn" id="pgOut">${PGdir ? "立即寫回" : "匯出隨身檔"}</button>
        ${canBind ? `<button class="btn line" id="pgBind">${PGdir ? "換一個資料夾" : "綁定資料夾（之後自動寫回）"}</button>` : ""}
        ${PGdir ? `<button class="btn line sm" id="pgUnbind">解除綁定</button>` : ""}
        <button class="chip-btn" id="pgAuto" aria-pressed="${!!S.pgAuto}">開機自動讀入</button>
      </div>
      <p class="sub" style="margin:10px 0 0" id="pgMsg">
        ${PGdir ? `已綁定資料夾 <b>${esc(PGdir.name || "")}</b>：練習過程中會自動寫回（第一次要按一下授權）。`
                : canBind ? "還沒綁資料夾，所以按「匯出隨身檔」會走下載，再自己丟進資料夾覆蓋舊的。"
                          : `這個開啟方式（<code>file://</code> 單檔版）不支援選資料夾，
                             所以只能用下載再自己放進 <code>${esc(PGDIR)}\\</code>。自動<b>讀取</b>不受影響，照樣有效。`}
        ${PGwhy ? `<br><span class="faint mono" style="font-size:11.5px">${esc(PGwhy)}</span>` : ""}</p>
      <p class="sub" style="margin:10px 0 0">
        <b>代價講清楚</b>：既然每次開機都會合併，<b>清除進度之後只要隨身檔還在，
        下次開機又會被補回來</b>。真的要從零開始，先把
        <code>${esc(PGDIR)}\\${esc(PGFILE)}</code> 刪掉，或把上面的「開機自動讀入」關掉。</p>
    </section>`;
  main.appendChild(box);

  const msg = box.querySelector("#pgMsg");
  box.querySelector("#pgOut").onclick = async () => {
    try{
      const r = await pgWrite();
      if(r.how === "dir"){
        pgOK = true;
        msg.innerHTML = "已寫回 <b>" + esc(PGdir.name || "") + "\\" + esc(PGFILE)
          + "</b>（約 " + (r.size / 1024).toFixed(0) + " KB）。之後練習會自動寫回。";
      }else{
        msg.innerHTML = "已下載 <b>" + esc(PGFILE) + "</b>（約 " + (r.size / 1024).toFixed(0)
          + " KB）。把它放進 <code>" + esc(PGDIR) + "\\</code>（蓋掉舊的那支）就會在下次開站自動讀入。";
      }
    }catch(e){ msg.textContent = "寫不出來：" + e; }
  };
  const bind = box.querySelector("#pgBind");
  if(bind) bind.onclick = async () => {
    if(await pgBind()){
      pgOK = true;
      await pgWrite();
      toast("已綁定，並寫回一份");
    }
    go("progress");
  };
  const unbind = box.querySelector("#pgUnbind");
  if(unbind) unbind.onclick = async () => {
    await pgHandleDrop().catch(() => {});
    PGdir = null; pgOK = false; PGwhy = "";
    toast("已解除綁定（資料夾裡的檔案沒有動）");
    go("progress");
  };
  box.querySelector("#pgAuto").onclick = () => {
    S.pgAuto = !S.pgAuto; save();
    toast(S.pgAuto ? "開機時會自動讀入隨身檔" : "已關閉：開機不再自動讀入");
    go("progress");
  };
};

/* 鎖定畫面擋住的那一次要補回來：uEnter 是「選了人、解開鎖」的入口，
   這時候 S 才真的是那個人的進度，才輪得到合併。 */
if(typeof uEnter === "function"){
  const _uEnter19 = uEnter;
  uEnter = function(){
    const r = _uEnter19.apply(this, arguments);
    if(PGgot && PGgot.kind === "locked" && window[PGVAR] && !ULOCKED){
      PGgot = null;
      try{ pgAdopt(window[PGVAR]); }catch(e){}
    }
    return r;
  };
}

/* ── 開機 ───────────────────────────────────────────────── */
/* uReady() 之後才跑：S 要載好、migrate 要跑完、U 要初始化好，
   而且鎖定畫面的狀態（ULOCKED）也要已經定下來。 */
function pgBoot(){
  pgRestore().catch(() => {});
  pgBootRead().catch(e => console.info("隨身進度檔：沒有讀到（" + e + "）"));
}
setTimeout(pgBoot, 0);

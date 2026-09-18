/* ══════════════════════════════════════════════════════════
   附加模組 v4 ── 進度備份與還原

   為什麼需要這個：所有進度都存在 localStorage（KEY = "eng-lab-v1"），
   而 localStorage 是綁在「這台電腦 + 這個瀏覽器 + 這個來源」上的。
   換一台電腦不是登不進去，是根本沒有帳號這回事，換了就從零開始。
   單檔版用 file:// 開更脆弱：Chrome 對 file:// 的來源判定不保證穩定，
   把 html 換個資料夾放，進度就可能讀不到了。

   所以做法是把整包 S 匯出成一個 JSON 檔，自己帶到另一台匯入。
   離線可用、不連外、不需要伺服器，代價是要手動搬。

   合併規則一律取「大的那個」而不是相加。理由是這樣才具備幂等性：
   同一個檔匯入兩次結果不變，A→B→A 來回搬也不會把同一批作答重複計算。
   代價是兩台真的各自練了一段時間時，較少的那邊會被蓋掉，
   但正常用法是「一次只在一台練，帶著檔案走」，取大的幾乎都是對的。
   ══════════════════════════════════════════════════════════ */

const BK_FMT = 1;                       /* 檔案格式版本，之後改結構時靠它判斷 */
const BK_APP = "english-lab";

/* 匯出檔名帶到分鐘，同一天匯好幾次才不會互相覆蓋 */
function bkStamp(){
  const d = new Date(), p = n => String(n).padStart(2, "0");
  return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate())
       + "-" + p(d.getHours()) + p(d.getMinutes());
}

/* 一份存檔的重點數字，匯入前用來讓人比對「這包是不是我要的」 */
function bkStat(s){
  s = s || {};
  const n = o => Object.keys(o || {}).length;
  return {
    xp:      s.xp | 0,
    known:   n(s.known),
    srs:     n(s.srs),
    wrongs:  n(s.wrongs),
    ans:     SKILLKEYS.reduce((t, k) => t + (((s.skill || {})[k] || {}).t | 0), 0),
    read:    n(s.read),
    exam:    n(s.exam),
    dlg:     n(s.dlg),
    streak:  s.streakDays | 0,
    last:    s.lastDay || "—"
  };
}
const BKROW = [
  ["xp",     "總 XP"],
  ["known",  "熟記單字"],
  ["srs",    "複習中的字"],
  ["wrongs", "錯題本"],
  ["ans",    "累計作答"],
  ["read",   "讀完的文章"],
  ["dlg",    "練過的會話"],
  ["exam",   "考過的卷"],
  ["streak", "連續天數"],
  ["last",   "最後練習日"]
];

/* ── 匯出 ───────────────────────────────────────────────── */
function bkExport(){
  /* v18 之後匯出的是「目前這個使用者」的進度，檔名帶上名字，
     一台電腦上好幾個人各匯一份才分得出哪個檔是誰的 */
  const who = (typeof uCurName === "function") ? uCurName() : "";
  const blob = new Blob([JSON.stringify({
    app: BK_APP, fmt: BK_FMT, at: new Date().toISOString(), user: who, state: S
  }, null, 1)], {type:"application/json"});
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "english-lab-progress-"
             + (who ? String(who).replace(/[\\\/:*?"<>|\s]+/g, "_").slice(0, 20) + "-" : "")
             + bkStamp() + ".json";
  document.body.appendChild(a);
  a.click();
  a.remove();
  /* 立刻 revoke 有些瀏覽器會來不及下載，延後放掉 */
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  return blob.size;
}

/* ── 讀檔並驗證 ─────────────────────────────────────────── */
/* 回傳 {state, at}，不合格就丟出中文訊息。除了正規格式，也收「直接是 S 本身」
   的檔案（有人可能自己從 devtools 把 localStorage 複製出來）。 */
function bkParse(text){
  let o;
  try{ o = JSON.parse(text); }
  catch(e){ throw "這不是有效的 JSON 檔，可能選錯檔案或檔案壞了。"; }
  if(!o || typeof o !== "object") throw "檔案內容不是進度檔。";
  if(o.app && o.app !== BK_APP) throw "這是別的網站的存檔（app = " + String(o.app) + "）。";
  /* v18 的「全部使用者」備份是另一種格式，別讓它被當成單人檔硬塞進來 */
  if(Array.isArray(o.users))
    throw "這是「全部使用者」的備份檔，請到使用者頁按「還原全部使用者」。";
  const st = (o.state && typeof o.state === "object") ? o.state : o;
  if(typeof st.xp === "undefined" || typeof st.known === "undefined")
    throw "檔案裡找不到進度資料（缺少 xp / known 欄位）。";
  return {state: st, at: o.at || ""};
}

/* ── 合併 ───────────────────────────────────────────────── */
const bkMax = (a, b) => Math.max(a | 0, b | 0);

/* 一個 {key: 物件} 的字典，兩邊都有的 key 交給 pick 決定留誰 */
function bkPickMap(cur, inc, pick){
  cur = cur || {}; inc = inc || {};
  const out = Object.assign({}, inc);
  Object.keys(cur).forEach(k => {
    out[k] = (k in inc) ? pick(cur[k] || {}, inc[k] || {}) : cur[k];
  });
  return out;
}

function bkMerge(cur, inc){
  /* 先讓本機值蓋掉匯入值：偏好設定（程度、主題、語音、語速、篩選、頁籤）
     都屬於「這台電腦的習慣」，不該被另一台的設定改掉。
     這樣寫也順便把我不認得的欄位保留下來（本機沒有的就吃匯入的）。 */
  const out = Object.assign({}, inc, cur);

  out.xp         = bkMax(cur.xp, inc.xp);
  out.v          = bkMax(cur.v, inc.v);
  out.bestStreak = bkMax(cur.bestStreak, inc.bestStreak);

  /* 連續天數不能取大的：那是一條會斷的鏈，只有最後練習日比較新的那邊
     才是還在延續的那條，舊的那條早就斷了。 */
  if((inc.lastDay || "") > (cur.lastDay || "")){
    out.lastDay    = inc.lastDay;
    out.streakDays = inc.streakDays | 0;
  }
  out.bestStreak = bkMax(out.bestStreak, out.streakDays);

  out.known       = Object.assign({}, inc.known || {},       cur.known || {});
  out.seenWords   = Object.assign({}, inc.seenWords || {},   cur.seenWords || {});
  out.playedGames = Object.assign({}, inc.playedGames || {}, cur.playedGames || {});

  out.cardIndex = {};
  ["L1","L2","L3"].forEach(l => {
    out.cardIndex[l] = bkMax((cur.cardIndex || {})[l], (inc.cardIndex || {})[l]);
  });

  /* 正確率是 c/t 一組，拆開各取大的會算出假的比例（c 取 A 的、t 取 B 的）。
     整組挑作答數多的那邊，比例才是真的。 */
  out.skill = {};
  SKILLKEYS.forEach(k => {
    const a = (cur.skill || {})[k] || {c:0,t:0}, b = (inc.skill || {})[k] || {c:0,t:0};
    out.skill[k] = ((b.t | 0) > (a.t | 0)) ? {c:b.c|0, t:b.t|0} : {c:a.c|0, t:a.t|0};
  });

  /* SRS：盒子高的贏（記得比較牢）；同盒取比較早到期的，寧可多考一次。 */
  out.srs = bkPickMap(cur.srs, inc.srs, (a, b) => {
    if((b.box | 0) !== (a.box | 0)) return (b.box | 0) > (a.box | 0) ? b : a;
    return (b.due || "9999") < (a.due || "9999") ? b : a;
  });

  /* 錯題本：錯的次數取多的，日期取新的 */
  out.wrongs = bkPickMap(cur.wrongs, inc.wrongs, (a, b) => ({
    n:    bkMax(a.n, b.n),
    last: ((b.last || "") > (a.last || "")) ? b.last : (a.last || ""),
    tag:  ((b.last || "") > (a.last || "")) ? (b.tag || "") : (a.tag || "")
  }));

  /* 成績類：一律留高分 */
  const hiScore = (a, b) => ((b.sc | 0) > (a.sc | 0) ? b : a);
  out.read = bkPickMap(cur.read, inc.read, hiScore);
  out.exam = bkPickMap(cur.exam, inc.exam, hiScore);
  out.dlg  = bkPickMap(cur.dlg,  inc.dlg,  (a, b) => ((b.best | 0) > (a.best | 0) ? b : a));

  /* 遊戲最佳成績：分數取高的，滿分紀錄拿過就算數 */
  out.best = bkPickMap(cur.best, inc.best, (a, b) => {
    const win = ((b.score | 0) > (a.score | 0)) ? b : a;
    return Object.assign({}, win, {perfect: !!(a.perfect || b.perfect)});
  });

  /* 每日一篇是自己貼的文章，同一天兩邊都有就留本機的 */
  out.feed = Object.assign({}, inc.feed || {}, cur.feed || {});

  return out;
}

/* ── 套用 ───────────────────────────────────────────────── */
function bkApply(state){
  S = Object.assign(blank(), state);
  /* 匯進來的可能是更早的版本存的，所有 migrate 都要跑一次，
     少補哪一個欄位就會在別的模組炸開（v18 之前只跑了前兩個）。 */
  if(typeof uMigrateAll === "function"){
    uMigrateAll();
  }else{
    migrate();
    migrate3();
  }
  save();
  paintRail();
}

/* ── 進度頁補上這一區 ───────────────────────────────────── */
let bkPending = null;                   /* 已讀進來、等使用者決定的那包 */

/* v18 之前沒有使用者的概念，所以拿不到名字時整段話照舊 */
function bkWho(){
  return (typeof uCurName === "function") ? uCurName() : "";
}

const _progressBk = VIEWS.progress;
VIEWS.progress = () => {
  _progressBk();
  bkPending = null;

  const box = document.createElement("div");
  const now = bkStat(S);
  box.innerHTML = `
    <h2 style="margin:26px 0 12px">備份與還原</h2>
    <section class="card">
      <p class="sub" style="margin:0">
        進度存在這台電腦的這個瀏覽器裡，沒有帳號伺服器，也不會上傳到任何地方。
        要換電腦、重灌、或換瀏覽器，就先在這裡匯出一個進度檔帶走，到另一台按「從檔案還原」。
        清除瀏覽資料一樣會把進度清掉，隔一陣子匯出一份放著比較保險。
        這裡匯出的是<b>目前這個使用者</b>${bkWho() ? "（" + esc(bkWho()) + "）" : ""}的進度；
        這台電腦上的其他使用者、或要一次帶走全部的人，到<b>使用者</b>頁。</p>
      <div class="row" style="margin-top:14px">
        <button class="btn" id="bkOut">匯出進度檔</button>
        <button class="btn line" id="bkIn">從檔案還原</button>
        <input type="file" id="bkFile" accept=".json,application/json" style="display:none">
      </div>
      <p class="faint mono" style="font-size:12px;margin:12px 0 0" id="bkMsg">${bkWho() ? esc(bkWho()) : "目前這台"}：XP ${now.xp} · 熟記 ${now.known} · 複習中 ${now.srs} · 錯題 ${now.wrongs} · 作答 ${now.ans}</p>
      <div id="bkPanel"></div>
    </section>`;
  main.appendChild(box);

  const msg   = box.querySelector("#bkMsg");
  const panel = box.querySelector("#bkPanel");
  const file  = box.querySelector("#bkFile");

  box.querySelector("#bkOut").onclick = () => {
    try{
      const n = bkExport();
      msg.textContent = "已匯出（約 " + (n / 1024).toFixed(0) + " KB）。"
                      + "檔案在瀏覽器的下載資料夾，複製到另一台電腦後按「從檔案還原」。";
    }catch(e){
      msg.textContent = "匯出失敗：" + e;
    }
  };

  box.querySelector("#bkIn").onclick = () => file.click();

  file.onchange = () => {
    const f = file.files && file.files[0];
    file.value = "";                    /* 清掉才能連續選同一個檔 */
    if(!f) return;
    const rd = new FileReader();
    rd.onerror = () => { panel.innerHTML = ""; msg.textContent = "讀不到這個檔案。"; };
    rd.onload = () => {
      let got;
      try{ got = bkParse(String(rd.result)); }
      catch(err){ panel.innerHTML = ""; msg.textContent = "無法還原：" + err; return; }
      bkPending = got.state;
      msg.textContent = "已讀取檔案，還沒寫進去。對照過下面的數字再決定要合併還是覆蓋。";
      paintBkPanel(panel, got, f.name);
    };
    rd.readAsText(f);
  };
};

function paintBkPanel(panel, got, fname){
  const a = bkStat(S), b = bkStat(bkPending), m = bkStat(bkMerge(S, bkPending));
  panel.innerHTML = `
    <div class="bkbox">
      <div class="between">
        <b>${esc(fname)}</b>
        <span class="faint mono" style="font-size:12px">${got.at ? "匯出於 " + esc(got.at.slice(0, 16).replace("T", " ")) : "（沒有匯出時間）"}</span>
      </div>
      <table class="bktab">
        <tr><th></th><th>${bkWho() ? esc(bkWho()) + " 現在" : "目前這台"}</th><th>檔案裡</th><th>合併後</th></tr>
        ${BKROW.map(([k, n]) => `<tr>
          <td>${esc(n)}</td>
          <td class="mono">${esc(String(a[k]))}</td>
          <td class="mono${String(b[k]) !== String(a[k]) ? " hi" : ""}">${esc(String(b[k]))}</td>
          <td class="mono">${esc(String(m[k]))}</td></tr>`).join("")}
      </table>
      <p class="faint" style="font-size:12.5px;margin:12px 0 0">
        <b>合併</b>每一項各取兩邊比較高的那個，同一個檔匯入兩次結果一樣，不會重複計算。
        <b>覆蓋</b>則是丟掉${bkWho() ? esc(bkWho()) + "現在" : "這台現"}有的全部進度，整包換成檔案裡的。不確定就選合併。</p>
      <div class="row" style="margin-top:14px">
        <button class="btn" id="bkDoMerge">合併進來</button>
        <button class="btn line" id="bkDoReplace">整個覆蓋</button>
        <button class="btn line sm" id="bkCancel">取消</button>
      </div>
    </div>`;

  panel.querySelector("#bkCancel").onclick = () => { bkPending = null; panel.innerHTML = ""; };
  panel.querySelector("#bkDoMerge").onclick = () => {
    bkApply(bkMerge(S, bkPending));
    toast("已合併，目前 " + Object.keys(S.known).length + " 個熟記單字");
    go("progress");
  };
  panel.querySelector("#bkDoReplace").onclick = e => {
    /* 覆蓋會刪掉東西，所以要按兩次。用按鈕本身當確認，不開 confirm 對話框 */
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
    bkApply(bkPending);
    toast("已覆蓋，進度換成檔案裡的那一份");
    go("progress");
  };
}

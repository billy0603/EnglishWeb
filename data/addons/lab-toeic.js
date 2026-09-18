/* ══════════════════════════════════════════════════════════
   附加模組 v9：多益必考單字 7000

   資料由 splice 注入：TOEIC7000（見 data/build-toeic.mjs 的說明）
   名單是三份公開字表的聯集再補到 7000：
     TSL  TOEIC Service List（多益語料庫）
     BSL  Business Service List（商用英文）
     NGSL New General Service List（一般英文核心）
   都是 Browne, Culligan & Phillips 的成果，CC BY-SA 4.0。

   這一頁不是另外一套單字，而是單字庫的一個切片：7000 個字全部
   在 VOCAB 裡，音標、中譯、例句、熟記狀態與複習盒子都和單字頁共用。
   所以在這裡標熟記，單字頁那邊也是熟記；在單字頁背過的，這裡也算。

   分數帶（350 / 550 / 750 / 900）是照「難度」排的，不是照字表名次：
   BSL 名次很前面的 amortization 難度其實很高，照名次排會把它放進
   最低的一帶。排序算法寫在 build-toeic.mjs。
   ══════════════════════════════════════════════════════════ */

const TBANDS = [
  {b:0, s:350, n:"350 分帶", d:"日常與辦公室最基本的字。這一帶沒吃完，聽力對話會整段流過去。"},
  {b:1, s:550, n:"550 分帶", d:"多益的分水嶺。Part 5 的選項多半就落在這個難度。"},
  {b:2, s:750, n:"750 分帶", d:"閱讀長篇（Part 7）的主力字，商務書信與公告開始出現。"},
  {b:3, s:900, n:"900 分帶", d:"財報、合約、法規裡的字。不必先背，但看到要認得。"}
];
const TSRC = {t:"TSL 多益語料", b:"BSL 商用", n:"NGSL 核心", s:"NGSL 補充", f:"本站補足"};

/* 名單本身只有 [字, 分數帶, 來源, 級別]，卡片內容一律回 VOCAB 拿 */
const TOEIC = TOEIC7000.words.map(a => ({w:a[0], b:a[1], s:a[2], l:a[3]}));
const TSET = new Set(TOEIC.map(x => x.w));
const TMETA = new Map(TOEIC.map(x => [x.w, x]));
const isToeic = w => TSET.has(String(w.w || w).toLowerCase());

const _tvIdx = {};
function tvocab(lid){
  if(!_tvIdx[lid]) _tvIdx[lid] = new Map((VOCAB[lid] || []).map(e => [e.w, e]));
  return _tvIdx[lid];
}
/* 某一級的多益字，已經接回單字庫的完整條目 */
const _tlist = {};
function toeicOf(lid){
  if(_tlist[lid]) return _tlist[lid];
  const idx = tvocab(lid);
  _tlist[lid] = TOEIC.filter(x => x.l === lid)
    .map(x => { const e = idx.get(x.w); return e ? Object.assign({}, e, {tb:x.b, ts:x.s}) : null; })
    .filter(Boolean);
  return _tlist[lid];
}
const toeicTotal = () => (typeof LEVELS === "undefined" ? 0
  : LEVELS.reduce((n, l) => n + toeicOf(l.id).length, 0));
/* 熟記數要跨三級算：一個字屬於哪一級是單字庫決定的，不是使用者選的 */
const toeicKnown = () => LEVELS.reduce((n, l) =>
  n + toeicOf(l.id).filter(w => S.known[l.id + ":" + w.w]).length, 0);

function migrate9(){
  if(S.tband === undefined)    S.tband = "all";
  if(S.tpage === undefined)    S.tpage = 0;
  if(S.toeicOnly === undefined) S.toeicOnly = false;
  if(S.tnew === undefined)     S.tnew = false;
  if(S.tq === undefined)       S.tq = "";
  save();
}

/* ── 題池：打開「只練多益 7000」之後，所有單字類遊戲都只抽這 7000 個字 ──
   gamePool / exPool 在基底檔裡是 const，改不了，所以由 splice 在那兩支的
   return 上包一層這裡的 hook。臨時的「這一帶練一輪」也走同一條路：
   把焦點集合放進 TFOCUS，不必為每個遊戲各寫一份自訂題目。 */
let TFOCUS = null;
function toeicHook(ws){
  if(TFOCUS) return TFOCUS.filter(w => /^[a-z]{3,12}$/.test(w.w) && w.zh);
  if(!S.toeicOnly) return ws;
  const only = ws.filter(isToeic);
  return only.length >= 8 ? only : ws;      /* 不夠出一場就別把遊戲卡死 */
}
function toeicHookEx(ws){
  if(TFOCUS){
    const set = new Set(TFOCUS.map(w => w.w));
    const hit = ws.filter(w => set.has(w.w));
    if(hit.length >= 3) return hit;
  }
  if(!S.toeicOnly) return ws;
  const only = ws.filter(isToeic);
  return only.length >= 6 ? only : ws;
}
/* 焦點集合只活到下一次換頁 */
const _go9 = go;
go = function(view){ TFOCUS = null; return _go9.apply(this, arguments); };

/* 單字頁的「多益 7000」篩選鈕（splice 會把 filteredWords 也接上） */
const _vocab9 = VIEWS.vocab;
VIEWS.vocab = () => {
  _vocab9();
  const btn = document.getElementById("toeicOnly");
  if(btn) btn.onclick = () => { S.toeicOnly = !S.toeicOnly; S.cardIndex[S.level] = 0; save(); go("vocab"); };
};

/* ══════════════════════════════════════════════════════════
   多益 7000
   ══════════════════════════════════════════════════════════ */
const TPAGE = 60;

VIEWS.toeic = () => {
  const lid = S.level, t = today();
  const all = toeicOf(lid);
  const band = S.tband === "all" ? null : +S.tband;
  let ws = band === null ? all : all.filter(w => w.tb === band);
  if(S.tnew) ws = ws.filter(w => !S.known[lid + ":" + w.w]);
  const q = (S.tq || "").trim().toLowerCase();
  if(q) ws = ws.filter(w => w.w.includes(q) || (w.zh || "").includes(q));

  const due = all.filter(w => { const e = S.srs[lid + ":" + w.w]; return e && e.due <= t; }).length;
  const knownHere = all.filter(w => S.known[lid + ":" + w.w]).length;
  const knownAll = toeicKnown(), tot = toeicTotal();

  const pages = Math.max(1, Math.ceil(ws.length / TPAGE));
  if(S.tpage >= pages) S.tpage = 0;
  const page = ws.slice(S.tpage * TPAGE, S.tpage * TPAGE + TPAGE);

  main.innerHTML = header("TOEIC 7000", "多益必考單字",
    `${TOEIC.length.toLocaleString()} 個字頭，照多益分數帶分成四組。名單是三份公開字表
     （TSL 多益語料 ${TOEIC7000.src.tsl}、BSL 商用 ${TOEIC7000.src.bsl}、NGSL 核心
     ${TOEIC7000.src.ngsl}）的聯集，不足 7000 的部分用本站單字庫裡的高頻字補足。
     這 7000 個字就是單字庫裡的字，音標、例句、熟記與複習狀態和單字頁完全共用。`, true) + `

    <div class="statrow">
      <div class="stat"><div class="k">${esc(lv().zh)}的多益字</div><div class="v">${all.length.toLocaleString()}</div></div>
      <div class="stat"><div class="k">本級已熟記</div><div class="v">${knownHere.toLocaleString()}</div></div>
      <div class="stat ${due ? "hot" : ""}"><div class="k">今天到期</div><div class="v">${due}</div></div>
      <div class="stat"><div class="k">7000 總進度</div><div class="v">${knownAll.toLocaleString()} / ${tot.toLocaleString()}</div></div>
    </div>

    <div class="tbandgrid">${TBANDS.map(b => {
      const set = all.filter(w => w.tb === b.b);
      const kn = set.filter(w => S.known[lid + ":" + w.w]).length;
      const pct = set.length ? Math.round(kn / set.length * 100) : 0;
      return `<button class="acard tbandcard" data-tband="${b.b}" aria-pressed="${String(S.tband) === String(b.b)}">
        <span class="row" style="gap:7px">
          <span class="chip lvl">${b.s}</span>
          <span class="faint mono" style="font-size:10.5px">${set.length.toLocaleString()} 字</span>
        </span>
        <b>${esc(b.n)}</b>
        <span class="zh">${esc(b.d)}</span>
        <span class="packbar"><i style="width:${pct}%"></i></span>
        <span class="best">熟記 ${kn} / ${set.length}</span>
      </button>`;
    }).join("")}</div>

    <section class="card" style="margin-top:16px">
      <div class="between">
        <span class="row" style="gap:8px;flex-wrap:wrap">
          <button class="chip-btn" data-tband="all" aria-pressed="${S.tband === "all"}">全部 <span class="mono">${all.length.toLocaleString()}</span></button>
          ${TBANDS.map(b => `<button class="chip-btn" data-tband="${b.b}" aria-pressed="${String(S.tband) === String(b.b)}">
            ${b.s} <span class="mono">${all.filter(w => w.tb === b.b).length.toLocaleString()}</span></button>`).join("")}
          <button class="chip-btn" id="tNew" aria-pressed="${!!S.tnew}">只看未熟記</button>
        </span>
        <span class="row" style="gap:8px">
          <input class="tsearch" id="tQ" type="search" placeholder="找字或中譯" value="${esc(S.tq || "")}">
        </span>
      </div>
      <div class="row" style="gap:8px;margin-top:12px;flex-wrap:wrap">
        <button class="btn sm" id="tRush">詞義速選</button>
        <button class="btn line sm" id="tMatch">單字配對</button>
        <button class="btn line sm" id="tSpell">拼字挑戰</button>
        <button class="btn line sm" id="tCloze">克漏字</button>
        <button class="btn line sm" id="tDict">聽力聽打</button>
        <button class="btn line sm" id="tTrans">中翻英</button>
        <span class="chdiv"></span>
        <button class="btn line sm" id="tSrs">排 20 個進複習</button>
        <button class="chip-btn" id="tOnly" aria-pressed="${!!S.toeicOnly}">全站只練多益 7000</button>
      </div>
      <p class="faint" style="font-size:12px;margin:10px 0 0">
        ${S.toeicOnly
          ? "已開啟：單字頁與所有單字類遊戲的題目都只從多益 7000 抽。"
          : "上面六個按鈕只影響這一場練習；要讓遊戲頁與單字頁也只出多益的字，按「全站只練多益 7000」。"}
      </p>
    </section>

    <div class="between" style="margin-top:14px">
      <span class="faint mono" style="font-size:11.5px">${ws.length.toLocaleString()} 字 · 第 ${S.tpage + 1} / ${pages} 頁</span>
      <span class="row" style="gap:8px">
        <button class="btn line sm" id="tPrev" ${S.tpage <= 0 ? "disabled" : ""}>← 上一頁</button>
        <button class="btn line sm" id="tNext" ${S.tpage >= pages - 1 ? "disabled" : ""}>下一頁 →</button>
      </span>
    </div>

    <div class="plist">${page.length ? page.map(w => {
      const key = lid + ":" + w.w, e = S.srs[key];
      const state = S.known[key] ? "熟記" : (!e ? "" : (e.due <= t ? "今天到期" : "第 " + e.box + " 盒 · " + e.due));
      return `<div class="prow">
        <div class="pmain">
          <div class="row" style="gap:8px;align-items:baseline;flex-wrap:wrap">
            <b>${esc(w.w)}</b>
            <span class="mono faint" style="font-size:11.5px">${esc(w.ipa || "")}</span>
            ${w.pos ? `<span class="chip">${esc(w.pos)}</span>` : ""}
            <span class="chip lvl">${TBANDS[w.tb].s}</span>
            ${w.ts.split("").map(c => TSRC[c] ? `<span class="pill mini">${esc(TSRC[c])}</span>` : "").join("")}
            ${state ? `<span class="mono faint" style="font-size:10.5px">${esc(state)}</span>` : ""}
          </div>
          <div class="pzh">${esc(w.zh)}</div>
          ${w.en ? `<div class="pex"><span class="en">${markup(w.en)}</span>
            <span class="zh">${esc(w.ez || "")}</span></div>`
                 : w.d ? `<div class="pex"><span class="en">${esc(w.d)}</span></div>` : ""}
        </div>
        <div class="pside">
          ${speakBtns(w.w, {small:1})}
          <button class="btn line sm" data-tknow="${esc(w.w)}">${S.known[key] ? "取消熟記" : "熟記"}</button>
          <button class="btn line sm" data-tadd="${esc(w.w)}">${e ? "重排" : "排複習"}</button>
        </div>
      </div>`;
    }).join("") : `<section class="card"><p class="muted">這個條件下沒有字，換一個分數帶或清掉搜尋。</p></section>`}</div>

    <section class="card" style="margin-top:18px">
      <p class="eyebrow">Sources</p>
      <h2 style="margin-top:2px">這 7000 個字是怎麼來的</h2>
      <p class="sub" style="font-size:13px;margin-top:8px">
        坊間的「多益必考單字 7000」是書名，沒有公開字表可以照抄。這裡改用三份研究者做的、
        授權開放的字表當骨架：<b>TSL</b>（TOEIC Service List，直接從多益語料庫做出來）、
        <b>BSL</b>（Business Service List，商用英文）、<b>NGSL</b>（New General Service List，
        一般英文最高頻的核心）。TSL 加 NGSL 對多益語料的覆蓋率約 99%。
        三份的聯集扣掉 the / of / to 這種沒人會拿來背的功能詞之後是 5,101 個字，
        剩下的 1,899 個從本站單字庫補：有 CEFR 分級或考試標籤、詞頻夠前面、
        而且不是聯集裡任何一個字的變化形 —— 所以 7000 是 7000 個字頭，不是把
        work / works / worked / working 算成四個。
      </p>
      <p class="faint" style="font-size:12px;margin-top:10px">
        字表版權：The New General Service List / TOEIC Service List / Business Service List
        by Browne, C., Culligan, B., &amp; Phillips, J. — CC BY-SA 4.0。
      </p>
    </section>`;

  wireLevels();
  main.querySelectorAll("[data-tband]").forEach(b => b.onclick = () => {
    S.tband = b.dataset.tband; S.tpage = 0; save(); go("toeic");
  });
  document.getElementById("tNew").onclick = () => { S.tnew = !S.tnew; S.tpage = 0; save(); go("toeic"); };
  document.getElementById("tPrev").onclick = () => { if(S.tpage > 0){ S.tpage--; save(); go("toeic"); } };
  document.getElementById("tNext").onclick = () => { if(S.tpage < pages - 1){ S.tpage++; save(); go("toeic"); } };
  const qbox = document.getElementById("tQ");
  let qtimer;
  qbox.oninput = () => {
    clearTimeout(qtimer);
    qtimer = setTimeout(() => { S.tq = qbox.value; S.tpage = 0; save(); go("toeic"); const b = document.getElementById("tQ"); if(b){ b.focus(); b.setSelectionRange(b.value.length, b.value.length); } }, 320);
  };

  main.querySelectorAll("[data-tknow]").forEach(b => b.onclick = () => {
    const key = lid + ":" + b.dataset.tknow;
    if(S.known[key]){ delete S.known[key]; save(); b.textContent = "熟記"; toast("已取消熟記"); }
    else { S.known[key] = 1; save(); addXp(2); b.textContent = "取消熟記"; toast("熟記 +2 XP"); }
  });
  main.querySelectorAll("[data-tadd]").forEach(b => b.onclick = () => {
    S.srs[lid + ":" + b.dataset.tadd] = {box:0, due:today(), c:0, w:0};
    save();
    b.textContent = "重排";
    toast(b.dataset.tadd + " 已排進今天的複習");
  });

  /* 練習：把目前的篩選結果當成焦點集合丟給既有的遊戲 */
  const focus = () => (S.tnew || q ? ws : (band === null ? all : all.filter(w => w.tb === band)));
  const play = (id, need, label) => {
    const set = focus();
    if(set.length < need){ toast("這個範圍的字太少，換個分數帶再試"); return; }
    TFOCUS = set;
    openCustom(id, [], label, "toeic");
    TFOCUS = null;
  };
  /* 例句類的三關要先確定有例句可用，不然開進去是空的 */
  const playEx = (id, need, label, filt) => {
    const set = focus().filter(filt);
    if(set.length < need){ toast("這個範圍有例句的字不夠，換個分數帶再試"); return; }
    TFOCUS = focus();
    openCustom(id, [], label, "toeic");
    TFOCUS = null;
  };
  const bandName = () => S.tband === "all" ? "多益 7000" : ("多益 " + TBANDS[+S.tband].s + " 分帶");
  document.getElementById("tRush").onclick  = () => play("rush", 8, bandName());
  document.getElementById("tMatch").onclick = () => play("match", 8, bandName());
  document.getElementById("tSpell").onclick = () => play("spell", 8, bandName());
  document.getElementById("tCloze").onclick = () => playEx("cloze", 3, bandName() + "：把字填回例句", w => w.en && clozeIdx(w) >= 0);
  document.getElementById("tDict").onclick  = () => playEx("dictate", 3, bandName() + "：聽打例句", w => w.en);
  document.getElementById("tTrans").onclick = () => playEx("trans", 3, bandName() + "：把例句寫回英文", w => w.en && w.ez && w.es !== "m");

  document.getElementById("tSrs").onclick = () => {
    const set = focus().filter(w => !S.srs[lid + ":" + w.w] && !S.known[lid + ":" + w.w]).slice(0, 20);
    if(!set.length){ toast("這個範圍的字都已經排過了"); return; }
    set.forEach(w => S.srs[lid + ":" + w.w] = {box:0, due:today(), c:0, w:0});
    save();
    toast(set.length + " 個字已排進今天的複習");
    go("toeic");
  };
  document.getElementById("tOnly").onclick = () => {
    S.toeicOnly = !S.toeicOnly; save();
    toast(S.toeicOnly ? "單字頁與遊戲題目已鎖定多益 7000" : "已解除，恢復整個練習範圍");
    go("toeic");
  };
};

/* 遊戲說明頁：把「只練多益 7000」這個開關也講一次，
   否則玩家會以為遊戲永遠只從練習範圍抽。 */
const _games9 = VIEWS.games;
VIEWS.games = () => {
  _games9();
  const key = main.querySelector(".bandkey") || main.querySelector(".card");
  if(!key) return;
  const p = document.createElement("p");
  p.className = "faint";
  p.style.cssText = "font-size:12.5px;margin:12px 0 0";
  p.innerHTML = S.toeicOnly
    ? `目前<b>只練多益 7000</b>：單字類遊戲的題目只會從多益名單抽（本級 ${toeicOf(S.level).length.toLocaleString()} 字）。到「多益 7000」頁可以關掉。`
    : `想把題目縮到多益範圍，到<b>多益 7000</b>頁按「全站只練多益 7000」。`;
  key.appendChild(p);
};

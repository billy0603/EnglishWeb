/* ══════════════════════════════════════════════════════════
   附加模組 v15：討論題目

   資料由 splice 注入：DISCUSS

   為什麼補這一塊：現有的模組都在練「聽得懂、看得懂、寫得出來」，
   唯獨沒有練「講得出自己的看法」。台灣學習者最常見的狀況不是
   單字不夠，是題目一出來腦子一片空白 —— 中文都要想一下，何況英文。

   所以每一題給的不只是題目：
     · 背景三句話（先有事實才有立場）
     · 五個引導問題（從自身經驗問起，不是一開始就要你下結論）
     · 正反各三個論點（不是要你照抄，是讓你知道爭點在哪）
     · 四個表達立場的句型（英語討論的禮貌結構：先接住再反駁）
     · 六個關鍵字彙（可以直接排進複習）

   還有一個五分鐘計時器 —— 限時才逼得出話來。
   ══════════════════════════════════════════════════════════ */

const DTAGS = (() => {
  const n = {};
  DISCUSS.forEach(d => (d.tags || []).forEach(t => n[t] = (n[t] || 0) + 1));
  return Object.keys(n).sort((a, b) => n[b] - n[a]);
})();
const DIDX = new Map(DISCUSS.map(d => [d.id, d]));

/* 字彙接回單字庫拿音標與例句；查不到就只顯示中譯 */
const _dvIdx = {};
function dvocab(lid){
  if(!_dvIdx[lid]) _dvIdx[lid] = new Map((VOCAB[lid] || []).map(e => [e.w, e]));
  return _dvIdx[lid];
}
function dLookup(word){
  const w = String(word).toLowerCase();
  for(const l of (typeof LEVELS === "undefined" ? ["L1", "L2", "L3"] : LEVELS.map(x => x.id))){
    const e = dvocab(l).get(w);
    if(e) return {l, e};
  }
  return null;
}
const dKey = word => { const h = dLookup(word); return (h ? h.l : S.level) + ":" + word; };

function migrate15(){
  if(S.dtag === undefined)  S.dtag = "all";
  if(S.dopen === undefined) S.dopen = null;
  save();
}

/* ── 列表 ───────────────────────────────────────────────── */
VIEWS.discuss = () => {
  const list = S.dtag === "all" ? DISCUSS : DISCUSS.filter(d => (d.tags || []).indexOf(S.dtag) >= 0);
  const done = DISCUSS.filter(d => S.read && S.read["dq:" + d.id]).length;

  main.innerHTML = header("Discussion", "討論題目",
    `${DISCUSS.length} 個題目。這一頁練的不是聽懂或看懂，是<b>講得出自己的看法</b> ——
     題目一出來腦子空白，多半不是單字不夠，是沒想過。
     每題都附背景、引導問題、正反論點與表達立場的句型；先照著問題講，
     再試著五分鐘不停地說。`, false) + `

    <div class="statrow">
      <div class="stat"><div class="k">題目</div><div class="v">${DISCUSS.length}</div></div>
      <div class="stat"><div class="k">已練過</div><div class="v">${done}</div></div>
      <div class="stat"><div class="k">引導問題</div><div class="v">${DISCUSS.reduce((n, d) => n + d.ask.length, 0)}</div></div>
      <div class="stat"><div class="k">關鍵字彙</div><div class="v">${DISCUSS.reduce((n, d) => n + d.words.length, 0)}</div></div>
    </div>

    <div class="chips" style="margin-top:16px">
      ${["all"].concat(DTAGS).map(t => `<button class="chip-btn" aria-pressed="${S.dtag === t}" data-dtag="${esc(t)}">
        ${t === "all" ? "全部" : esc(t)}</button>`).join("")}
      <span class="chdiv"></span>
      <button class="chip-btn" id="dRand">隨機抽一題</button>
    </div>

    <div class="artgrid" style="margin-top:16px">${list.map(d => `
      <button class="acard dcard" data-dq="${d.id}">
        <span class="row" style="gap:7px">
          <span class="chip lvl">${esc(d.lv)}</span>
          <span class="faint mono" style="font-size:10.5px">${d.ask.length} 個問題${S.read && S.read["dq:" + d.id] ? " · 練過" : ""}</span>
        </span>
        <b>${esc(d.n)}</b>
        <span class="zh">${esc(d.zh)}</span>
        <span class="best">${(d.tags || []).map(t => "· " + esc(t)).join(" ")}</span>
      </button>`).join("")}</div>`;

  main.querySelectorAll("[data-dtag]").forEach(b => b.onclick = () => { S.dtag = b.dataset.dtag; save(); go("discuss"); });
  main.querySelectorAll("[data-dq]").forEach(b => b.onclick = () => openDiscuss(b.dataset.dq));
  document.getElementById("dRand").onclick = () => openDiscuss(pick(DISCUSS, 1)[0].id);
};

/* ── 單題 ───────────────────────────────────────────────── */
let dTimer = null;
function openDiscuss(id){
  const d = DIDX.get(id);
  if(!d) return go("discuss");
  stopDTimer();
  S.read = S.read || {};
  S.read["dq:" + d.id] = {at:today()};
  save();

  const t = today();
  main.innerHTML = `
    <div class="topbar"><div>
      <p class="eyebrow">${esc(d.en)} · ${esc(d.lv)}</p>
      <h1>${esc(d.n)}</h1>
      <p class="sub">${esc(d.zh)}</p>
    </div><button class="btn line" id="backD">← 回題目列表</button></div>

    <section class="card dq">
      <p class="eyebrow">The question</p>
      <div class="dqtext">${esc(d.q)}${speakBtns(d.q, {small:1})}</div>
      <div class="dqzh">${esc(d.zh)}</div>
      <div class="row" style="gap:8px;margin-top:14px;flex-wrap:wrap">
        <button class="btn sm" id="dStart">開始五分鐘</button>
        <span class="pill mono" id="dClock">05:00</span>
        ${TTS.ok ? `<button class="btn line sm" id="dReadAsk">朗讀五個問題</button>` : ""}
        <button class="btn line sm" id="dSrs">字彙排進複習</button>
      </div>
    </section>

    <section class="card" style="margin-top:14px">
      <h2>背景</h2>
      <div class="dlines">${d.brief.map(x => `<div class="dline">
        <div class="en">${esc(x.en)}${speakBtns(x.en, {small:1})}</div>
        <div class="zh">${esc(x.zh)}</div></div>`).join("")}</div>
    </section>

    <section class="card" style="margin-top:14px">
      <h2>先回答這五題</h2>
      <p class="sub" style="font-size:13px;margin-top:6px">
        從自己的經驗開始講，不要一開始就下結論 —— 那是英語討論的順序。</p>
      <ol class="dask">${d.ask.map(x => `<li>
        <div class="en">${esc(x.en)}${speakBtns(x.en, {small:1})}</div>
        <div class="zh">${esc(x.zh)}</div></li>`).join("")}</ol>
    </section>

    <div class="twocol" style="margin-top:14px">
      <section class="card">
        <h2>支持的說法</h2>
        <ul class="dside pro">${d.pro.map(x => `<li>
          <span class="en">${esc(x.en)}</span><span class="zh">${esc(x.zh)}</span></li>`).join("")}</ul>
      </section>
      <section class="card">
        <h2>反對的說法</h2>
        <ul class="dside con">${d.con.map(x => `<li>
          <span class="en">${esc(x.en)}</span><span class="zh">${esc(x.zh)}</span></li>`).join("")}</ul>
      </section>
    </div>

    <section class="card" style="margin-top:14px">
      <h2>表達立場的句型</h2>
      <p class="sub" style="font-size:13px;margin-top:6px">
        英語討論的禮貌是<b>先接住對方再反駁</b>。直接說 That's wrong 不是直率，是失禮。</p>
      <div class="plist">${d.useful.map(x => `<div class="prow">
        <div class="pmain">
          <div class="row" style="gap:8px;align-items:baseline">
            <b>${esc(x.en)}</b>${speakBtns(x.en, {small:1})}
          </div>
          <div class="pzh">${esc(x.zh)}</div>
          <div class="pnote">${esc(x.note)}</div>
        </div></div>`).join("")}</div>
    </section>

    <section class="card" style="margin-top:14px">
      <h2>關鍵字彙</h2>
      <div class="plist">${d.words.map(x => {
        const hit = dLookup(x.w);
        const e = hit && hit.e;
        const key = dKey(x.w);
        const sr = S.srs[key];
        const state = S.known[key] ? "熟記" : (!sr ? "" : (sr.due <= t ? "今天到期" : "第 " + sr.box + " 盒"));
        return `<div class="prow">
          <div class="pmain">
            <div class="row" style="gap:8px;align-items:baseline;flex-wrap:wrap">
              <b>${esc(x.w)}</b>
              ${e && e.ipa ? `<span class="mono faint" style="font-size:11.5px">${esc(e.ipa)}</span>` : ""}
              ${e && e.pos ? `<span class="chip">${esc(e.pos)}</span>` : ""}
              ${state ? `<span class="mono faint" style="font-size:10.5px">${esc(state)}</span>` : ""}
              ${!hit ? `<span class="mono faint" style="font-size:10.5px">不在單字庫</span>` : ""}
            </div>
            <div class="pzh">${esc(x.zh)}</div>
            ${e && e.en ? `<div class="pex"><span class="en">${markup(e.en)}</span>
              <span class="zh">${esc(e.ez || "")}</span></div>` : ""}
          </div>
          <div class="pside">
            ${speakBtns(x.w, {small:1})}
            <button class="btn line sm" data-dadd="${esc(x.w)}">${sr ? "重排" : "排複習"}</button>
          </div>
        </div>`;
      }).join("")}</div>
    </section>`;

  document.getElementById("backD").onclick = () => go("discuss");
  main.querySelectorAll("[data-dadd]").forEach(b => b.onclick = () => {
    S.srs[dKey(b.dataset.dadd)] = {box:0, due:today(), c:0, w:0};
    save();
    b.textContent = "重排";
    toast(b.dataset.dadd + " 已排進今天的複習");
  });
  document.getElementById("dSrs").onclick = () => {
    let n = 0;
    d.words.forEach(x => { const k = dKey(x.w); if(!S.srs[k]){ S.srs[k] = {box:0, due:today(), c:0, w:0}; n++; } });
    save();
    toast(n ? n + " 個字已排進複習" : "這一題的字都已經排過了");
    openDiscuss(id);
  };
  const rd = document.getElementById("dReadAsk");
  if(rd) rd.onclick = () => speakList(d.ask.map(x => x.en));
  document.getElementById("dStart").onclick = startDTimer;
  window.scrollTo({top:0});
}

/* ── 五分鐘計時 ─────────────────────────────────────────
   不是為了考你，是因為「講滿五分鐘」這個限制本身會逼出話來。
   時間到只提示一次，不打斷。 */
function stopDTimer(){ if(dTimer){ clearInterval(dTimer); dTimer = null; } }
function startDTimer(){
  const el = document.getElementById("dClock");
  const btn = document.getElementById("dStart");
  if(!el || !btn) return;
  if(dTimer){ stopDTimer(); btn.textContent = "開始五分鐘"; el.classList.remove("hot"); return; }
  let left = 300;
  btn.textContent = "停止";
  el.classList.add("hot");
  const paint = () => {
    const m = Math.floor(left / 60), s = left % 60;
    el.textContent = m + ":" + (s < 10 ? "0" : "") + s;
  };
  paint();
  dTimer = setInterval(() => {
    left--;
    if(left <= 0){
      stopDTimer();
      el.textContent = "0:00";
      el.classList.remove("hot");
      btn.textContent = "再來一次";
      toast("五分鐘到了。講不滿沒關係，下次多撐三十秒就是進步。");
      return;
    }
    paint();
  }, 1000);
}
/* 換頁時把計時停掉，否則會在背景一直跑 */
const _goD = go;
go = function(view){ stopDTimer(); return _goD.apply(this, arguments); };

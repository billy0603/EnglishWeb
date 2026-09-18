/* ══════════════════════════════════════════════════════════
   附加模組 v10：單字圖示

   資料由 splice 注入：WORDPICS（見 data/build-emoji.mjs 的說明）

   905 個具體的字各配一個 emoji。為什麼是 emoji：單檔版要能離線
   雙擊就開，打包圖片會讓 6.7 MB 變成幾十 MB；連外抓圖又會讓第三方
   知道你查了哪個字。emoji 是 0 KB、系統本來就有。

   只有具體的字有圖。efficiency、comply、allocate 畫不出來，
   硬配一個圖示只會誤導，所以留白 —— 有圖的字大約是單字庫的 3.5%，
   但集中在初級（L1 有 532 個），那正是圖像記憶最有用的地方。

   圖示出現在：單字卡正面、單字清單、多益 7000 的列表、複習卡，
   再加一個「看圖記憶」的新遊戲。
   ══════════════════════════════════════════════════════════ */

const PICS = WORDPICS.pics;
/* 同源字：photographer 沒有自己的圖，借 photograph 的 📷。
   借來的圖會標出來源，不會假裝是自己的。 */
const PICD = WORDPICS.derived || {};
const norm = w => String((w && w.w) || w || "").toLowerCase();
const picOf = w => { const k = norm(w); return PICS[k] || PICS[PICD[k]] || ""; };
const picBase = w => { const k = norm(w); return PICS[k] ? "" : (PICD[k] || ""); };
const hasPic = w => !!picOf(w);
const PICN = Object.keys(PICS).length;
const PICND = Object.keys(PICD).length;

/* 圖示是裝飾，不是內容：螢幕閱讀器唸出「披薩 pizza」只是重複，
   所以一律 aria-hidden。要放大就換 class。 */
function picTag(w, cls){
  const p = picOf(w);
  if(!p) return "";
  const from = picBase(w);
  return `<span class="wpic ${cls || ""}${from ? " lent" : ""}" aria-hidden="true"`
    + (from ? ` title="圖示借自同源字 ${esc(from)}"` : "") + `>${p}</span>`;
}
/* 卡片正面：借來的圖要說清楚是借誰的 */
function picBlock(w){
  const p = picOf(w);
  if(!p) return "";
  const from = picBase(w);
  return `<div class="cardpicwrap"><div class="cardpic${from ? " lent" : ""}" aria-hidden="true">${p}</div>`
    + (from ? `<div class="cardpicfrom">圖示借自同源字 <b>${esc(from)}</b></div>` : "")
    + `</div>`;
}

function migrate10(){
  if(S.picOnly === undefined) S.picOnly = false;
  save();
}

/* ── 單字頁：多一個「有圖」篩選鈕 ───────────────────────── */
const _vocab10 = VIEWS.vocab;
VIEWS.vocab = () => {
  _vocab10();
  const btn = document.getElementById("picOnly");
  if(btn) btn.onclick = () => { S.picOnly = !S.picOnly; S.cardIndex[S.level] = 0; save(); go("vocab"); };
};

/* ── 多益 7000 的列表也帶上圖示 ─────────────────────────── */
if(typeof VIEWS.toeic === "function"){
  const _toeic10 = VIEWS.toeic;
  VIEWS.toeic = () => {
    _toeic10();
    main.querySelectorAll(".prow .pmain > .row > b").forEach(b => {
      const p = picOf(b.textContent);
      if(!p || b.previousElementSibling) return;
      b.insertAdjacentHTML("beforebegin", `<span class="wpic sm" aria-hidden="true">${p}</span>`);
    });
  };
}

/* ══════════════════════════════════════════════════════════
   看圖記憶：給圖選字
   ── 干擾項的規則和別關不一樣：不能只看中譯不同，圖也要不同。
      📦 同時是 box / cargo / package / parcel / shipment，四個選項
      如果都配 📦，那題就沒有答案可言。
   ══════════════════════════════════════════════════════════ */
function picPool(){
  const seen = new Set(), out = [];
  for(const w of gamePool()){
    /* 出題只用直接對照的圖。借來的圖拿來當答案不公平：
       📷 的正解到底是 photograph 還是 photographer？ */
    const p = PICS[w.w];
    if(!p || seen.has(p)) continue;      /* 一個圖示只留一個字 */
    seen.add(p);
    out.push(Object.assign({}, w, {pic:p}));
  }
  return out;
}

function playPic(stage, custom){
  const bank = (custom && custom.length ? custom : picPool());
  if(bank.length < 4){
    stage.innerHTML = `<section class="card"><p class="muted">
      這個程度有圖示的字不足四個，換個程度試試。</p></section>`;
    return;
  }
  const set = pick(bank, Math.min(10, bank.length));
  let i = 0, sc = 0, right = 0;

  stage.innerHTML = `
    <div class="hud">
      <span class="chip">第 <b id="pi">1</b> / ${set.length} 題</span>
      <span class="chip">得分 <b id="psc">0</b></span>
      <span class="pill">可以按 A–D 作答</span>
    </div>
    <section class="card" id="qcard"></section>`;

  function render(){
    const it = set[i];
    document.getElementById("pi").textContent = i + 1;
    /* 干擾項要「圖不同、字不同、中譯不同」——📦 同時是 box / cargo /
       package / parcel / shipment，四個選項都配 📦 那題就沒有答案 */
    const others = bank.filter(x => x.w !== it.w && x.zh !== it.zh && x.pic !== it.pic);
    const opts = shuffle([{ref:it, ok:1}].concat(pick(others, 3).map(o => ({ref:o, ok:0}))));

    document.getElementById("qcard").innerHTML = `
      <div class="between">
        <span class="pill on">這張圖是哪個字</span>
        <span class="pill">${esc(lv().zh)}</span>
      </div>
      <div class="picbig" aria-hidden="true">${it.pic}</div>
      <div class="opts" id="popts">${opts.map((o, n) =>
        `<button class="opt" data-n="${n}"><span class="key">${"ABCD"[n]}</span>${esc(o.ref.w)}</button>`).join("")}</div>
      <div class="why hidden" id="pwhy"></div>`;

    const box = document.getElementById("popts");
    box.onclick = e => {
      const b = e.target.closest("button[data-n]");
      if(!b || b.disabled) return;
      const o = opts[+b.dataset.n];
      box.querySelectorAll("button").forEach((btn, n) => {
        btn.disabled = true;
        if(opts[n].ok) btn.classList.add("right");
      });
      if(!o.ok) b.classList.add("wrong");
      score("vocab", !!o.ok);
      srsAnswer(it.w, !!o.ok, "看圖記憶");
      if(o.ok){ right++; sc += 10; document.getElementById("psc").textContent = sc; }
      const why = document.getElementById("pwhy");
      why.innerHTML = `
        <b>${o.ok ? "正確，＋10 分。" : it.pic + " 是 " + esc(it.w) + "。"}</b>
        ${!o.ok ? `你選的 <b>${esc(o.ref.w)}</b> 是 ${o.ref.pic}。` : ""}
        <div class="ex" style="margin-top:10px">
          <div class="en">${esc(it.w)} <span class="mono faint">${esc(it.ipa || "")}</span>
            ${speakBtns(it.w, {small:1})}</div>
          <div class="zh">${esc(it.zh)}</div>
          ${it.en ? `<div class="note">${esc(it.en)}</div>` : ""}
        </div>`;
      why.classList.remove("hidden");
      const nb = document.createElement("button");
      nb.className = "btn"; nb.style.marginTop = "14px";
      nb.textContent = i === set.length - 1 ? "看成績 →" : "下一題 →";
      why.after(nb);
      nb.onclick = () => {
        i++;
        if(i >= set.length) finish(stage, "pic", sc, set.length * 10,
          `答對 ${right} / ${set.length} 題。圖像記憶的重點不是看圖猜字，
           是下次看到那個字時腦子裡先浮出畫面；答錯的字已經排進複習。`);
        else render();
      };
    };
  }
  render();
}

GAMES.push({
  id:"pic", name:"看圖記憶", en:"Picture Recall",
  desc:"看一張圖選出對應的英文字，練的是「字→畫面」那條連結。",
  skill:"vocab",
  glyph:'<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.6"/>'
        + '<path d="M3 17l5-5 3.5 3.5L15 12l6 5"/>'
});
GAMEFN.pic = playPic;

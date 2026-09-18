/* ══════════════════════════════════════════════════════════
   附加模組 v5
   ── 主題單字包（12 包 144 字，可整包排複習、可直接出題）
   ── 字根字首（24 字根 / 18 字首 / 12 字尾，含拆字說明）
   ── 三個新遊戲：主題速測、字根拆解、對話排序
   資料由 splice 注入：WORDPACKS / ROOTS
   單字包與字根的字和既有的 SRS 共用同一套盒子，所以練到就會排進複習。
   ══════════════════════════════════════════════════════════ */

const PACK_ALL = WORDPACKS.flatMap(p => p.words.map(w => Object.assign({}, w, {pk:p.id})));
const PACKIDX  = new Map(WORDPACKS.map(p => [p.id, p]));
const PWIDX    = new Map(PACK_ALL.map(w => [w.w, w]));
const RGROUP = [
  {k:"root",   n:"字根", en:"Roots",    d:"字的核心意思。認得 spect 是「看」，inspect / prospect / retrospect 就不必分開背。"},
  {k:"prefix", n:"字首", en:"Prefixes", d:"掛在前面改方向或極性：re- 往回、un- 否定、over- 過度。"},
  {k:"suffix", n:"字尾", en:"Suffixes", d:"多半決定詞性：-tion 名詞、-ify 動詞、-ous 形容詞。"}
];
const ROOTWORDS = ROOTS.root.flatMap(r => r.words.map(w => Object.assign({}, w, {ra:r.a, rzh:r.zh})));

function migrate5(){
  if(!S.rtab)  S.rtab  = "root";
  if(!S.ptag)  S.ptag  = "all";
  save();
}

/* 錯題本裡的單字包生字原本會顯示「不在單字庫」，補上自己的釋義 */
const _wrongRows5 = wrongRows;
wrongRows = function(){
  return _wrongRows5().map(r => {
    if(r.info && r.info.zh === "（不在單字庫）"){
      const p = PWIDX.get(r.w);
      if(p) r.info = {w:p.w, zh:p.zh, ipa:p.ipa || "", c:""};
    }
    return r;
  });
};

/* 一包的進度：熟記幾個、幾個到期 */
/* 包裡的字帶著自己的級別（w.l）時就用它當盒子的前綴。
   手寫的那 12 包沒有 l，照舊跟著目前選的程度走。 */
const pkLv = w => (w && w.l) || S.level;
function packStat(p){
  const t = today();
  let known = 0, due = 0, tracked = 0;
  p.words.forEach(w => {
    const e = srsOf(w.w, pkLv(w));
    if(e){ tracked++; if(e.due <= t) due++; }
    if(S.known[srsKey(w.w, pkLv(w))]) known++;
  });
  return {known, due, tracked, tot:p.words.length,
          pct: p.words.length ? Math.round(known / p.words.length * 100) : 0};
}
/* 包一多，標籤就會有三十幾個，一整排看不完。只把「至少三包共用」的
   標籤做成篩選鈕 —— 那才是分得動的大類；細標籤仍然顯示在卡片上，
   而且點大類時照樣比對全部標籤，不會漏掉。 */
const packTags = () => {
  const n = {};
  WORDPACKS.forEach(p => (p.tags || []).forEach(t => n[t] = (n[t] || 0) + 1));
  return Object.keys(n).filter(t => n[t] >= 3).sort((a, b) => n[b] - n[a]);
};
/* 例句裡找得到這個字才出得成克漏字 */
const packClozable = ws => ws.filter(w => /^[A-Za-z][A-Za-z-]*$/.test(w.w) && w.en && clozeIdx(w) >= 0);

/* ══════════════════════════════════════════════════════════
   主題單字包
   ══════════════════════════════════════════════════════════ */
VIEWS.packs = () => {
  const t = today();
  const tracked = PACK_ALL.filter(w => srsOf(w.w, pkLv(w))).length;
  const due = PACK_ALL.filter(w => { const e = srsOf(w.w, pkLv(w)); return e && e.due <= t; }).length;
  const known = PACK_ALL.filter(w => S.known[srsKey(w.w, pkLv(w))]).length;
  const tags = packTags();
  const list = S.ptag === "all" ? WORDPACKS : WORDPACKS.filter(p => (p.tags || []).indexOf(S.ptag) >= 0);

  main.innerHTML = header("Word Packs", "主題單字包",
    `${WORDPACKS.length} 個主題、${PACK_ALL.length} 個字。單字庫是照程度分的，這裡是照場合分的：
     下週要開會、下個月要出國、這學期要寫論文，先把對應的那一包吃掉。
     每個字都有音標、例句與用法提醒，可以整包排進複習。`, false) + `

    <div class="statrow">
      <div class="stat"><div class="k">主題</div><div class="v">${WORDPACKS.length}</div></div>
      <div class="stat"><div class="k">已排複習</div><div class="v">${tracked}</div></div>
      <div class="stat ${due ? "hot" : ""}"><div class="k">今天到期</div><div class="v">${due}</div></div>
      <div class="stat"><div class="k">已熟記</div><div class="v">${known} / ${PACK_ALL.length}</div></div>
    </div>

    <div class="chips" style="margin-top:16px">
      ${["all"].concat(tags).map(x => `<button class="chip-btn" aria-pressed="${S.ptag === x}" data-ptag="${esc(x)}">
        ${x === "all" ? "全部主題" : esc(x)}</button>`).join("")}
      <span class="chdiv"></span>
      <button class="chip-btn" id="pkMix">跨主題速測 12 題</button>
    </div>

    <div class="artgrid" style="margin-top:16px">${list.map(p => {
      const s = packStat(p);
      return `<button class="acard packcard" data-pack="${p.id}">
        <span class="row" style="gap:7px">
          <span class="chip lvl">${esc(p.lv)}</span>
          <span class="faint mono" style="font-size:10.5px">${p.words.length} 字${s.due ? " · 今天到期 " + s.due : ""}</span>
        </span>
        <b>${esc(p.n)}</b>
        <span class="zh">${esc(p.d)}</span>
        <span class="packbar"><i style="width:${s.pct}%"></i></span>
        <span class="best">熟記 ${s.known} / ${s.tot}　${(p.tags || []).map(x => "· " + esc(x)).join(" ")}</span>
      </button>`;
    }).join("")}</div>`;

  main.querySelectorAll("[data-ptag]").forEach(b => b.onclick = () => { S.ptag = b.dataset.ptag; save(); go("packs"); });
  main.querySelectorAll("[data-pack]").forEach(b => b.onclick = () => openPack(b.dataset.pack));
  document.getElementById("pkMix").onclick = () =>
    openCustom("packq", pick(PACK_ALL, 12), "題目跨所有主題抽", "packs");
};

function openPack(id){
  const p = PACKIDX.get(id);
  if(!p) return go("packs");
  const s = packStat(p), t = today();

  main.innerHTML = `
    <div class="topbar"><div>
      <p class="eyebrow">${esc(p.en)} · ${esc(p.lv)}</p>
      <h1>${esc(p.n)}</h1>
      <p class="sub">${esc(p.d)}</p>
    </div><button class="btn line" id="backPack">← 回主題列表</button></div>

    <section class="card">
      <div class="between">
        <span class="row" style="gap:8px">
          <span class="pill on">${p.words.length} 個字</span>
          <span class="pill">熟記 ${s.known}</span>
          <span class="pill ${s.due ? "hot" : ""}">今天到期 ${s.due}</span>
        </span>
        <span class="row" style="gap:8px">
          <button class="btn sm" id="pkQuiz">主題速測</button>
          <button class="btn line sm" id="pkAll">整包排進複習</button>
        </span>
      </div>
      <div class="row" style="gap:8px;margin-top:12px;flex-wrap:wrap">
        <button class="btn line sm" id="pkCloze">克漏字</button>
        <button class="btn line sm" id="pkDict">聽打例句</button>
        <button class="btn line sm" id="pkTrans">中翻英</button>
        ${TTS.ok ? `<button class="btn line sm" id="pkRead">整包朗讀</button>` : ""}
      </div>
    </section>

    <div class="plist">${p.words.map(w => {
      const e = srsOf(w.w, pkLv(w));
      const state = !e ? "" : (S.known[srsKey(w.w, pkLv(w))] ? "熟記" : e.due <= t ? "今天到期" : "第 " + e.box + " 盒 · " + e.due);
      return `<div class="prow">
        <div class="pmain">
          <div class="row" style="gap:8px;align-items:baseline">
            <b>${esc(w.w)}</b>
            <span class="mono faint" style="font-size:11.5px">${esc(w.ipa || "")}</span>
            <span class="chip">${esc(w.pos || "")}</span>
            ${state ? `<span class="mono faint" style="font-size:10.5px">${esc(state)}</span>` : ""}
          </div>
          <div class="pzh">${esc(w.zh)}</div>
          ${w.en ? `<div class="pex"><span class="en">${markup(w.en)}</span>
            <span class="zh">${esc(w.ez || "")}</span></div>` : ""}
          ${w.note ? `<div class="pnote">${esc(w.note)}</div>` : ""}
        </div>
        <div class="pside">
          ${speakBtns(w.w, {small:1})}
          <button class="btn line sm" data-wadd="${esc(w.w)}" data-wlv="${esc(pkLv(w))}">${e ? "重排" : "排複習"}</button>
        </div>
      </div>`;
    }).join("")}</div>`;

  document.getElementById("backPack").onclick = () => go("packs");
  main.querySelectorAll("[data-wadd]").forEach(b => b.onclick = () => {
    S.srs[srsKey(b.dataset.wadd, b.dataset.wlv)] = {box:0, due:today(), c:0, w:0};
    save();
    toast(b.dataset.wadd + " 已排進今天的複習");
    b.textContent = "重排";
  });
  document.getElementById("pkAll").onclick = () => {
    p.words.forEach(w => { if(!srsOf(w.w, pkLv(w))) S.srs[srsKey(w.w, pkLv(w))] = {box:0, due:today(), c:0, w:0}; });
    save();
    toast(p.n + " 整包已排進複習");
    openPack(id);
  };
  document.getElementById("pkQuiz").onclick = () =>
    openCustom("packq", pick(p.words.map(w => Object.assign({}, w, {pk:p.id})), 10), p.n, "packs");
  document.getElementById("pkCloze").onclick = () => {
    const set = packClozable(p.words).map(w => Object.assign({}, w, {at:clozeIdx(w)}));
    if(set.length < 3){ toast("這一包可用的例句不足"); return; }
    openCustom("cloze", pick(set, 8), p.n + "：把字填回例句", "packs");
  };
  document.getElementById("pkDict").onclick = () =>
    openCustom("dictate", pick(p.words.filter(w => w.en), 6).map(w => ({en:w.en, ez:w.ez || "", w:w.w})),
      p.n + "：聽打例句", "packs");
  document.getElementById("pkTrans").onclick = () =>
    openCustom("trans", pick(p.words.filter(w => w.en && w.ez), 6).map(w => ({en:w.en, ez:w.ez, w:w.w})),
      p.n + "：把例句寫回英文", "packs");
  const rd = document.getElementById("pkRead");
  if(rd) rd.onclick = () => speakList(p.words.map(w => w.w + ". " + (w.en || "")));
  window.scrollTo({top:0});
}

/* 依序朗讀一串句子（對話頁的整段朗讀同一套做法）*/
function speakList(lines){
  if(!TTS.ok) return;
  let n = 0;
  const next = () => {
    if(n >= lines.length) return;
    const u = new SpeechSynthesisUtterance(lines[n]);
    const v = TTS.pick();
    if(v){ u.voice = v; u.lang = v.lang; } else u.lang = "en-US";
    u.rate = S.rate || 1;
    u.onend = () => { n++; setTimeout(next, 240); };
    speechSynthesis.speak(u);
  };
  try{ speechSynthesis.cancel(); }catch(e){}
  next();
}

/* ══════════════════════════════════════════════════════════
   字根字首
   ══════════════════════════════════════════════════════════ */
VIEWS.roots = () => {
  const tab = S.rtab, grp = RGROUP.find(g => g.k === tab) || RGROUP[0];
  const list = ROOTS[tab] || [];

  main.innerHTML = header("Word Building", "字根字首",
    `${ROOTS.root.length} 個字根、${ROOTS.prefix.length} 個字首、${ROOTS.suffix.length} 個字尾。
     背到三千字以後，硬記的效率會急速下降，因為多數新字都是舊零件重組的。
     這一頁把零件拆開來看：認得零件，猜生字的命中率才會提高。`, false) + `

    <div class="chips" style="margin-top:16px">
      ${RGROUP.map(g => `<button class="chip-btn" aria-pressed="${g.k === tab}" data-rtab="${g.k}">
        ${g.n} <span class="mono">${(ROOTS[g.k] || []).length}</span></button>`).join("")}
      <span class="chdiv"></span>
      <button class="chip-btn" id="rGame">字根拆解 10 題</button>
    </div>

    <section class="card" style="margin-top:14px">
      <p class="eyebrow">${grp.en}</p>
      <h2 style="margin-top:2px">${grp.n}</h2>
      <p class="sub" style="font-size:13px;margin-top:8px">${esc(grp.d)}</p>
    </section>

    <div class="rootgrid">${list.map(r => `
      <section class="card rootcard">
        <div class="between">
          <div>
            <b class="raff">${esc(r.a)}</b>
            <span class="rzh">${esc(r.zh)}</span>
          </div>
          ${speakBtns(String(r.a).replace(/[^A-Za-z]/g, " ").trim() || r.a, {small:1})}
        </div>
        ${r.from ? `<p class="faint" style="font-size:12px;margin:6px 0 0">${esc(r.from)}</p>` : ""}
        ${r.pos ? `<p class="faint" style="font-size:12px;margin:6px 0 0">通常變成${esc(r.pos)}</p>` : ""}
        <div class="rwords">${r.words.map(w => `<div class="rword">
          <div class="row" style="gap:8px;align-items:baseline">
            <b>${esc(w.w)}</b><span class="faint" style="font-size:12.5px">${esc(w.zh)}</span>
          </div>
          ${w.split ? `<div class="rsplit mono">${esc(w.split)}</div>` : ""}
        </div>`).join("")}</div>
      </section>`).join("")}</div>`;

  main.querySelectorAll("[data-rtab]").forEach(b => b.onclick = () => { S.rtab = b.dataset.rtab; save(); go("roots"); });
  document.getElementById("rGame").onclick = () => openCustom("root", rootItems(10), "題目來自字根表", "roots");
};

/* ══════════════════════════════════════════════════════════
   新遊戲登錄
   ══════════════════════════════════════════════════════════ */
GAMES.push(
 {id:"packq", name:"主題速測", en:"Pack Quiz", desc:"從主題單字包抽字，看例句與音標選中文；干擾項都是同一包的字。", skill:"vocab",
  glyph:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9h10M7 13h6"/><circle cx="17" cy="14.5" r="2"/>'},
 {id:"root", name:"字根拆解", en:"Root Split", desc:"看一個長字，指出它的字根是什麼意思；答完會把整組同源字攤開。", skill:"vocab",
  glyph:'<path d="M12 3v7M12 10 6 15v6M12 10l6 5v6"/><circle cx="12" cy="3" r="1.6"/>'},
 {id:"dorder", name:"對話排序", en:"Dialogue Order", desc:"五句打散的對話，照合理順序點回去；練的是接話的邏輯。", skill:"reading",
  glyph:'<path d="M4 7h9M4 12h13M4 17h7"/><path d="M17 5v6l3-3z"/>'}
);

/* ── 主題速測 ───────────────────────────────────────────── */
function playPackQuiz(stage, custom){
  const set = (custom && custom.length ? custom : pick(PACK_ALL, 10));
  if(set.length < 2){
    stage.innerHTML = `<section class="card"><p class="muted">題目不足，回主題單字包再試一次。</p></section>`;
    return;
  }
  let i = 0, sc = 0, right = 0;
  stage.innerHTML = `
    <div class="hud">
      <span class="chip">第 <b id="qi">1</b> / ${set.length} 題</span>
      <span class="chip">得分 <b id="qsc">0</b></span>
      <span class="pill">可以按 A–D 作答</span>
    </div>
    <section class="card" id="qcard"></section>`;

  function render(){
    const it = set[i];
    const pk = PACKIDX.get(it.pk) || {n:"", en:""};
    document.getElementById("qi").textContent = i + 1;

    let bank = PACK_ALL.filter(x => x.pk === it.pk && x.w !== it.w && x.zh !== it.zh);
    if(bank.length < 3) bank = PACK_ALL.filter(x => x.w !== it.w && x.zh !== it.zh);
    const opts = shuffle([{zh:it.zh, ok:1, ref:it}]
      .concat(pick(bank, 3).map(o => ({zh:o.zh, ok:0, ref:o}))));

    /* 例句裡把目標字挖掉，才不會直接看字面猜中文 */
    const hidden = it.en ? toks(it.en).map(t =>
      isFormOf(normTok(t), it.w.toLowerCase().split(" ")[0]) || normTok(t) === normTok(it.w)
        ? `<span class="gap">${"_".repeat(Math.max(4, it.w.length))}</span>` : esc(t)).join(" ") : "";

    document.getElementById("qcard").innerHTML = `
      <div class="between">
        <span class="pill on">選出正確的中文</span>
        <span class="pill">${esc(pk.n)}</span>
      </div>
      <div class="qtext" style="margin-top:12px">${esc(it.w)}
        <span class="mono faint" style="font-size:14px">${esc(it.ipa || "")} ${esc(it.pos || "")}</span>
        ${speakBtns(it.w, {small:1})}</div>
      ${hidden ? `<p class="faint" style="font-size:13.5px;margin:-4px 0 12px">${hidden}</p>` : ""}
      <div class="opts" id="qopts">${opts.map((o, n) =>
        `<button class="opt" data-n="${n}"><span class="key">${"ABCD"[n]}</span>${esc(o.zh)}</button>`).join("")}</div>
      <div class="why hidden" id="qwhy"></div>`;

    const box = document.getElementById("qopts");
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
      srsAnswer(it.w, !!o.ok, "主題速測", pkLv(it));
      if(o.ok){ right++; sc += 10; document.getElementById("qsc").textContent = sc; }
      const why = document.getElementById("qwhy");
      why.innerHTML = `
        <b>${o.ok ? "正確，＋10 分。" : esc(it.w) + " 是「" + esc(it.zh) + "」。"}</b>
        ${!o.ok ? `你選的是 <b>${esc(o.ref.w)}</b>。` : ""}
        <div class="ex" style="margin-top:10px">
          <div class="en">${esc(it.en || "")}${it.en ? speakBtns(it.en, {small:1}) : ""}</div>
          ${it.ez ? `<div class="zh">${esc(it.ez)}</div>` : ""}
          ${it.note ? `<div class="note">${esc(it.note)}</div>` : ""}
        </div>`;
      why.classList.remove("hidden");
      const nb = document.createElement("button");
      nb.className = "btn"; nb.style.marginTop = "14px";
      nb.textContent = i === set.length - 1 ? "看成績 →" : "下一題 →";
      why.after(nb);
      nb.onclick = () => {
        i++;
        if(i >= set.length) finish(stage, "packq", sc, set.length * 10,
          `答對 ${right} / ${set.length} 題。答錯的字已經排進複習，明天會再出現一次。`);
        else render();
      };
      nb.focus();
    };
  }
  render();
}

/* ── 字根拆解 ───────────────────────────────────────────── */
function rootItems(n){
  return shuffle(ROOTS.root).slice(0, n || 10).map(r => ({ra:r.a, rzh:r.zh, from:r.from || "",
    words:r.words, w:pick(r.words, 1)[0]}));
}
function playRoot(stage, custom){
  const set = (custom && custom.length ? custom : rootItems(10));
  if(set.length < 2){
    stage.innerHTML = `<section class="card"><p class="muted">字根資料不足。</p></section>`;
    return;
  }
  let i = 0, sc = 0, right = 0;
  stage.innerHTML = `
    <div class="hud">
      <span class="chip">第 <b id="ri">1</b> / ${set.length} 題</span>
      <span class="chip">得分 <b id="rsc">0</b></span>
      <span class="pill">可以按 A–D 作答</span>
    </div>
    <section class="card" id="qcard"></section>`;

  function render(){
    const it = set[i];
    /* 一題問字根的意思，一題問哪個字含這個字根，兩種輪流 */
    const kind = i % 2 === 0 ? "mean" : "word";
    /* 干擾項不能讓題目有兩個正解。希臘系的組合形常常互相包含：
       geography 裡有 geo 也有 graph、jurisdiction 裡有 jur 也有 dict。
         · 問「字根是什麼意思」時，排除那些字首也出現在題目字裡的字根
         · 問「哪個字用到這個字根」時，排除本身就含有正解字根的干擾字 */
    const affOf = a => String(a).split("/").map(x => x.trim().toLowerCase()).filter(Boolean);
    const mine = affOf(it.ra);
    const inWord = (w, parts) => parts.some(p => String(w).toLowerCase().indexOf(p) >= 0);
    const pool = ROOTS.root.filter(r => r.a !== it.ra && r.zh !== it.rzh);
    const safe = pool.filter(r => !inWord(it.w.w, affOf(r.a)));
    const others = shuffle(safe.length >= 3 ? safe : pool).slice(0, 3);
    document.getElementById("ri").textContent = i + 1;

    let prompt, opts;
    if(kind === "mean"){
      prompt = `<div class="qtext" style="margin-top:12px">${esc(it.w.w)}
        ${speakBtns(it.w.w, {small:1})}</div>
        <p class="faint" style="font-size:13.5px;margin:-4px 0 12px">
          這個字裡的字根 <b class="mono">${esc(it.ra)}</b> 是什麼意思？</p>`;
      opts = shuffle([{t:it.rzh, ok:1}].concat(others.map(o => ({t:o.zh, ok:0}))));
    }else{
      const wrongWords = others.map(o => {
        const ok = o.words.filter(x => !inWord(x.w, mine));
        return pick(ok.length ? ok : o.words, 1)[0].w;
      });
      prompt = `<div class="qtext" style="margin-top:12px">${esc(it.ra)}
        <span class="faint" style="font-size:15px">${esc(it.rzh)}</span></div>
        <p class="faint" style="font-size:13.5px;margin:-4px 0 12px">哪一個字用到這個字根？</p>`;
      opts = shuffle([{t:it.w.w, ok:1}].concat(wrongWords.map(w => ({t:w, ok:0}))));
    }

    document.getElementById("qcard").innerHTML = `
      <div class="between">
        <span class="pill on">${kind === "mean" ? "拆字" : "找同源字"}</span>
        <span class="pill">${esc(it.from || "字根")}</span>
      </div>
      ${prompt}
      <div class="opts" id="ropts">${opts.map((o, n) =>
        `<button class="opt" data-n="${n}"><span class="key">${"ABCD"[n]}</span>${esc(o.t)}</button>`).join("")}</div>
      <div class="why hidden" id="rwhy"></div>`;

    const box = document.getElementById("ropts");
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
      srsAnswer(it.w.w, !!o.ok, "字根拆解");
      if(o.ok){ right++; sc += 10; document.getElementById("rsc").textContent = sc; }
      const why = document.getElementById("rwhy");
      why.innerHTML = `
        <b>${o.ok ? "正確，＋10 分。" : "答案是 " + esc(opts.find(x => x.ok).t) + "。"}</b>
        <div class="ex" style="margin-top:10px">
          <div class="en"><b class="mono">${esc(it.ra)}</b>　${esc(it.rzh)}
            <span class="faint">${esc(it.from || "")}</span></div>
          ${it.words.map(w => `<div class="zh">${esc(w.w)}　${esc(w.zh)}${w.split ? "　—　" + esc(w.split) : ""}</div>`).join("")}
        </div>`;
      why.classList.remove("hidden");
      const nb = document.createElement("button");
      nb.className = "btn"; nb.style.marginTop = "14px";
      nb.textContent = i === set.length - 1 ? "看成績 →" : "下一題 →";
      why.after(nb);
      nb.onclick = () => {
        i++;
        if(i >= set.length) finish(stage, "root", sc, set.length * 10,
          `答對 ${right} / ${set.length} 題。字根不必背得很熟，能在看到生字時想起來就夠用了。`);
        else render();
      };
      nb.focus();
    };
  }
  render();
}

/* ── 對話排序 ───────────────────────────────────────────── */
function dorderSet(n){
  const pool = DIALOGUES.filter(d => d.turns.length >= 6);
  return pick(pool, n || 3).map(d => {
    const start = Math.floor(Math.random() * (d.turns.length - 5));
    return {id:d.id, title:d.title, zh:d.zh, roles:d.roles, turns:d.turns.slice(start, start + 5),
            head:start > 0};
  });
}
function playDorder(stage, custom){
  const set = (custom && custom.length ? custom : dorderSet(3));
  if(!set.length){
    stage.innerHTML = `<section class="card"><p class="muted">沒有夠長的對話可以出題。</p></section>`;
    return;
  }
  const PER = 8;
  const max = set.reduce((n, r) => n + r.turns.length, 0) * PER;
  let i = 0, sc = 0, hit = 0, missTotal = 0;

  stage.innerHTML = `
    <div class="hud">
      <span class="chip">第 <b id="oi">1</b> / ${set.length} 段</span>
      <span class="chip">得分 <b id="osc">0</b></span>
      <span class="pill">照對話合理的順序點下去，一次點對才有分</span>
    </div>
    <section class="card" id="ocard"></section>`;

  function render(){
    const r = set[i];
    const order = shuffle(r.turns.map((t, n) => ({t, n})));
    let next = 0, missed = false;
    document.getElementById("oi").textContent = i + 1;

    document.getElementById("ocard").innerHTML = `
      <div class="between">
        <span class="pill on">${esc(r.title)}</span>
        <span class="pill">${esc(r.roles.a.split(" ")[0])} ／ ${esc(r.roles.b.split(" ")[0])}</span>
      </div>
      <p class="faint" style="font-size:13px;margin:10px 0 0">
        ${r.head ? "這是對話中間的五句。" : "這是對話開頭的五句。"}接話的邏輯就是答案：問句後面通常是答句，答句裡的字常被下一句接走。</p>
      <div class="ordplaced" id="oplaced"></div>
      <div class="ordlist" id="olist">${order.map((o, k) =>
        `<button class="ordcard" data-k="${k}">
          <span class="who mono">${o.t.r === "a" ? esc(r.roles.a.split(" ")[0]) : esc(r.roles.b.split(" ")[0])}</span>
          <span class="en">${esc(o.t.en)}</span>
          <span class="zh">${esc(o.t.zh)}</span>
        </button>`).join("")}</div>
      <div class="why hidden" id="owhy"></div>`;

    const list = document.getElementById("olist");
    const placed = document.getElementById("oplaced");
    list.onclick = e => {
      const b = e.target.closest("button[data-k]");
      if(!b || b.disabled) return;
      const o = order[+b.dataset.k];
      if(o.n !== next){
        b.classList.add("wrong");
        setTimeout(() => b.classList.remove("wrong"), 420);
        if(!missed){ missed = true; }
        missTotal++;
        return;
      }
      if(!missed){ sc += PER; hit++; document.getElementById("osc").textContent = sc; }
      missed = false;
      b.disabled = true;
      b.classList.add("right");
      placed.insertAdjacentHTML("beforeend",
        `<div class="ordrow"><span class="mono faint">${next + 1}</span>
          <span class="en">${esc(o.t.en)}</span></div>`);
      next++;
      if(next === r.turns.length) done(r);
    };
    function done(r){
      score("reading", missTotal === 0);
      const why = document.getElementById("owhy");
      why.innerHTML = `<b>這一段排完了。</b>
        <div class="ex" style="margin-top:10px">${r.turns.map((t, n) =>
          `<div class="zh">${n + 1}. ${esc(t.en)}　<span class="faint">${esc(t.zh)}</span></div>`).join("")}</div>`;
      why.classList.remove("hidden");
      const nb = document.createElement("button");
      nb.className = "btn"; nb.style.marginTop = "14px";
      nb.textContent = i === set.length - 1 ? "看成績 →" : "下一段 →";
      why.after(nb);
      nb.onclick = () => {
        i++;
        if(i >= set.length) finish(stage, "dorder", sc, max,
          `一次點對 ${hit} 句，點錯 ${missTotal} 次。排不出來的地方，多半是沒聽出前一句在問什麼。`);
        else render();
      };
      nb.focus();
    }
  }
  render();
}

GAMEFN.packq  = playPackQuiz;
GAMEFN.root   = playRoot;
GAMEFN.dorder = playDorder;

/* ══════════════════════════════════════════════════════════
   複習頁：單字包與片語的到期字不在單字庫裡，
   原本的「今天到期」看不到它們，補一張卡把它們也撈出來。
   ══════════════════════════════════════════════════════════ */
const _review5 = VIEWS.review;
VIEWS.review = () => {
  _review5();
  const t = today();
  const dp = PACK_ALL.filter(w => { const e = srsOf(w.w, pkLv(w)); return e && e.due <= t; });
  const dph = (typeof duePhrases === "function") ? duePhrases() : [];
  if(!dp.length && !dph.length) return;

  const box = document.createElement("div");
  box.innerHTML = `
    <h2 style="margin:26px 0 12px">單字庫以外到期的</h2>
    <section class="card">
      <p class="sub" style="margin:0;font-size:13px">
        主題單字包與片語庫的字也走同一套記憶盒，但它們不在單字庫裡，
        上面那張「今天到期」只算單字庫的字，所以另外列在這裡。</p>
      <div class="statrow" style="margin-top:14px">
        <div class="stat ${dp.length ? "hot" : ""}"><div class="k">單字包到期</div><div class="v">${dp.length}</div></div>
        <div class="stat ${dph.length ? "hot" : ""}"><div class="k">片語到期</div><div class="v">${dph.length}</div></div>
      </div>
      <div class="row" style="gap:8px;margin-top:14px;flex-wrap:wrap">
        ${dp.length ? `<button class="btn sm" id="rvPack">主題速測（只考到期的）</button>` : ""}
        ${dp.length ? `<button class="btn line sm" id="rvPackDict">聽打到期的例句</button>` : ""}
        ${dph.length ? `<button class="btn line sm" id="rvPhrase">片語選填（只考到期的）</button>` : ""}
      </div>
      ${dp.length ? `<p class="faint mono" style="font-size:11.5px;margin:12px 0 0">
        ${dp.slice(0, 18).map(w => esc(w.w)).join("、")}${dp.length > 18 ? " …" : ""}</p>` : ""}
    </section>`;
  main.appendChild(box);

  const bp = document.getElementById("rvPack");
  if(bp) bp.onclick = () => openCustom("packq", pick(dp, Math.min(10, dp.length)), "只考今天到期的單字包生字", "review");
  const bd = document.getElementById("rvPackDict");
  if(bd) bd.onclick = () => {
    const set = pick(dp.filter(w => w.en), 6).map(w => ({en:w.en, ez:w.ez || "", w:w.w}));
    if(!set.length){ toast("到期的字沒有可用例句"); return; }
    openCustom("dictate", set, "只聽打今天到期的例句", "review");
  };
  const bf = document.getElementById("rvPhrase");
  if(bf) bf.onclick = () => {
    const set = dph.filter(p => p.en && findPhrase(p.en, p.p));
    if(set.length < 2){ toast("到期的片語不足以出題"); return; }
    openCustom("pfill", pick(set, 8), "只考今天到期的片語", "review");
  };
};

/* ══════════════════════════════════════════════════════════
   總覽頁再補兩張卡
   ══════════════════════════════════════════════════════════ */
const NEWMODS5 = [
  {v:"packs", n:"主題單字包", en:"Word Packs",
   d:() => WORDPACKS.length + " 個主題、" + PACK_ALL.length + " 個字，可整包排複習"},
  {v:"roots", n:"字根字首",   en:"Word Building",
   d:() => ROOTS.root.length + " 個字根、" + (ROOTS.prefix.length + ROOTS.suffix.length) + " 個字首字尾"}
];
const _home5 = VIEWS.home;
VIEWS.home = () => {
  _home5();
  const box = document.createElement("div");
  box.innerHTML = `
    <h2 style="margin:26px 0 12px">照場合背，照零件拆</h2>
    <div class="modgrid">${NEWMODS5.map(m => `<button class="modcard" data-mod5="${m.v}">
      <span class="mono en">${m.en}</span>
      <b>${esc(m.n)}</b>
      <span class="d">${esc(m.d())}</span>
    </button>`).join("")}</div>`;
  main.appendChild(box);
  box.querySelectorAll("[data-mod5]").forEach(b => b.onclick = () => go(b.dataset.mod5));
};

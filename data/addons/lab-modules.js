/* ══════════════════════════════════════════════════════════
   附加模組 v3
   ── 片語 / 搭配詞 / 慣用語庫（245 條，可練習可排複習）
   ── 情境會話（12 場，含句型卡與角色扮演）
   ── 寫作教室（段落骨架、病句診所、造句練習）
   ── 發音實驗室（音標表、最小對比組、連音弱讀、重音節奏）
   ── 考試模擬（計時卷、逐題檢討）
   資料由 splice 注入：PHRASES / DIALOGUES / WRITING / PRON / EXAMS
   ══════════════════════════════════════════════════════════ */

/* ── 共用小工具 ─────────────────────────────────────────── */
const PGROUP = [
  {k:"verb",   n:"片語動詞", en:"Phrasal verbs", d:"動詞加介副詞，意思常和字面無關，聽力與口語的主要障礙。"},
  {k:"colloc", n:"搭配詞",   en:"Collocations",  d:"母語者習慣的組合：做決定用 make，犯錯也用 make，這種事沒有道理可講，只能記。"},
  {k:"idiom",  n:"慣用語",   en:"Idioms",        d:"整組固定的說法，改一個字就不通；閱讀測驗與新聞裡最常出現。"}
];
const PLV = ["A2","B1","B2","C1"];
/* 三種程度各自對應的難度帶，練習題只從對應的帶抽 */
const LVBAND = {L1:["A2","B1"], L2:["B1","B2"], L3:["B2","C1"]};

const PHRASE_ALL = PGROUP.flatMap(g => (PHRASES[g.k] || []).map(p => Object.assign({}, p, {g:g.k})));
const PHRIDX = new Map(PHRASE_ALL.map(p => [p.p, p]));
const phrasesOfLevel = () => {
  const band = LVBAND[S.level] || PLV;
  return PHRASE_ALL.filter(p => band.indexOf(p.lv) >= 0);
};

/* 這幾個模組會用到的存檔欄位 */
function migrate3(){
  if(!S.ph)   S.ph   = {tab:"verb", lv:"all", q:""};
  if(!S.exam) S.exam = {};
  if(!S.dlg)  S.dlg  = {};
  if(!S.wtab) S.wtab = "skel";
  if(!S.ptab) S.ptab = "ipa";
  save();
}

/* 錯題本裡的片語原本會顯示「不在單字庫」，補上片語自己的釋義 */
const _wrongRows3 = wrongRows;
wrongRows = function(){
  return _wrongRows3().map(r => {
    if(r.info && r.info.zh === "（不在單字庫）"){
      const p = PHRIDX.get(r.w);
      if(p) r.info = {w:p.p, zh:p.zh, ipa:"", c:p.lv};
    }
    return r;
  });
};

/* 在句子裡找出片語的位置；第一個字允許變化形（took off / looks after）*/
function findPhrase(sent, phrase){
  const tk = toks(sent), pw = String(phrase).toLowerCase().split(/\s+/);
  for(let i = 0; i + pw.length <= tk.length; i++){
    let ok = true;
    for(let j = 0; j < pw.length; j++){
      const t = normTok(tk[i + j]);
      if(j === 0){ if(!(t === pw[0] || isFormOf(t, pw[0]))){ ok = false; break; } }
      else if(t !== pw[j]){ ok = false; break; }
    }
    if(ok) return {at:i, len:pw.length};
  }
  return null;
}
const phraseFillPool = () => phrasesOfLevel().filter(p => p.en && findPhrase(p.en, p.p));

/* 到期的片語（和單字的 SRS 共用一套盒子）*/
function duePhrases(){
  const t = today();
  return phrasesOfLevel().filter(p => { const e = srsOf(p.p); return e && e.due <= t; });
}

/* ── 新遊戲登錄 ─────────────────────────────────────────── */
GAMES.push(
 {id:"pfill", name:"片語選填", en:"Phrase Fill", desc:"句子挖掉一個片語，從四個選項選回去；干擾項都是同類片語。", skill:"vocab",
  glyph:'<rect x="2.5" y="5" width="19" height="14" rx="2"/><path d="M6 12h4M14 12h4"/>'},
 {id:"role", name:"角色扮演", en:"Roleplay", desc:"對話遮住你那一方的台詞，看中文把英文打出來，逐詞比對。", skill:"grammar",
  glyph:'<path d="M7 15H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/><rect x="8" y="9" width="13" height="9" rx="2"/><path d="M12 18v3l3-3"/>'},
 {id:"fix", name:"病句診所", en:"Error Hunt", desc:"每句藏著一個中式英文的錯，點出錯的那個字。", skill:"grammar",
  glyph:'<circle cx="11" cy="11" r="7"/><path d="M16 16l5 5M9 11h4"/>'},
 {id:"minpair", name:"最小對比", en:"Minimal Pairs", desc:"聽一個字，選出你聽到的是哪一個；差別只有一個音。", skill:"listening",
  glyph:'<path d="M4 12h3l2-5 2 10 2-7 2 4h5"/>'}
);
GAMEFN.pfill = playPfill;
GAMEFN.role = playRole;
GAMEFN.fix = playFix;
GAMEFN.minpair = playMinpair;

/* ══════════════════════════════════════════════════════════
   片語 / 搭配詞 / 慣用語
   ══════════════════════════════════════════════════════════ */
VIEWS.phrases = () => {
  const tab = S.ph.tab, grp = PGROUP.find(g => g.k === tab) || PGROUP[0];
  const all = (PHRASES[tab] || []).map(p => Object.assign({}, p, {g:tab}));
  const q = (S.ph.q || "").trim().toLowerCase();
  const list = all.filter(p =>
    (S.ph.lv === "all" || p.lv === S.ph.lv) &&
    (!q || p.p.toLowerCase().indexOf(q) >= 0 || (p.zh || "").indexOf(q) >= 0
        || (p.en || "").toLowerCase().indexOf(q) >= 0));
  const tracked = PHRASE_ALL.filter(p => srsOf(p.p)).length;
  const due = duePhrases().length;
  const known = PHRASE_ALL.filter(p => S.known[srsKey(p.p)]).length;

  main.innerHTML = header("Phrases", "片語・搭配詞・慣用語",
    `${PHRASE_ALL.length} 條。單字背得再多，這一層不補起來，聽起來還是不像英文。
     目前程度 <b>${lv().zh}（${lv().cefr}）</b>，練習題只抽 ${(LVBAND[S.level]||[]).join(" / ")} 這幾級。`, true) + `

    <div class="statrow">
      <div class="stat"><div class="k">本頁分類</div><div class="v">${all.length}</div></div>
      <div class="stat"><div class="k">已排複習</div><div class="v">${tracked}</div></div>
      <div class="stat ${due ? "hot" : ""}"><div class="k">今天到期</div><div class="v">${due}</div></div>
      <div class="stat"><div class="k">已熟記</div><div class="v">${known}</div></div>
    </div>

    <div class="chips" style="margin-top:16px">
      ${PGROUP.map(g => `<button class="chip-btn" aria-pressed="${g.k === tab}" data-ptab="${g.k}">
        ${g.n} <span class="mono">${(PHRASES[g.k] || []).length}</span></button>`).join("")}
      <span class="chdiv"></span>
      ${["all"].concat(PLV).map(l => `<button class="chip-btn" aria-pressed="${S.ph.lv === l}" data-plv="${l}">
        ${l === "all" ? "全部程度" : l}</button>`).join("")}
    </div>

    <section class="card" style="margin-top:14px">
      <div class="between">
        <div>
          <p class="eyebrow">${grp.en}</p>
          <h2 style="margin-top:2px">${grp.n}</h2>
        </div>
        <span class="row" style="gap:8px">
          <button class="btn sm" id="pFill">片語選填</button>
          <button class="btn line sm" id="pTrans">中翻英</button>
          <button class="btn line sm" id="pDict">聽打</button>
        </span>
      </div>
      <p class="sub" style="font-size:13px;margin-top:8px">${grp.d}</p>
      <input class="inp" id="pq" type="search" autocomplete="off" placeholder="搜尋片語、中文或例句"
             value="${esc(S.ph.q || "")}">
      <p class="faint mono" style="font-size:11px;margin:10px 0 0">${list.length} 條符合</p>
    </section>

    <div class="plist">${list.map(p => phraseRow(p)).join("") ||
      `<p class="muted" style="margin-top:16px">沒有符合的條目，換個關鍵字或程度。</p>`}</div>`;

  wireLevels();
  main.querySelectorAll("[data-ptab]").forEach(b => b.onclick = () => { S.ph.tab = b.dataset.ptab; save(); go("phrases"); });
  main.querySelectorAll("[data-plv]").forEach(b => b.onclick = () => { S.ph.lv = b.dataset.plv; save(); go("phrases"); });
  const box = document.getElementById("pq");
  let t = null;
  box.oninput = () => { clearTimeout(t); t = setTimeout(() => { S.ph.q = box.value; save(); go("phrases"); }, 320); };
  wirePhraseRows();

  document.getElementById("pFill").onclick = () => {
    const set = pick(phraseFillPool(), 8);
    if(set.length < 4){ toast("這個程度可用的片語例句不足"); return; }
    openCustom("pfill", set, "題目來自片語庫", "phrases");
  };
  document.getElementById("pTrans").onclick = () => {
    const set = pick(phrasesOfLevel().filter(p => p.en && p.ez), 6)
      .map(p => ({en:p.en, ez:p.ez, w:p.p}));
    if(!set.length){ toast("這個程度沒有可用的例句"); return; }
    openCustom("trans", set, "把片語例句寫回英文", "phrases");
  };
  document.getElementById("pDict").onclick = () => {
    const set = pick(phrasesOfLevel().filter(p => p.en), 6).map(p => ({en:p.en, ez:p.ez || "", w:p.p}));
    if(!set.length){ toast("這個程度沒有可用的例句"); return; }
    openCustom("dictate", set, "聽打片語例句", "phrases");
  };
};

function phraseRow(p){
  const e = srsOf(p.p), t = today();
  const state = !e ? "" : (S.known[srsKey(p.p)] ? "熟記" : e.due <= t ? "今天到期" : "第 " + e.box + " 盒 · " + e.due);
  return `<div class="prow">
    <div class="pmain">
      <div class="row" style="gap:8px;align-items:baseline">
        <b>${esc(p.p)}</b>
        <span class="chip lvl">${esc(p.lv)}</span>
        ${state ? `<span class="mono faint" style="font-size:10.5px">${esc(state)}</span>` : ""}
      </div>
      <div class="pzh">${esc(p.zh)}</div>
      ${p.en ? `<div class="pex"><span class="en">${markup(p.en)}</span>
        <span class="zh">${esc(p.ez || "")}</span></div>` : ""}
      ${p.note ? `<div class="pnote">${esc(p.note)}</div>` : ""}
    </div>
    <div class="pside">
      ${speakBtns(p.p, {small:1})}
      <button class="btn line sm" data-padd="${esc(p.p)}">${e ? "重排" : "排複習"}</button>
    </div>
  </div>`;
}
function wirePhraseRows(){
  main.querySelectorAll("[data-padd]").forEach(b => b.onclick = () => {
    const k = srsKey(b.dataset.padd);
    S.srs[k] = {box:0, due:today(), c:0, w:0};
    save();
    toast(b.dataset.padd + " 已排進今天的複習");
    b.textContent = "重排";
  });
}

/* ── 片語選填 ───────────────────────────────────────────── */
function playPfill(stage, custom){
  const set = (custom && custom.length ? custom : pick(phraseFillPool(), 8));
  if(set.length < 2){
    stage.innerHTML = `<section class="card"><p class="muted">這個程度可用的片語例句不足，換個程度試試。</p></section>`;
    return;
  }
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
    const spot = findPhrase(it.en, it.p);
    const tk = toks(it.en);
    document.getElementById("pi").textContent = i + 1;

    const bank = PHRASE_ALL.filter(x => x.g === it.g && x.p !== it.p && x.zh !== it.zh);
    const others = [];
    const seen = new Set([it.zh]);
    for(const x of shuffle(bank)){
      if(seen.has(x.zh)) continue;
      seen.add(x.zh); others.push(x);
      if(others.length === 3) break;
    }
    const opts = shuffle([{p:it.p, ok:1, ref:it}].concat(others.map(o => ({p:o.p, ok:0, ref:o}))));

    const blanked = tk.map((w, n) => {
      if(n < spot.at || n >= spot.at + spot.len) return esc(w);
      if(n > spot.at) return "";
      const tail = (tk[spot.at + spot.len - 1].match(/[^A-Za-z'’]+$/) || [""])[0];
      return `<span class="gap">${"_".repeat(Math.max(6, it.p.length))}</span>${esc(tail)}`;
    }).filter(Boolean).join(" ");

    document.getElementById("qcard").innerHTML = `
      <div class="between">
        <span class="pill on">選出空格裡的片語</span>
        <span class="pill">${esc(it.lv)} · ${esc((PGROUP.find(g => g.k === it.g) || {}).n || "")}</span>
      </div>
      <div class="qtext" style="margin-top:12px">${blanked}</div>
      ${it.ez ? `<p class="faint" style="font-size:13px;margin:-4px 0 12px">${esc(it.ez)}</p>` : ""}
      <div class="opts" id="popts">${opts.map((o, n) =>
        `<button class="opt" data-n="${n}"><span class="key">${"ABCD"[n]}</span>${esc(o.p)}</button>`).join("")}</div>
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
      srsAnswer(it.p, !!o.ok, "片語選填");
      if(o.ok){ right++; sc += 10; document.getElementById("psc").textContent = sc; }
      const why = document.getElementById("pwhy");
      why.innerHTML = `
        <b>${o.ok ? "正確，＋10 分。" : "答案是 " + esc(it.p) + "（" + esc(it.zh) + "）。"}</b>
        ${!o.ok ? `你選的 <b>${esc(o.p)}</b> 是「${esc(o.ref.zh)}」。` : ""}
        <div class="ex" style="margin-top:10px">
          <div class="en">${esc(it.en)}${speakBtns(it.en, {small:1})}</div>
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
        if(i >= set.length) finish(stage, "pfill", sc, set.length * 10,
          `答對 ${right} / ${set.length} 題。片語的難處不在單字而在組合，答錯的已經排進複習。`);
        else render();
      };
      nb.focus();
    };
  }
  render();
}

/* ══════════════════════════════════════════════════════════
   情境會話
   ══════════════════════════════════════════════════════════ */
const DLV = ["A2","B1","B2"];
VIEWS.dialogue = () => {
  const doneN = DIALOGUES.filter(d => S.dlg[d.id]).length;
  main.innerHTML = header("Dialogue", "情境會話",
    `${DIALOGUES.length} 場真實情境，從點一杯咖啡到談加薪。每句都可以點字查釋義、可以朗讀，
     也可以把你那一方的台詞遮起來自己講。已練過 <b>${doneN}</b> 場。`, false)
    + DLV.map(l => {
      const list = DIALOGUES.filter(d => d.lv === l);
      if(!list.length) return "";
      return `<h2 style="margin:26px 0 12px">${l} <span class="faint mono" style="font-size:12px">${list.length} 場</span></h2>
        <div class="artgrid">` + list.map(d => {
          const r = S.dlg[d.id];
          return `<button class="acard" data-dlg="${d.id}">
            <span class="row" style="gap:7px">
              <span class="chip lvl">${d.lv}</span>
              <span class="faint mono" style="font-size:10.5px">${d.turns.length} 句 · ${d.patterns.length} 句型</span>
            </span>
            <b>${esc(d.title)}</b>
            <span class="zh">${esc(d.zh)}</span>
            <span class="best">${r ? "角色扮演最佳 " + r.best + "%" : "還沒練"}
              ${d.tags.map(t => "· " + esc(t)).join(" ")}</span>
          </button>`;
        }).join("") + `</div>`;
    }).join("");
  main.querySelectorAll("[data-dlg]").forEach(b => b.onclick = () => openDialogue(b.dataset.dlg));
};

function openDialogue(id){
  const d = DIALOGUES.find(x => x.id === id);
  if(!d) return go("dialogue");
  const showZh = S.dlgZh !== 0;
  /* 哪一邊是「你」，就把那一邊的泡泡上色（有些對話你是 a，有些是 b）*/
  const meRole = /^you/i.test(d.roles.b) ? "b" : (/^you/i.test(d.roles.a) ? "a" : "b");
  main.innerHTML = `
    <div class="topbar"><div>
      <p class="eyebrow">${d.lv} · ${esc(d.tags.join(" / "))}</p>
      <h1>${esc(d.title)}</h1>
      <p class="sub">${esc(d.zh)}　<span class="faint">${esc(d.scene)}</span></p>
    </div><button class="btn line" id="backDlg">← 回列表</button></div>

    <div class="deck" style="grid-template-columns:minmax(0,1fr) 280px">
      <div>
        <section class="card">
          <div class="between">
            <span class="row" style="gap:8px">
              <span class="pill on">${esc(d.roles.a)}</span>
              <span class="pill">${esc(d.roles.b)}</span>
            </span>
            <span class="row" style="gap:8px">
              <button class="btn line sm" id="dzh">${showZh ? "隱藏中譯" : "顯示中譯"}</button>
              ${TTS.ok ? `<button class="btn line sm" id="dplay">整段朗讀</button>` : ""}
            </span>
          </div>
          <div class="dlg" id="dlgBody">${d.turns.map((t, n) => `
            <div class="dturn ${t.r === meRole ? "rb" : "ra"}">
              <span class="who mono">${t.r === "a" ? esc(d.roles.a.split(" ")[0]) : esc(d.roles.b.split(" ")[0])}</span>
              <div class="dtext">
                <div class="en">${markup(t.en)}${speakBtns(t.en, {small:1})}</div>
                <div class="zh ${showZh ? "" : "hidden"}">${esc(t.zh)}</div>
              </div>
            </div>`).join("")}</div>
        </section>
      </div>
      <div style="display:grid;gap:14px;align-content:start">
        <section class="card">
          <h2 style="font-size:17px">帶得走的句型</h2>
          <div class="patlist">${d.patterns.map(p => `<div class="pat">
            <div class="en">${esc(p.en)}${speakBtns(p.en.replace(/_+/g, "something"), {small:1})}</div>
            <div class="zh">${esc(p.zh)}</div>
            <div class="note">${esc(p.note)}</div>
          </div>`).join("")}</div>
        </section>
        <section class="card">
          <h2 style="font-size:17px">生字</h2>
          <div class="glist">${d.gloss.map(g => `<div class="grow">
            <div><b>${esc(g.w)}</b><div class="faint" style="font-size:12.5px">${esc(g.zh)}</div></div>
            ${speakBtns(g.w, {small:1})}</div>`).join("")}</div>
        </section>
        <section class="card">
          <h2 style="font-size:17px">拿這場去練</h2>
          <p class="sub" style="font-size:12.5px">角色扮演會遮住你那一方的台詞，只留中文。</p>
          <div style="display:grid;gap:8px;margin-top:12px">
            <button class="btn sm" id="dRoleB">扮演 ${esc(d.roles.b.split(" ")[0])}</button>
            <button class="btn line sm" id="dRoleA">扮演 ${esc(d.roles.a.split(" ")[0])}</button>
            <button class="btn line sm" id="dDict">聽打這場的句子</button>
          </div>
        </section>
      </div>
    </div>`;

  document.getElementById("backDlg").onclick = () => go("dialogue");
  document.getElementById("dzh").onclick = () => {
    S.dlgZh = showZh ? 0 : 1; save(); openDialogue(id);
  };
  const play = document.getElementById("dplay");
  if(play) play.onclick = () => {
    if(!TTS.ok) return;
    let n = 0;
    const next = () => {
      if(n >= d.turns.length) return;
      const u = new SpeechSynthesisUtterance(d.turns[n].en);
      const v = TTS.pick();
      if(v){ u.voice = v; u.lang = v.lang; } else u.lang = "en-US";
      u.rate = S.rate || 1;
      u.onend = () => { n++; setTimeout(next, 260); };
      speechSynthesis.speak(u);
    };
    try{ speechSynthesis.cancel(); }catch(e){}
    next();
  };
  const start = role => {
    const set = roleSet(d, role);
    if(!set.length){ toast("這場沒有你這一方的台詞"); return; }
    openCustom("role", set, `《${d.title}》· 你扮演 ${role === "a" ? d.roles.a : d.roles.b}`, "dialogue");
  };
  document.getElementById("dRoleB").onclick = () => start("b");
  document.getElementById("dRoleA").onclick = () => start("a");
  document.getElementById("dDict").onclick = () => {
    const sents = d.turns.filter(t => toks(t.en).length >= 5);
    if(sents.length < 3){ toast("這場的句子太短，不適合聽打"); return; }
    openCustom("dictate", shuffle(sents).slice(0, 6).map(t => ({en:t.en, ez:t.zh, w:null})),
      `題目來自《${d.title}》`, "dialogue");
  };
  window.scrollTo({top:0});
}

/* 角色扮演的題目：你的每一句，加上前一句當上下文 */
function roleSet(d, role){
  const out = [];
  d.turns.forEach((t, n) => {
    if(t.r !== role) return;
    const prev = n > 0 ? d.turns[n - 1] : null;
    out.push({
      en:t.en, ez:t.zh, did:d.id, title:d.title,
      prevEn: prev ? prev.en : "", prevWho: prev ? (prev.r === "a" ? d.roles.a : d.roles.b) : "",
      me: role === "a" ? d.roles.a : d.roles.b
    });
  });
  return out;
}

function playRole(stage, custom){
  let set = custom;
  if(!set || !set.length){
    const band = LVBAND[S.level] || DLV;
    const pool = DIALOGUES.filter(d => band.indexOf(d.lv) >= 0);
    const d = (pool.length ? pool : DIALOGUES)[Math.floor(Math.random() * (pool.length || DIALOGUES.length))];
    set = roleSet(d, "b");
  }
  set = set.slice(0, 8);
  let i = 0, sc = 0, sum = 0;

  stage.innerHTML = `
    <div class="hud">
      <span class="chip">第 <b id="ri">1</b> / ${set.length} 句</span>
      <span class="chip">得分 <b id="rsc">0</b></span>
      <span class="chip" id="ravg">平均 <b>—</b></span>
      <span class="pill">打完按 Enter 送出</span>
    </div>
    <section class="card" id="rcard"></section>`;

  function render(){
    const it = set[i];
    document.getElementById("ri").textContent = i + 1;
    document.getElementById("rcard").innerHTML = `
      <div class="between">
        <span class="pill on">你是 ${esc(it.me || "你")}</span>
        <span class="pill">${esc(it.title || "")}</span>
      </div>
      ${it.prevEn ? `<div class="dturn ra" style="margin-top:12px">
        <span class="who mono">${esc((it.prevWho || "").split(" ")[0])}</span>
        <div class="dtext"><div class="en">${esc(it.prevEn)}${speakBtns(it.prevEn, {small:1})}</div></div>
      </div>` : ""}
      <div class="qtext" style="margin-top:12px">${esc(it.ez)}</div>
      <p class="muted" style="margin:-4px 0 8px;font-size:13px">用英文把這句說出來。寫法不只一種，比對用的是原對話那句。</p>
      <input class="inp" id="rinp" type="text" autocomplete="off" spellcheck="false" placeholder="輪到你了">
      <div class="row" style="margin-top:12px">
        <button class="btn" id="rgo">送出</button>
        <button class="btn line sm" id="rhint">提示：給前兩個字</button>
        <button class="btn line sm" id="rskip">跳過看答案</button>
      </div>
      <div class="why hidden" id="rwhy"></div>`;

    const inp = document.getElementById("rinp");
    const why = document.getElementById("rwhy");
    let settled = false;
    inp.focus();

    const done = skipped => {
      if(settled) return;
      settled = true;
      const dd = diffWords(inp.value, it.en);
      const pct = skipped ? 0 : dd.pct;
      const gain = Math.round(pct / 5);
      sc += gain; sum += pct;
      document.getElementById("rsc").textContent = sc;
      document.getElementById("ravg").innerHTML = "平均 <b>" + Math.round(sum / (i + 1)) + "%</b>";
      score("grammar", pct >= 70);
      inp.disabled = true;
      document.getElementById("rgo").disabled = true;
      why.innerHTML = `
        <b>${skipped ? "跳過了。" : "和原句重疊 " + dd.hit + " / " + dd.total + "（" + pct + "%）＋" + gain + " 分"}</b>
        ${skipped ? "" : diffHtml(dd)}
        <div class="ex" style="margin-top:10px">
          <div class="en">${esc(it.en)}${speakBtns(it.en, {small:1})}</div>
          <div class="zh">${esc(it.ez)}</div>
        </div>`;
      why.classList.remove("hidden");
      const nb = document.createElement("button");
      nb.className = "btn"; nb.style.marginTop = "14px";
      nb.textContent = i === set.length - 1 ? "看成績 →" : "下一句 →";
      why.after(nb);
      nb.onclick = () => {
        i++;
        if(i >= set.length){
          const avg = Math.round(sum / set.length);
          if(set[0].did){
            const rec = S.dlg[set[0].did] || {best:0};
            if(avg > rec.best) rec.best = avg;
            rec.at = today();
            S.dlg[set[0].did] = rec; save();
          }
          finish(stage, "role", sc, set.length * 20,
            `平均和原句重疊 ${avg}%。真的對話不會逐字一樣，重點是句型有沒有出來。`);
        }else render();
      };
      nb.focus();
    };
    document.getElementById("rgo").onclick = () => done(false);
    document.getElementById("rskip").onclick = () => done(true);
    document.getElementById("rhint").onclick = e => {
      e.target.disabled = true;
      inp.value = toks(it.en).slice(0, 2).join(" ") + " ";
      inp.focus();
    };
    inp.onkeydown = e => { if(e.key === "Enter"){ e.preventDefault(); done(false); } };
  }
  render();
}

/* ══════════════════════════════════════════════════════════
   寫作教室
   ══════════════════════════════════════════════════════════ */
const WTABS = [
  {k:"skel", n:"段落骨架", en:"Structures"},
  {k:"fix",  n:"病句對照", en:"Chinglish"},
  {k:"task", n:"造句練習", en:"Sentences"}
];
VIEWS.writing = () => {
  const tab = S.wtab;
  main.innerHTML = header("Writing", "寫作教室",
    `${WRITING.patterns.length} 種段落與信件骨架、${WRITING.chinglish.length} 組中式英文對照、
     ${WRITING.tasks.length} 句造句練習。寫作卡住通常不是單字不夠，是不知道一段話該怎麼排。`, false) + `
    <div class="chips" style="margin-top:16px">
      ${WTABS.map(t => `<button class="chip-btn" aria-pressed="${t.k === tab}" data-wtab="${t.k}">
        ${t.n} <span class="mono">${t.en}</span></button>`).join("")}
    </div>` + (
      tab === "skel" ? renderSkeletons() :
      tab === "fix"  ? renderChinglish() : renderTasks());

  main.querySelectorAll("[data-wtab]").forEach(b => b.onclick = () => { S.wtab = b.dataset.wtab; save(); go("writing"); });

  if(tab === "skel"){
    main.querySelectorAll("[data-skel]").forEach(h => h.onclick = () => {
      const box = h.closest(".lesson");
      const open = box.classList.contains("open");
      main.querySelectorAll(".lesson").forEach(x => x.classList.remove("open"));
      if(!open) box.classList.add("open");
    });
  }
  if(tab === "fix"){
    document.getElementById("wFix").onclick = () => {
      const set = pick(fixPool(), 8);
      if(set.length < 3){ toast("可用的題目不足"); return; }
      openCustom("fix", set, "題目來自病句對照表", "writing");
    };
  }
  if(tab === "task"){
    main.querySelectorAll("[data-wt]").forEach(b => b.onclick = () => {
      const l = b.dataset.wt;
      const set = (l === "all" ? WRITING.tasks : WRITING.tasks.filter(t => t.lv === l));
      const use = pick(set, Math.min(6, set.length)).map(t => ({en:t.en, ez:t.zh, w:null, hint:t.hint}));
      if(!use.length){ toast("這個程度沒有題目"); return; }
      openCustom("trans", use, l === "all" ? "造句練習：混合程度" : "造句練習：" + l, "writing");
    });
  }
};

function renderSkeletons(){
  return `<p class="sub" style="margin:16px 0 12px">
    每個骨架都給一條步驟、一段完整範例、三個容易踩的地雷。點標題展開。</p>` +
    WRITING.patterns.map((p, n) => `
    <section class="lesson">
      <div class="lhead" data-skel="${p.id}">
        <span class="lnum mono">${String(n + 1).padStart(2, "0")}</span>
        <div>
          <b>${esc(p.name)}</b>
          <span class="faint" style="display:block;font-size:12.5px">${esc(p.zh)}</span>
        </div>
        <span class="chev">▾</span>
      </div>
      <div class="lbody">
        <p class="faint" style="font-size:13px;margin:0 0 12px">用在哪：${esc(p.when)}</p>
        <div class="skel">${p.skeleton.map(s => `<div class="srow">
          <span class="step mono">${esc(s.step)}</span>
          <div>
            <div class="en">${esc(s.en)}${speakBtns(s.en, {small:1})}</div>
            <div class="zh">${esc(s.zh)}</div>
          </div>
        </div>`).join("")}</div>
        <h4 style="margin:16px 0 8px">整段長這樣</h4>
        <div class="sample">
          <div class="en">${p.sample.en.split("\n").map(x => esc(x)).join("<br>")}</div>
          <div class="zh">${p.sample.zh.split("\n").map(x => esc(x)).join("<br>")}</div>
        </div>
        <ul class="points" style="margin-top:14px">${p.tips.map(t => `<li>${esc(t)}</li>`).join("")}</ul>
      </div>
    </section>`).join("");
}

function renderChinglish(){
  return `
    <section class="card" style="margin-top:14px">
      <div class="between">
        <div><p class="eyebrow">Error Hunt</p><h2 style="margin-top:2px">病句診所</h2></div>
        <button class="btn sm" id="wFix">開始找錯</button>
      </div>
      <p class="sub" style="font-size:13px;margin-top:8px">
        下面每一組都是台灣學習者高頻的直譯錯誤。左邊是常見寫法，右邊是母語者會寫的版本，
        最後一行說明為什麼 —— 記住原因比記住句子有用。</p>
    </section>
    <div class="fixlist">${WRITING.chinglish.map(c => `<div class="fixrow">
      <div class="bad"><span class="tag mono">常見</span>${esc(c.bad)}</div>
      <div class="good"><span class="tag mono">改成</span>${esc(c.good)}${speakBtns(c.good, {small:1})}</div>
      <div class="zhline">${esc(c.zh)}</div>
      <div class="whyline">${esc(c.why)}</div>
    </div>`).join("")}</div>`;
}

function renderTasks(){
  const by = {};
  WRITING.tasks.forEach(t => { (by[t.lv] = by[t.lv] || []).push(t); });
  return `
    <section class="card" style="margin-top:14px">
      <div class="between">
        <div><p class="eyebrow">Sentences</p><h2 style="margin-top:2px">造句練習</h2></div>
        <span class="row" style="gap:8px">
          ${["all"].concat(Object.keys(by)).map(l =>
            `<button class="btn ${l === "all" ? "" : "line"} sm" data-wt="${l}">${l === "all" ? "混合出題" : l}</button>`).join("")}
        </span>
      </div>
      <p class="sub" style="font-size:13px;margin-top:8px">
        看中文寫英文，送出後逐詞和參考句比對。參考句只是其中一種寫法，意思對但用字不同是正常的。</p>
    </section>
    ${Object.keys(by).map(l => `
      <h2 style="margin:26px 0 12px">${l} <span class="faint mono" style="font-size:12px">${by[l].length} 句</span></h2>
      <div class="wlist">${by[l].map(t => `<div class="wrow">
        <div>
          <b>${esc(t.zh)}</b>
          <div class="faint" style="font-size:12.5px">${esc(t.en)}</div>
          <div class="mono faint" style="font-size:11px;margin-top:2px">${esc(t.hint)}</div>
        </div>
        ${speakBtns(t.en, {small:1})}
      </div>`).join("")}</div>`).join("")}`;
}

/* 只用「錯字看得出來」的組：錯的詞在句子裡，不是整句重寫 */
function fixSpots(bad, good){
  const d = diffWords(bad, good), spots = new Set();
  let ai = 0;
  d.parts.forEach(p => {
    if(p.s === "ok") ai++;
    else if(p.s === "extra"){ spots.add(ai); ai++; }
  });
  return spots;
}
function fixPool(){
  return WRITING.chinglish.map(c => {
    const spots = fixSpots(c.bad, c.good);
    return Object.assign({}, c, {spots:[...spots]});
  }).filter(x => x.spots.length >= 1 && x.spots.length <= 3 && toks(x.bad).length <= 14);
}

function playFix(stage, custom){
  const set = (custom && custom.length ? custom : pick(fixPool(), 8));
  if(!set.length){
    stage.innerHTML = `<section class="card"><p class="muted">目前沒有適合的病句題目。</p></section>`;
    return;
  }
  let i = 0, sc = 0, right = 0;
  stage.innerHTML = `
    <div class="hud">
      <span class="chip">第 <b id="fi">1</b> / ${set.length} 題</span>
      <span class="chip">得分 <b id="fsc">0</b></span>
      <span class="pill">點你覺得錯的那個字</span>
    </div>
    <section class="card" id="fcard"></section>`;

  function render(){
    const it = set[i];
    const tk = toks(it.bad);
    document.getElementById("fi").textContent = i + 1;
    document.getElementById("fcard").innerHTML = `
      <div class="between">
        <span class="pill on">找出錯的那個字</span>
        <span class="pill">中文原意：${esc(it.zh)}</span>
      </div>
      <div class="tokline" id="ftok">${tk.map((w, n) =>
        `<button class="tokbtn" data-n="${n}">${esc(w)}</button>`).join("")}</div>
      <p class="faint" style="font-size:12.5px;margin-top:10px">
        這句有 ${it.spots.length} 個地方不自然，點出任一個就算對。</p>
      <div class="why hidden" id="fwhy"></div>`;

    const box = document.getElementById("ftok");
    box.onclick = e => {
      const b = e.target.closest("button[data-n]");
      if(!b || b.disabled) return;
      const n = +b.dataset.n;
      const ok = it.spots.indexOf(n) >= 0;
      box.querySelectorAll("button").forEach((btn, k) => {
        btn.disabled = true;
        if(it.spots.indexOf(k) >= 0) btn.classList.add("right");
      });
      if(!ok) b.classList.add("wrong");
      score("grammar", ok);
      if(ok){ right++; sc += 10; document.getElementById("fsc").textContent = sc; }
      const why = document.getElementById("fwhy");
      why.innerHTML = `
        <b>${ok ? "對了，＋10 分。" : "沒點到。"}</b> ${esc(it.why)}
        <div class="ex" style="margin-top:10px">
          <div class="en">${esc(it.good)}${speakBtns(it.good, {small:1})}</div>
          <div class="zh">${esc(it.zh)}</div>
        </div>
        ${diffHtml(diffWords(it.bad, it.good))}`;
      why.classList.remove("hidden");
      const nb = document.createElement("button");
      nb.className = "btn"; nb.style.marginTop = "14px";
      nb.textContent = i === set.length - 1 ? "看成績 →" : "下一題 →";
      why.after(nb);
      nb.onclick = () => {
        i++;
        if(i >= set.length) finish(stage, "fix", sc, set.length * 10,
          `找出 ${right} / ${set.length} 句的錯處。紅色是多餘或用錯的字，黃色虛線是原本該有的字。`);
        else render();
      };
      nb.focus();
    };
  }
  render();
}

/* ══════════════════════════════════════════════════════════
   發音實驗室
   ══════════════════════════════════════════════════════════ */
const PTABS = [
  {k:"ipa",    n:"音標表",   en:"IPA chart"},
  {k:"pair",   n:"最小對比", en:"Minimal pairs"},
  {k:"flow",   n:"連音弱讀", en:"Connected speech"},
  {k:"stress", n:"重音節奏", en:"Word stress"}
];
VIEWS.pron = () => {
  const tab = S.ptab;
  main.innerHTML = header("Pronunciation", "發音實驗室",
    `${PRON.vowels.length + PRON.consonants.length} 個音、${PRON.pairs.length} 組最小對比、
     ${PRON.flow.length} 條連音規則、${PRON.stress.length} 個重音範例。
     ${TTS.ok ? "每個範例都可以點喇叭聽。" : "這個瀏覽器沒有語音合成，只能看不能聽。"}`, false) + `
    <div class="chips" style="margin-top:16px">
      ${PTABS.map(t => `<button class="chip-btn" aria-pressed="${t.k === tab}" data-pntab="${t.k}">
        ${t.n} <span class="mono">${t.en}</span></button>`).join("")}
    </div>` + (
      tab === "ipa"  ? renderIpa() :
      tab === "pair" ? renderPairs() :
      tab === "flow" ? renderFlow() : renderStress());

  main.querySelectorAll("[data-pntab]").forEach(b => b.onclick = () => { S.ptab = b.dataset.pntab; save(); go("pron"); });
  const mp = document.getElementById("mpStart");
  if(mp) mp.onclick = () => {
    if(!TTS.ok){ toast("這個瀏覽器無法播放發音"); return; }
    openCustom("minpair", pick(PRON.pairs, 10), "題目來自最小對比組", "pron");
  };
};

function ipaCard(x){
  return `<div class="ipacard">
    <div class="between">
      <b class="mono">${esc(x.s)}</b>
      ${speakBtns(x.ex[0], {small:1})}
    </div>
    <div class="zh">${esc(x.zh)}</div>
    <div class="exwords">${x.ex.map(w =>
      `<button class="tokbtn sm" data-say="${esc(w)}">${esc(w)}</button>`).join("")}</div>
    <div class="tip">${esc(x.tip)}</div>
  </div>`;
}
function renderIpa(){
  return `<p class="sub" style="margin:16px 0 12px">
      母音先看長短與嘴型，子音先看清濁成對。點任何一個範例字就會唸出來。</p>
    <h2 style="margin:22px 0 12px">母音 <span class="faint mono" style="font-size:12px">${PRON.vowels.length}</span></h2>
    <div class="ipagrid">${PRON.vowels.map(ipaCard).join("")}</div>
    <h2 style="margin:26px 0 12px">子音 <span class="faint mono" style="font-size:12px">${PRON.consonants.length}</span></h2>
    <div class="ipagrid">${PRON.consonants.map(ipaCard).join("")}</div>`;
}
function renderPairs(){
  return `
    <section class="card" style="margin-top:14px">
      <div class="between">
        <div><p class="eyebrow">Minimal pairs</p><h2 style="margin-top:2px">只差一個音</h2></div>
        <button class="btn sm" id="mpStart">開始聽辨測驗</button>
      </div>
      <p class="sub" style="font-size:13px;margin-top:8px">
        兩個字只差一個音。先各聽三次，確定自己聽得出差別，再去做測驗；
        聽不出來的組，先看提示裡的嘴型說明。</p>
    </section>
    <div class="pairgrid">${PRON.pairs.map(p => `<div class="paircard">
      <div class="side">
        <b>${esc(p.a.w)}</b><span class="mono">${esc(p.a.ipa)}</span>${speakBtns(p.a.w.replace(/\s*\(.*\)/, ""), {small:1})}
      </div>
      <div class="vs mono">vs</div>
      <div class="side">
        <b>${esc(p.b.w)}</b><span class="mono">${esc(p.b.ipa)}</span>${speakBtns(p.b.w.replace(/\s*\(.*\)/, ""), {small:1})}
      </div>
      <div class="meta"><span class="chip lvl">${esc(p.zh)}</span><span class="tip">${esc(p.tip)}</span></div>
    </div>`).join("")}</div>`;
}
function renderFlow(){
  return `<p class="sub" style="margin:16px 0 12px">
      聽不懂母語者，多半不是單字不會，而是這八件事同時發生。每條都附三個例子。</p>
    ${PRON.flow.map((f, n) => `<section class="card" style="margin-top:12px">
      <div class="between">
        <div><p class="eyebrow">${String(n + 1).padStart(2, "0")} · ${esc(f.zh)}</p>
          <h2 style="margin-top:2px;font-size:19px">${esc(f.name)}</h2></div>
      </div>
      <p class="sub" style="font-size:13.5px;margin-top:8px">${esc(f.rule)}</p>
      <div class="flowlist">${f.ex.map(e => `<div class="frow">
        <div class="en">${esc(e.en)}${speakBtns(e.en, {small:1})}</div>
        <div class="say mono">→ ${esc(e.say)}</div>
        <div class="zh">${esc(e.zh)}</div>
      </div>`).join("")}</div>
    </section>`).join("")}`;
}
function renderStress(){
  return `<p class="sub" style="margin:16px 0 12px">
      大寫的 O 是重音節。重音放錯，母語者常常整個字聽不出來 —— 比發音不標準更致命。</p>
    <div class="stressgrid">${PRON.stress.map(s => `<div class="stresscard">
      <div class="between">
        <b>${esc(s.w)}</b>${speakBtns(s.w, {small:1})}
      </div>
      <div class="mono ipa">${esc(s.ipa)}</div>
      <div class="pat">${s.pat.split("").map(c =>
        `<span class="${c === "O" ? "big" : "small"}">●</span>`).join("")}
        <span class="mono faint">${esc(s.pat)}</span></div>
      <div class="zh">${esc(s.zh)}</div>
    </div>`).join("")}</div>`;
}

function playMinpair(stage, custom){
  const set = (custom && custom.length ? custom : pick(PRON.pairs, 10));
  if(!TTS.ok){
    stage.innerHTML = `<section class="card"><p class="muted">
      這個瀏覽器沒有語音合成，聽辨測驗需要它。可以先去看最小對比組的嘴型說明。</p></section>`;
    return;
  }
  let i = 0, sc = 0, right = 0, target = null, plays = 0;
  stage.innerHTML = `
    <div class="hud">
      <span class="chip">第 <b id="mi">1</b> / ${set.length} 題</span>
      <span class="chip">得分 <b id="msc">0</b></span>
      <span class="pill">聽不清楚可以重播</span>
    </div>
    <section class="card" id="mcard"></section>`;

  const bare = w => String(w).replace(/\s*\(.*\)/, "");
  function render(){
    const p = set[i];
    target = Math.random() < 0.5 ? "a" : "b";
    plays = 0;
    document.getElementById("mi").textContent = i + 1;
    document.getElementById("mcard").innerHTML = `
      <div class="between">
        <span class="pill on">你聽到哪一個？</span>
        <span class="pill">${esc(p.zh)}</span>
      </div>
      <div class="row" style="margin:16px 0 4px;gap:10px">
        <button class="btn" id="mplay">▶ 播放</button>
        <button class="btn line sm" id="mslow">慢速</button>
      </div>
      <div class="opts" id="mopts">
        <button class="opt" data-s="a"><span class="key">A</span>${esc(p.a.w)} <span class="mono faint">${esc(p.a.ipa)}</span></button>
        <button class="opt" data-s="b"><span class="key">B</span>${esc(p.b.w)} <span class="mono faint">${esc(p.b.ipa)}</span></button>
      </div>
      <div class="why hidden" id="mwhy"></div>`;

    const say = slow => { plays++; TTS.say(bare(p[target].w), slow); };
    document.getElementById("mplay").onclick = () => say(false);
    document.getElementById("mslow").onclick = () => say(true);
    say(false);

    const box = document.getElementById("mopts");
    box.onclick = e => {
      const b = e.target.closest("button[data-s]");
      if(!b || b.disabled) return;
      const ok = b.dataset.s === target;
      box.querySelectorAll("button").forEach(btn => {
        btn.disabled = true;
        if(btn.dataset.s === target) btn.classList.add("right");
      });
      if(!ok) b.classList.add("wrong");
      score("listening", ok);
      if(ok){ right++; sc += plays <= 1 ? 12 : 10; document.getElementById("msc").textContent = sc; }
      const why = document.getElementById("mwhy");
      why.innerHTML = `<b>${ok ? "對了。" : "唸的是 " + esc(p[target].w) + "。"}</b> ${esc(p.tip)}
        <div class="ex" style="margin-top:10px">
          <div class="en">${esc(p.a.w)} ${esc(p.a.ipa)}${speakBtns(bare(p.a.w), {small:1})}</div>
          <div class="en">${esc(p.b.w)} ${esc(p.b.ipa)}${speakBtns(bare(p.b.w), {small:1})}</div>
        </div>`;
      why.classList.remove("hidden");
      const nb = document.createElement("button");
      nb.className = "btn"; nb.style.marginTop = "14px";
      nb.textContent = i === set.length - 1 ? "看成績 →" : "下一題 →";
      why.after(nb);
      nb.onclick = () => {
        i++;
        if(i >= set.length) finish(stage, "minpair", sc, set.length * 12,
          `聽對 ${right} / ${set.length} 組。一次就聽對有加分；聽不出來的組回去看嘴型說明再練。`);
        else render();
      };
      nb.focus();
    };
  }
  render();
}

/* ══════════════════════════════════════════════════════════
   考試模擬
   ══════════════════════════════════════════════════════════ */
const examItems = p => p.sections.flatMap(s => s.items.map(it => ({sec:s, it})));
VIEWS.exam = () => {
  const total = EXAMS.reduce((n, p) => n + examItems(p).length, 0);
  const taken = EXAMS.filter(p => S.exam[p.id]).length;
  main.innerHTML = header("Exam", "考試模擬",
    `${EXAMS.length} 份計時卷，共 ${total} 題。作答時整卷一起出，時間到自動交卷；
     交卷後每題都有解析，錯的題目可以直接看考點。已做過 <b>${taken}</b> 份。`, false) + `
    <div class="statrow">
      <div class="stat"><div class="k">卷數</div><div class="v">${EXAMS.length}</div></div>
      <div class="stat"><div class="k">題數</div><div class="v">${total}</div></div>
      <div class="stat"><div class="k">已完成</div><div class="v">${taken}</div></div>
      <div class="stat"><div class="k">最佳正確率</div><div class="v">${
        Math.max(0, ...EXAMS.map(p => { const r = S.exam[p.id]; return r ? Math.round(r.sc / r.tot * 100) : 0; }))}%</div></div>
    </div>
    <div class="artgrid" style="margin-top:16px">${EXAMS.map(p => {
      const r = S.exam[p.id], n = examItems(p).length;
      return `<button class="acard" data-exam="${p.id}">
        <span class="row" style="gap:7px">
          <span class="chip lvl">${esc(p.kind)}</span>
          <span class="faint mono" style="font-size:10.5px">${esc(p.band)} · ${n} 題 · ${p.mins} 分鐘</span>
        </span>
        <b>${esc(p.name)}</b>
        <span class="zh">${esc(p.zh)}</span>
        <span class="best">${r ? `最佳 ${r.sc} / ${r.tot}（${Math.round(r.sc / r.tot * 100)}%）· ${r.at}` : "還沒作答"}</span>
      </button>`;
    }).join("")}</div>
    <section class="card" style="margin-top:20px">
      <h3>怎麼用這幾份卷</h3>
      <ul class="points" style="margin-top:10px">
        <li>第一次<b>不要查字典</b>，計時做完再檢討，這樣才知道真正的分數在哪。</li>
        <li>檢討時分兩堆：<b>看不懂單字</b>的題目丟去單字頁；<b>看懂卻選錯</b>的題目丟去文法頁。</li>
        <li>同一份卷隔兩週再做一次。第二次答對但想不起原因的題目，才是真正還沒學會的。</li>
      </ul>
    </section>`;
  main.querySelectorAll("[data-exam]").forEach(b => b.onclick = () => openExam(b.dataset.exam));
};

let examTimer = null;
function openExam(id){
  const p = EXAMS.find(x => x.id === id);
  if(!p) return go("exam");
  const flat = examItems(p);
  const answers = new Array(flat.length).fill(-1);
  if(examTimer){ clearInterval(examTimer); examTimer = null; }

  let k = 0;
  const secHtml = p.sections.map(s => {
    const items = s.items.map(it => {
      const n = k++;
      return `<div class="examq" id="eq${n}">
        <div class="q">${n + 1}. ${esc(it.q)}</div>
        <div class="opts" data-eq="${n}">${it.opts.map((o, m) =>
          `<button class="opt" data-m="${m}"><span class="key">${"ABCD"[m]}</span>${esc(o)}</button>`).join("")}</div>
      </div>`;
    }).join("");
    return `<section class="card" style="margin-top:14px">
      <p class="eyebrow">${esc(s.name)}</p>
      <p class="sub" style="font-size:13px;margin-top:4px">${esc(s.desc)}</p>
      ${s.text ? `<div class="passage">${s.text.map(t =>
        `<p>${markup(t).replace(/\n/g, "<br>")}</p>`).join("")}</div>` : ""}
      ${items}
    </section>`;
  }).join("");

  main.innerHTML = `
    <div class="topbar"><div>
      <p class="eyebrow">${esc(p.kind)} · ${esc(p.band)} · ${flat.length} 題</p>
      <h1>${esc(p.name)}</h1>
      <p class="sub">${esc(p.note)}</p>
    </div>
    <div class="row" style="gap:10px;align-items:center">
      <span class="timer mono" id="eclock">${p.mins}:00</span>
      <button class="btn line" id="eQuit">放棄</button>
    </div></div>
    <div class="hud">
      <span class="chip">已作答 <b id="edone">0</b> / ${flat.length}</span>
      <span class="pill">整卷一起作答，最後統一交卷</span>
    </div>
    ${secHtml}
    <section class="card" style="margin-top:16px;text-align:center">
      <button class="btn" id="eSubmit">交卷看成績</button>
      <p class="faint" style="font-size:12px;margin:10px 0 0">時間到會自動交卷，未作答的題目算錯。</p>
    </section>`;

  main.querySelectorAll("[data-eq]").forEach(box => {
    box.onclick = e => {
      const b = e.target.closest("button[data-m]");
      if(!b) return;
      const n = +box.dataset.eq;
      answers[n] = +b.dataset.m;
      box.querySelectorAll("button").forEach(x => x.classList.remove("picked"));
      b.classList.add("picked");
      document.getElementById("edone").textContent = answers.filter(x => x >= 0).length;
    };
  });

  let left = p.mins * 60;
  const clock = document.getElementById("eclock");
  const tick = () => {
    left--;
    if(left <= 0){ clearInterval(examTimer); examTimer = null; grade(true); return; }
    clock.textContent = Math.floor(left / 60) + ":" + String(left % 60).padStart(2, "0");
    if(left <= 60) clock.classList.add("low");
  };
  examTimer = setInterval(tick, 1000);

  const stop = () => { if(examTimer){ clearInterval(examTimer); examTimer = null; } };
  document.getElementById("eQuit").onclick = () => { stop(); go("exam"); };
  document.getElementById("eSubmit").onclick = () => { stop(); grade(false); };

  function grade(auto){
    let sc = 0;
    flat.forEach((f, n) => { if(answers[n] === f.it.a) sc++; });
    const pct = Math.round(sc / flat.length * 100);
    const prev = S.exam[p.id];
    if(!prev || sc > prev.sc) S.exam[p.id] = {sc, tot:flat.length, at:today(), mins:p.mins};
    save();
    addXp(sc * 3);
    flat.forEach((f, n) => score(f.sec.type === "read" ? "reading" : "grammar", answers[n] === f.it.a));

    main.innerHTML = `
      <div class="topbar"><div>
        <p class="eyebrow">${esc(p.kind)} · ${auto ? "時間到自動交卷" : "已交卷"}</p>
        <h1>${sc} / ${flat.length}　<span class="mono" style="font-size:22px">${pct}%</span></h1>
        <p class="sub">${
          pct >= 90 ? "這個難度已經穩了，往上一級或改練輸出（寫作與口說）。" :
          pct >= 70 ? "程度大致到位。把錯的四五題的考點記下來，比再做一份新卷有用。" :
          pct >= 50 ? "有一半的題目是可以救的。先把看懂卻選錯的題目處理掉。" :
                      "先不要急著做下一份。回文法頁把錯最多的那兩個單元讀完再回來。"}</p>
      </div><button class="btn line" id="eBack">← 回卷列表</button></div>
      <div class="statrow">
        <div class="stat"><div class="k">正確</div><div class="v">${sc}</div></div>
        <div class="stat ${flat.length - sc ? "hot" : ""}"><div class="k">錯或未答</div><div class="v">${flat.length - sc}</div></div>
        <div class="stat"><div class="k">正確率</div><div class="v">${pct}%</div></div>
        <div class="stat"><div class="k">個人最佳</div><div class="v">${S.exam[p.id].sc}</div></div>
      </div>
      ${p.sections.map(s => {
        const idx = [];
        flat.forEach((f, n) => { if(f.sec === s) idx.push(n); });
        const good = idx.filter(n => answers[n] === flat[n].it.a).length;
        return `<section class="card" style="margin-top:14px">
          <div class="between">
            <p class="eyebrow">${esc(s.name)}</p>
            <span class="mono faint">${good} / ${idx.length}</span>
          </div>
          ${idx.map(n => {
            const it = flat[n].it, mine = answers[n], ok = mine === it.a;
            return `<div class="rev ${ok ? "ok" : "bad"}">
              <div class="q">${n + 1}. ${esc(it.q)}</div>
              <div class="ans mono">
                你的答案：${mine >= 0 ? "ABCD"[mine] + " " + esc(it.opts[mine]) : "未作答"}
                ${ok ? "" : `　·　正解：${"ABCD"[it.a]} ${esc(it.opts[it.a])}`}
              </div>
              <div class="why2">${esc(it.why)}</div>
            </div>`;
          }).join("")}
        </section>`;
      }).join("")}
      <section class="card" style="margin-top:16px;text-align:center">
        <button class="btn" id="eAgain">重做這份</button>
        <button class="btn line" id="eOther">換一份卷</button>
      </section>`;
    document.getElementById("eBack").onclick = () => go("exam");
    document.getElementById("eAgain").onclick = () => openExam(p.id);
    document.getElementById("eOther").onclick = () => go("exam");
    window.scrollTo({top:0});
  }
  window.scrollTo({top:0});
}

/* 換頁時把考卷計時器停掉 */
const _go3 = go;
go = function(v){
  if(examTimer){ clearInterval(examTimer); examTimer = null; }
  return _go3(v);
};

/* ══════════════════════════════════════════════════════════
   總覽頁補上新模組的入口
   ══════════════════════════════════════════════════════════ */
const NEWMODS = [
  {v:"phrases",  n:"片語・搭配詞・慣用語", en:"Phrases",       d:() => PHRASE_ALL.length + " 條，含例句、程度與用法提醒"},
  {v:"dialogue", n:"情境會話",             en:"Dialogue",      d:() => DIALOGUES.length + " 場對話，可角色扮演"},
  {v:"writing",  n:"寫作教室",             en:"Writing",       d:() => WRITING.patterns.length + " 種骨架、" + WRITING.chinglish.length + " 組病句對照"},
  {v:"pron",     n:"發音實驗室",           en:"Pronunciation", d:() => PRON.pairs.length + " 組最小對比、" + PRON.flow.length + " 條連音規則"},
  {v:"exam",     n:"考試模擬",             en:"Exam",          d:() => EXAMS.length + " 份計時卷，交卷後逐題檢討"}
];
const _home3 = VIEWS.home;
VIEWS.home = () => {
  _home3();
  const box = document.createElement("div");
  box.innerHTML = `
    <h2 style="margin:26px 0 12px">另外這五個模組</h2>
    <div class="modgrid">${NEWMODS.map(m => `<button class="modcard" data-mod="${m.v}">
      <span class="mono en">${m.en}</span>
      <b>${esc(m.n)}</b>
      <span class="d">${esc(m.d())}</span>
    </button>`).join("")}</div>`;
  main.appendChild(box);
  box.querySelectorAll("[data-mod]").forEach(b => b.onclick = () => go(b.dataset.mod));
};

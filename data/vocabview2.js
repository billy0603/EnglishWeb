VIEWS.vocab = () => {
  const all = words();
  const ws = filteredWords();
  const bands = BANDS[S.level];
  if(S.cardIndex[S.level] >= ws.length) S.cardIndex[S.level] = 0;

  const count = f => all.filter(f).length;
  const controls = `
    <div class="chips">
      <input class="search" id="vq" type="search" placeholder="搜尋英文或中文…" value="${esc(S.q || "")}">
      <button class="chip-btn" data-cefr="all" aria-pressed="${S.cefr === "all"}">全部<span class="mono">${all.length}</span></button>
      ${bands.map(b => `<button class="chip-btn" data-cefr="${b}" aria-pressed="${S.cefr === b}">${b}<span class="mono">${count(w => w.c === b)}</span></button>`).join("")}
      <button class="chip-btn sep" id="coreOnly" aria-pressed="${!!S.coreOnly}">精選（附例句）<span class="mono">${count(w => w.k)}</span></button>
      <button class="chip-btn" id="onlyNew" aria-pressed="${!!S.onlyNew}">只看未熟記</button>
    </div>`;

  main.innerHTML = header("Vocabulary", "單字庫",
    `${lv().zh} 收錄 <b>${all.length}</b> 個單字，已標記熟記 <b>${knownCount(S.level)}</b> 個。點卡片翻面，或用 ← → 換卡。`, true)
    + controls
    + (ws.length === 0
      ? `<section class="card" style="text-align:center;padding:38px 20px">
           <h3>這個條件下沒有單字</h3>
           <p class="muted" style="margin:8px 0 0">放寬搜尋或關掉篩選條件再試一次。</p>
         </section>`
      : `<div class="deck">
      <div>
        <div class="flip" id="flip">
          <div class="flipin">
            <div class="face" id="faceFront"></div>
            <div class="face back" id="faceBack"></div>
          </div>
        </div>
        <div class="between" style="margin-top:12px">
          <div class="row">
            <button class="btn line sm" id="prevW">← 上一個</button>
            <button class="btn line sm" id="nextW">下一個 →</button>
            <button class="btn line sm" id="randW">隨機</button>
          </div>
          <div class="row">
            <span class="mono faint" id="counter"></span>
            <button class="btn sm" id="knowW">標記熟記</button>
          </div>
        </div>
      </div>
      <div>
        <div class="wlist" id="wlist"></div>
        <div class="between" style="margin-top:9px">
          <button class="btn line sm" id="pgPrev">←</button>
          <span class="mono faint" id="pgInfo" style="font-size:11.5px"></span>
          <button class="btn line sm" id="pgNext">→</button>
        </div>
      </div>
    </div>`);

  wireLevels();
  const q = document.getElementById("vq");
  let qTimer;
  q.oninput = () => {
    clearTimeout(qTimer);
    qTimer = setTimeout(() => {
      S.q = q.value; S.cardIndex[S.level] = 0; save();
      const pos = q.selectionStart;
      go("vocab");
      const nq = document.getElementById("vq");
      if(nq){ nq.focus(); try{ nq.setSelectionRange(pos, pos); }catch(e){} }
    }, 220);
  };
  main.querySelectorAll("[data-cefr]").forEach(b => b.onclick = () => {
    S.cefr = b.dataset.cefr; S.cardIndex[S.level] = 0; save(); go("vocab");
  });
  document.getElementById("coreOnly").onclick = () => { S.coreOnly = !S.coreOnly; S.cardIndex[S.level] = 0; save(); go("vocab"); };
  document.getElementById("onlyNew").onclick = () => { S.onlyNew = !S.onlyNew; S.cardIndex[S.level] = 0; save(); go("vocab"); };
  if(ws.length === 0) return;

  const PAGE = 120;
  let page = Math.floor(S.cardIndex[S.level] / PAGE);
  const pages = Math.ceil(ws.length / PAGE);
  const flip = document.getElementById("flip");

  const drawList = () => {
    const from = page * PAGE, slice = ws.slice(from, from + PAGE);
    document.getElementById("wlist").innerHTML = slice.map((w,i) => `
      <button class="wrow" data-i="${from + i}">
        <span class="dot"></span><b>${esc(w.w)}</b>
        <span class="pill mini">${esc(w.c)}</span>
        <span class="faint" style="font-size:12.5px;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(w.zh)}</span>
      </button>`).join("");
    document.getElementById("pgInfo").textContent =
      (from + 1) + "–" + Math.min(from + PAGE, ws.length) + " / " + ws.length;
    document.getElementById("pgPrev").disabled = page === 0;
    document.getElementById("pgNext").disabled = page >= pages - 1;
    main.querySelectorAll(".wrow").forEach(r => r.onclick = () => { S.cardIndex[S.level] = +r.dataset.i; setCard(); });
    markList();
  };
  const markList = () => {
    const cur = S.cardIndex[S.level];
    main.querySelectorAll(".wrow").forEach(r => {
      const i = +r.dataset.i;
      r.setAttribute("aria-current", i === cur ? "true" : "false");
      r.querySelector(".dot").classList.toggle("known", !!S.known[S.level + ":" + ws[i].w]);
    });
    const active = main.querySelector('.wrow[aria-current="true"]');
    if(active) active.scrollIntoView({block:"nearest"});
  };

  const setCard = () => {
    const i = S.cardIndex[S.level], w = ws[i], key = S.level + ":" + w.w;
    S.seenWords[key] = 1; save();
    flip.classList.remove("on");
    document.getElementById("faceFront").innerHTML = `
      <div class="between">
        <span class="row" style="gap:6px">
          ${w.pos ? `<span class="pill">${esc(w.pos)}</span>` : ""}
          <span class="pill">${esc(w.c)}</span>
          ${w.k ? `<span class="pill gold">精選</span>` : ""}
        </span>
        <span class="pill ${S.known[key] ? "on" : ""}">${S.known[key] ? "熟記" : "學習中"}</span>
      </div>
      <div class="bigword">${esc(w.w)}</div>
      ${w.ipa ? `<div class="ipa">${esc(w.ipa)}</div>` : ""}
      <div class="tapnote">Tap to flip</div>`;
    document.getElementById("faceBack").innerHTML = `
      <div class="row" style="gap:6px">
        ${w.pos ? `<span class="pill on">${esc(w.pos)}</span>` : ""}
        ${w.g ? `<span class="pill">${esc(w.g)}</span>` : ""}
      </div>
      <div style="font-family:var(--f-display); font-size:26px; font-weight:600; line-height:1.3">${esc(w.zh)}</div>
      ${w.en ? `<div class="ex"><div class="en">${esc(w.en)}</div><div class="zh">${esc(w.ez)}</div></div>`
             : w.d ? `<div class="ex"><div class="en" style="font-size:14.5px;line-height:1.5">${esc(w.d)}</div>
                        <div class="note" style="font-family:var(--f-mono);font-size:11px;color:var(--ink-faint);margin-top:3px">英文釋義</div></div>`
                   : ""}
      <div class="tapnote">Tap to flip back</div>`;
    document.getElementById("counter").textContent = (i+1) + " / " + ws.length;
    document.getElementById("knowW").textContent = S.known[key] ? "取消熟記" : "標記熟記";
    const want = Math.floor(i / PAGE);
    if(want !== page){ page = want; drawList(); } else markList();
  };

  const step = d => { S.cardIndex[S.level] = (S.cardIndex[S.level] + d + ws.length) % ws.length; setCard(); };
  flip.onclick = () => flip.classList.toggle("on");
  document.getElementById("prevW").onclick = () => step(-1);
  document.getElementById("nextW").onclick = () => step(1);
  document.getElementById("randW").onclick = () => { S.cardIndex[S.level] = Math.floor(Math.random() * ws.length); setCard(); };
  document.getElementById("pgPrev").onclick = () => { if(page > 0){ page--; drawList(); } };
  document.getElementById("pgNext").onclick = () => { if(page < pages - 1){ page++; drawList(); } };
  document.getElementById("knowW").onclick = () => {
    const key = S.level + ":" + ws[S.cardIndex[S.level]].w;
    if(S.known[key]){ delete S.known[key]; save(); toast("已取消熟記"); }
    else { S.known[key] = 1; save(); addXp(2); toast("熟記 +2 XP"); }
    if(S.onlyNew) go("vocab"); else setCard();
  };
  cardNav = step;
  drawList();
  setCard();
};


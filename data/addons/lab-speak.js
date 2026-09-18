/* ══════════════════════════════════════════════════════════
   附加模組 v17：開口練習（瀏覽器內建語音辨識）

   現有的十六個遊戲裡，「中翻英」最接近口說，但它是用打字的 ——
   打字時你有時間想、可以改、可以回頭。開口沒有這些。
   台灣學習者的落差幾乎都在這裡：看得懂、寫得出來、講不出來。

   用的是瀏覽器內建的 Web Speech API（SpeechRecognition），和單字
   發音用的 speechSynthesis 是同一個路數：
     · Chrome / Edge 支援；Firefox 與 Safari 目前不支援
     · Chrome 的辨識**會把音訊送到 Google 的伺服器**，這一點必須先講清楚，
       所以要按下按鈕才開始，不會自己一直聽
     · 沒有這個 API 的瀏覽器不會壞，只是這一關不出現在遊戲清單上

   評分不是比對逐字稿相等 —— 那太嚴苛（辨識本來就會錯字）。
   改用「參考句的關鍵詞你講出了幾個」，並且忽略冠詞與介系詞這種
   聽不清楚也不影響意思的字。
   ══════════════════════════════════════════════════════════ */

const SR = (typeof window !== "undefined")
  && (window.SpeechRecognition || window.webkitSpeechRecognition);
const SPEAKOK = !!SR;

/* 評分時忽略的字：講了沒講都不影響「你有沒有表達出這個意思」 */
const SPSTOP = new Set(`a an the this that these those my your his her its our their
 is am are was were be been being do does did done have has had will would shall should
 can could may might must to of in on at by for with from into onto and or but so
 there here it he she they we you i not no`.split(/\s+/).filter(Boolean));

const spNorm = s => String(s).toLowerCase().replace(/[^a-z0-9' ]+/g, " ").replace(/\s+/g, " ").trim();
const spKeys = s => spNorm(s).split(" ").filter(w => w && !SPSTOP.has(w));

function migrate17(){
  if(S.speakLang === undefined) S.speakLang = "en-US";
  save();
}

/* ── 辨識封裝 ───────────────────────────────────────────
   一次只聽一句：按下去開始、放開或講完就停。不做連續辨識 ——
   連續辨識會一直開著麥克風，那不是一個學習工具該做的事。 */
function spListen(onResult, onEnd, onErr){
  if(!SPEAKOK){ onErr && onErr("unsupported"); return null; }
  let rec;
  try{ rec = new SR(); }catch(e){ onErr && onErr("init"); return null; }
  rec.lang = S.speakLang || "en-US";
  rec.interimResults = true;
  rec.maxAlternatives = 3;
  rec.continuous = false;
  let finalText = "";
  rec.onresult = e => {
    let interim = "";
    for(let i = e.resultIndex; i < e.results.length; i++){
      const r = e.results[i];
      if(r.isFinal){
        /* 取候選裡和參考句最像的那一個，而不是一律取第一個 */
        finalText += " " + (onResult.pick ? onResult.pick([...r].map(x => x.transcript)) : r[0].transcript);
      }else interim += r[0].transcript;
    }
    onResult(finalText.trim(), interim.trim());
  };
  rec.onerror = e => onErr && onErr(e.error || "error");
  rec.onend = () => onEnd && onEnd(finalText.trim());
  try{ rec.start(); }catch(e){ onErr && onErr("start"); return null; }
  return rec;
}

/* ── 遊戲：開口說 ───────────────────────────────────────── */
function playSpeak(stage, custom){
  if(!SPEAKOK){
    stage.innerHTML = `<section class="card"><p class="muted">
      這個瀏覽器沒有內建語音辨識。需要 Chrome 或 Edge；Firefox 與 Safari 目前不支援。</p></section>`;
    return;
  }
  /* 題目要有中譯（看中文說英文），而且參考句必須是人寫的 ——
     機器翻譯的中文拿來當題目，說出來的英文對不對就沒有基準。 */
  const set = (custom && custom.length ? custom
    : dueFirst(exPool().filter(w => w.ez && w.es !== "m")).slice(0, 6));
  if(set.length < 3){
    stage.innerHTML = `<section class="card"><p class="muted">
      這個程度可用的題目不足，換個程度試試。</p></section>`;
    return;
  }
  let i = 0, sc = 0, right = 0, rec = null;

  stage.innerHTML = `
    <div class="hud">
      <span class="chip">第 <b id="spi">1</b> / ${set.length} 句</span>
      <span class="chip">得分 <b id="spsc">0</b></span>
      <span class="pill" id="sppill">按住或點一下「開始說」</span>
    </div>
    <section class="card" id="spcard"></section>
    <p class="faint" style="font-size:12px;margin:12px 0 0">
      語音辨識由瀏覽器提供。<b>Chrome 會把這段音訊送到 Google 的伺服器辨識</b>，
      按下按鈕才會開始收音，不按就完全不會錄。</p>`;

  function render(){
    const it = set[i];
    document.getElementById("spi").textContent = i + 1;
    document.getElementById("spcard").innerHTML = `
      <div class="between">
        <span class="pill on">看中文，說出英文</span>
        <span class="row" style="gap:6px">
          <button class="chip-btn" data-splang="en-US" aria-pressed="${S.speakLang === "en-US"}">美式</button>
          <button class="chip-btn" data-splang="en-GB" aria-pressed="${S.speakLang === "en-GB"}">英式</button>
        </span>
      </div>
      <div class="qtext" style="margin-top:12px">${esc(it.ez)}</div>
      <div class="sptranscript" id="sptx"><span class="faint">還沒聽到聲音</span></div>
      <div class="row" style="gap:8px;margin-top:12px;flex-wrap:wrap">
        <button class="btn" id="spGo">開始說</button>
        <button class="btn line" id="spSkip">跳過</button>
        ${TTS.ok ? `<button class="btn line" id="spHear">先聽一次</button>` : ""}
      </div>
      <div class="why hidden" id="spwhy"></div>`;

    const tx = document.getElementById("sptx");
    const go = document.getElementById("spGo");
    document.querySelectorAll("[data-splang]").forEach(b => b.onclick = () => {
      S.speakLang = b.dataset.splang; save(); render();
    });
    const hear = document.getElementById("spHear");
    if(hear) hear.onclick = () => TTS.say(it.en);
    document.getElementById("spSkip").onclick = () => { stopRec(); grade(""); };

    go.onclick = () => {
      if(rec){ stopRec(); return; }
      go.textContent = "停止";
      document.getElementById("sppill").textContent = "聽取中…";
      tx.innerHTML = `<span class="faint">聽取中…</span>`;
      const onResult = (final, interim) => {
        tx.textContent = final + (interim ? " " + interim : "");
      };
      /* 候選裡挑和參考句關鍵詞重疊最多的那個 */
      onResult.pick = alts => {
        const want = spKeys(it.en);
        let best = alts[0], bestN = -1;
        alts.forEach(a => {
          const got = new Set(spKeys(a));
          const n = want.filter(w => got.has(w)).length;
          if(n > bestN){ bestN = n; best = a; }
        });
        return best;
      };
      rec = spListen(onResult, said => { rec = null; go.textContent = "開始說"; grade(said); }, err => {
        rec = null;
        go.textContent = "開始說";
        document.getElementById("sppill").textContent =
          err === "not-allowed" ? "麥克風被拒絕，要在網址列允許" :
          err === "no-speech" ? "沒有聽到聲音，再試一次" : "辨識失敗：" + err;
      });
    };
  }
  function stopRec(){ if(rec){ try{ rec.stop(); }catch(e){} rec = null; } }

  function grade(said){
    const it = set[i];
    const box = document.getElementById("spwhy");
    if(!box || box.dataset.done) return;
    box.dataset.done = "1";
    const want = spKeys(it.en), got = new Set(spKeys(said));
    const hit = want.filter(w => got.has(w));
    const pct = want.length ? Math.round(hit.length / want.length * 100) : 0;
    const ok = pct >= 60;
    if(ok){ sc += 10; right++; document.getElementById("spsc").textContent = sc; }
    score("vocab", ok);
    if(it.w) srsAnswer(it.w, ok, "開口說");
    document.getElementById("sppill").textContent = ok ? "講到重點了" : "再試一次會更好";

    box.innerHTML = `
      <b>關鍵詞說到 ${hit.length} / ${want.length}（${pct}%）</b>
      <div class="spdiff">${want.map(w =>
        `<span class="${got.has(w) ? "hit" : "miss"}">${esc(w)}</span>`).join("")}</div>
      <div class="ex" style="margin-top:10px">
        <div class="en">${esc(it.en)}${speakBtns(it.en, {small:1})}</div>
        <div class="zh">${esc(it.ez)}</div>
        ${said ? `<div class="note">你說的：${esc(said)}</div>`
               : `<div class="note">這一句跳過了</div>`}
      </div>`;
    box.classList.remove("hidden");
    const nb = document.createElement("button");
    nb.className = "btn"; nb.style.marginTop = "14px";
    nb.textContent = i === set.length - 1 ? "看成績 →" : "下一句 →";
    box.after(nb);
    nb.onclick = () => {
      i++;
      if(i >= set.length) finish(stage, "speak", sc, set.length * 10,
        `六句裡有 ${right} 句講到重點。辨識會錯字很正常，這一關看的是關鍵詞有沒有出來，
         不是逐字一模一樣。`);
      else render();
    };
  }
  render();
}

/* 只有支援的瀏覽器才把這一關放進遊戲清單 —— 列出來卻點不動更惱人 */
if(SPEAKOK){
  GAMES.push({
    id:"speak", name:"開口說", en:"Say It",
    desc:"看中文直接說出英文，系統聽你講了哪些關鍵詞。需要 Chrome 或 Edge。",
    skill:"listening",
    glyph:'<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0"/>'
          + '<path d="M12 18v3M9 21h6"/>'
  });
  GAMEFN.speak = playSpeak;
}

/* 情境會話：把「角色扮演」升級成真的開口說 */
if(SPEAKOK && typeof openDialogue === "function"){
  const _openDlg17 = openDialogue;
  openDialogue = function(id){
    _openDlg17(id);
    const bar = main.querySelector(".topbar");
    const dict = document.getElementById("dDict");
    if(!dict || !bar) return;
    const b = document.createElement("button");
    b.className = "btn line sm";
    b.id = "dSpeak";
    b.textContent = "開口說這一場";
    dict.after(b);
    b.onclick = () => {
      const d = (typeof DIALOGUES !== "undefined") && DIALOGUES.find(x => x.id === id);
      if(!d) return;
      const set = d.turns.filter(t => t.r === "b" && t.zh).slice(0, 6)
        .map(t => ({en:t.en, ez:t.zh, w:""}));
      if(set.length < 3){ toast("這一場你的台詞不夠"); return; }
      openCustom("speak", set, d.zh + "：把你的台詞說出來", "dialogue");
    };
  };
}

/* ══════════════════════════════════════════════════════════
   附加模組 v8：內建翻譯

   用瀏覽器自己的 Translator API（Chrome 138 起）。模型下載到本機之後
   完全離線運作：不連外、不用金鑰、不花錢，跟這個專案用 Web Speech API
   唸單字是同一個路數。

   兩件事要先講清楚：
   1. 第一次要下載模型（約幾十 MB），瀏覽器規定必須由使用者點擊觸發，
      所以有一顆「啟用內建翻譯」的按鈕，不會自己偷偷下載。
   2. 這是機器翻譯，當提示夠用，但不會拿去當「中翻英」的參考答案 ——
      那一關要的是人寫的句子（見 playTrans 的過濾）。

   翻完會再過一次 OpenCC 的台灣用詞表（TWTERMS），把「軟件」「網絡」
   「視頻」換成「軟體」「網路」「影片」。模型輸出的是通用繁體，
   用詞不一定是台灣的。
   ══════════════════════════════════════════════════════════ */

const TR = {
  ok: typeof Translator !== "undefined" && typeof Translator.availability === "function",
  state: "unknown",          /* unknown | unavailable | downloadable | available | ready | error */
  inst: null,
  err: "",
  cache: new Map(),

  async check(){
    if(!this.ok){ this.state = "unavailable"; return this.state; }
    try{
      const a = await Translator.availability({sourceLanguage:"en", targetLanguage:"zh-Hant"});
      this.state = a === "unavailable" ? "unavailable" : a;   /* downloadable / downloading / available */
    }catch(e){ this.state = "error"; this.err = String(e.message || e); }
    return this.state;
  },

  /* 必須由使用者的點擊呼叫，否則瀏覽器會擋下模型下載 */
  async enable(onProgress){
    if(this.inst) return true;
    if(!this.ok) return false;
    try{
      this.inst = await Translator.create({
        sourceLanguage:"en", targetLanguage:"zh-Hant",
        monitor(m){
          m.addEventListener("downloadprogress", e => {
            if(onProgress) onProgress(Math.round((e.loaded || 0) * 100));
          });
        }
      });
      this.state = "ready";
      return true;
    }catch(e){
      this.err = String(e.message || e);
      this.state = "error";
      return false;
    }
  },

  async translate(text){
    const key = String(text).trim();
    if(!key) return "";
    if(this.cache.has(key)) return this.cache.get(key);
    if(!this.inst && !(await this.enable())) return "";
    let out = "";
    try{ out = twTerms(await this.inst.translate(key)); }
    catch(e){ this.err = String(e.message || e); return ""; }
    this.cache.set(key, out);
    return out;
  },

  /* 一次翻一批，回傳同樣順序的陣列 */
  async many(list, onStep){
    const out = [];
    for(let i = 0; i < list.length; i++){
      out.push(await this.translate(list[i]));
      if(onStep && (i % 5 === 0 || i === list.length - 1)) onStep(i + 1, list.length);
    }
    return out;
  }
};

/* 通用繁體 → 台灣用詞（OpenCC 的 TWPhrases / TWVariants，由 splice 注入 TWTERMS）*/
function twTerms(s){
  if(!s || typeof TWTERMS === "undefined") return s || "";
  let out = "", i = 0;
  while(i < s.length){
    let hit = null;
    for(let n = Math.min(6, s.length - i); n >= 1; n--){
      const seg = s.substr(i, n);
      if(TWTERMS[seg]){ hit = [seg, TWTERMS[seg]]; break; }
    }
    if(hit){ out += hit[1]; i += hit[0].length; }
    else { out += s[i]; i++; }
  }
  return out;
}

/* 使用者自己翻過的句子存起來，換頁與重開都還在（機器翻譯不進進度檔）*/
const TRKEY = "eng-lab-mt-v1";
let TRSAVED = (() => {
  try{ return JSON.parse(localStorage.getItem(TRKEY)) || {}; }catch(e){ return {}; }
})();
function trRemember(en, zh){
  TRSAVED[en] = zh;
  try{ localStorage.setItem(TRKEY, JSON.stringify(TRSAVED)); }
  catch(e){ TRSAVED = {}; }        /* 滿了就整個丟掉，這只是快取 */
}
const trLookup = en => TRSAVED[en] || "";

/* ── 共用的一顆按鈕：點下去把某段英文翻成中文 ─────────────
   btn 旁邊會長出一個 .mtline 顯示結果。已經翻過的直接讀快取。 */
function wireTranslateBtn(btn, getText, place){
  btn.onclick = async () => {
    const text = getText();
    if(!text) return;
    const had = trLookup(text);
    if(had){ place(had); btn.remove(); return; }
    if(!TR.ok){ toast("這個瀏覽器沒有內建翻譯，需要 Chrome 138 以上"); return; }
    const label = btn.textContent;
    btn.disabled = true;
    btn.textContent = TR.inst ? "翻譯中…" : "下載模型中…";
    const ok = await TR.enable(p => { btn.textContent = "下載模型 " + p + "%"; });
    if(!ok){ btn.disabled = false; btn.textContent = label; toast("啟用翻譯失敗：" + TR.err); return; }
    btn.textContent = "翻譯中…";
    const zh = await TR.translate(text);
    if(!zh){ btn.disabled = false; btn.textContent = label; toast("翻譯失敗：" + TR.err); return; }
    trRemember(text, zh);
    place(zh);
    btn.remove();
  };
}
const mtLine = zh => `<div class="mtline">${esc(zh)}<span class="mtag">機器翻譯</span></div>`;

/* ── 設定入口：進度頁最下面 ─────────────────────────────── */
const _progressTr = VIEWS.progress;
VIEWS.progress = () => {
  _progressTr();
  const box = document.createElement("div");
  box.innerHTML = `
    <h2 style="margin:26px 0 12px">內建翻譯</h2>
    <section class="card">
      <p class="sub" style="margin:0">
        Chrome 138 起把翻譯模型做進瀏覽器了。啟用之後，新聞、文章、每日一篇的段落旁邊會多一顆
        「中譯」，沒有中譯的例句也可以當場翻。模型下載一次（幾十 MB）之後<b>完全離線</b>，
        不連外、不用金鑰、不花錢，你讀了什麼也不會送給任何人。
        機器翻譯只當提示用，「中翻英」的參考答案仍然只用人寫的句子。</p>
      <div class="row" style="margin-top:14px;align-items:center;gap:12px">
        <button class="btn" id="trOn">啟用內建翻譯</button>
        <span class="faint mono" id="trStat" style="font-size:11.5px">檢查中…</span>
      </div>
    </section>`;
  main.appendChild(box);

  const stat = box.querySelector("#trStat");
  const btn = box.querySelector("#trOn");
  const say = {
    unavailable: "這個瀏覽器沒有內建翻譯（需要 Chrome 138 以上；Firefox、Safari 目前沒有）",
    downloadable: "可以啟用，第一次要下載模型",
    downloading: "模型下載中…",
    available: "模型已經在本機，隨時可用",
    ready: "已啟用",
    error: "檢查失敗"
  };
  TR.check().then(s => {
    stat.textContent = say[s] || s;
    if(s === "unavailable" || s === "error"){ btn.disabled = true; }
    if(s === "available" && TR.inst) btn.textContent = "已啟用";
  });
  btn.onclick = async () => {
    btn.disabled = true; btn.textContent = "啟用中…";
    const ok = await TR.enable(p => { stat.textContent = "下載模型 " + p + "%"; });
    btn.textContent = ok ? "已啟用" : "啟用內建翻譯";
    btn.disabled = ok;
    stat.textContent = ok ? "已啟用，離線可用" : "失敗：" + TR.err;
    if(ok){
      const demo = await TR.translate("The committee agreed to delay the vote until next week.");
      if(demo) stat.textContent = "已啟用 · 試譯：" + demo;
    }
  };
};

/* ── 單字卡：沒有中譯的例句，可以當場翻 ─────────────────── */
const _vocabTr = VIEWS.vocab;
VIEWS.vocab = () => {
  _vocabTr();
  main.querySelectorAll(".ex").forEach(ex => {
    const enEl = ex.querySelector(".en");
    const zhEl = ex.querySelector(".zh");
    if(!enEl) return;
    if(zhEl && zhEl.textContent.trim()) return;          /* 已經有中譯 */
    const en = enEl.textContent.replace(/\s+/g, " ").trim();
    if(!en) return;
    const had = trLookup(en);
    if(had){ ex.insertAdjacentHTML("beforeend", mtLine(had)); return; }
    if(!TR.ok) return;
    const b = document.createElement("button");
    b.className = "btn line sm"; b.style.marginTop = "8px"; b.textContent = "翻譯這句";
    ex.appendChild(b);
    wireTranslateBtn(b, () => en, zh => b.insertAdjacentHTML("beforebegin", mtLine(zh)));
  });
};

/* ── 文章類頁面：每段一顆「中譯」，外加整篇 ───────────────
   閱讀、每日新聞、每日一篇的內文都用 .abody .para 這個結構，
   所以一次處理就三個頁面都有。 */
function wireParagraphs(){
  const body = main.querySelector(".abody");
  if(!body || !TR.ok) return;
  const paras = [...body.querySelectorAll(".para")];
  if(!paras.length) return;

  paras.forEach(p => {
    const textEl = p.querySelector("p");
    if(!textEl || p.querySelector(".mtline") || p.querySelector("[data-mtbtn]")) return;
    const en = textEl.textContent.replace(/\s+/g, " ").trim();
    if(en.split(" ").length < 4) return;
    const had = trLookup(en);
    if(had){ textEl.insertAdjacentHTML("afterend", mtLine(had)); return; }
    const b = document.createElement("button");
    b.className = "btn line sm mtbtn"; b.setAttribute("data-mtbtn", "1"); b.textContent = "中譯";
    textEl.after(b);
    wireTranslateBtn(b, () => en, zh => b.insertAdjacentHTML("beforebegin", mtLine(zh)));
  });

  /* 整篇一次翻完。新聞頁的內文上方有一排工具列（.between），
     分級閱讀沒有，就自己在最前面插一列。 */
  let head = body.querySelector(".between");
  if(!head){
    head = document.createElement("div");
    head.className = "between";
    head.style.marginBottom = "12px";
    body.prepend(head);
  }
  if(!head.querySelector("[data-mtall]")){
    const all = document.createElement("button");
    all.className = "btn line sm"; all.setAttribute("data-mtall", "1"); all.textContent = "整篇中譯";
    head.appendChild(all);
    all.onclick = async () => {
      all.disabled = true; all.textContent = "下載模型中…";
      const ok = await TR.enable(p => { all.textContent = "下載模型 " + p + "%"; });
      if(!ok){ all.disabled = false; all.textContent = "整篇中譯"; toast("啟用翻譯失敗：" + TR.err); return; }
      const btns = [...body.querySelectorAll("[data-mtbtn]")];
      for(let i = 0; i < btns.length; i++){
        all.textContent = "翻譯中 " + (i + 1) + " / " + btns.length;
        btns[i].click();
        await new Promise(r => setTimeout(r, 30));
      }
      all.textContent = "整篇已翻";
    };
  }
}
["reading", "news", "daily"].forEach(v => {
  const prev = VIEWS[v];
  if(!prev) return;
  VIEWS[v] = () => { prev(); setTimeout(wireParagraphs, 0); };
});
/* 這三頁的內文是點進單篇之後才畫出來的，所以開單篇的函式也要包一層 */
["openArticle", "openNews"].forEach(fn => {
  if(typeof window[fn] !== "function") return;
  const prev = window[fn];
  window[fn] = function(...a){ const r = prev.apply(this, a); setTimeout(wireParagraphs, 0); return r; };
});

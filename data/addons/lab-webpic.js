/* ══════════════════════════════════════════════════════════
   附加模組 v12：線上圖片模式（預設關閉）

   內建的 emoji 只蓋得到 1,473 個字，因為可用的 emoji 一共只有
   1,397 個。要再往上只剩兩條路：打包真實圖片（單檔會從 6.8 MB
   變成幾十 MB，離線隨身版就毀了），或是連外抓。

   這裡做的是後者，而且**預設關閉**，跟「每日新聞」同一種取捨：
   打開就代表維基媒體會知道你查了哪個字、從哪個 IP 查。
   進度頁最下面有開關，不按就完全不會連外。

   抓的是英文維基的 pageimages（每篇文章的首圖）：
     - 一次可以問 50 個字，所以翻卡片時是整批預取，不是一張一張連
     - 消歧義頁（bank、crane、stamp）由 pageprops.disambiguation 認出來，跳過
     - 查過的結果存在 eng-lab-pic-v1，包含「查過但沒有圖」，同一個字只問一次
     - 存的是網址不是圖檔本身，所以佔用很小；圖片本身走瀏覽器快取

   只在**單字卡正面**顯示，而且只給沒有 emoji 的字。清單不放圖：
   一頁 120 列就是 120 次圖片下載，那是幾 MB。
   看圖記憶也不用線上圖片 —— 那一關要能離線玩。
   ══════════════════════════════════════════════════════════ */

const WPKEY = "eng-lab-pic-v1";
const WPAPI = "https://en.wikipedia.org/w/api.php";
/* 維基媒體要求帶一個說得出來歷的 User-Agent。瀏覽器不讓改 User-Agent，
   但他們接受 Api-User-Agent 這個自訂標頭。 */
const WPUA = "english-lab/1.0 (personal offline vocabulary trainer)";
const WPMAX = 50;          // 一次問幾個字（MediaWiki 的上限就是 50）

/* word -> 網址字串 ／ 0 查過沒有圖 ／ -1 使用者說這張不對 */
let WPIC = {};
function wpLoad(){
  try{ WPIC = JSON.parse(localStorage.getItem(WPKEY) || "{}"); }catch(e){ WPIC = {}; }
}
function wpSave(){
  try{ localStorage.setItem(WPKEY, JSON.stringify(WPIC)); }catch(e){}
}
wpLoad();

function migrate12(){
  if(S.webpic === undefined) S.webpic = false;
  save();
}

const wpCount = () => {
  let hit = 0, miss = 0, hid = 0;
  for(const v of Object.values(WPIC)){ if(v === -1) hid++; else if(v) hit++; else miss++; }
  return {hit, miss, hid, all:hit + miss + hid};
};
/* 有 emoji 就不必連外；線上圖片是拿來補洞的，不是拿來取代的 */
const wpEligible = w => S.webpic && !picOf(w) && /^[a-z][a-z-]{2,19}$/.test(String(w.w || w));
const wpUrlOf = w => { const v = WPIC[String((w && w.w) || w).toLowerCase()]; return (v && v !== -1) ? v : ""; };

/* ── 批次抓 ─────────────────────────────────────────────── */
let wpBusy = false;
let wpCooldown = 0;        // 抓失敗之後先安靜一下，離線時才不會一直重試
const wpWaiting = [];      // 還沒問過的字，先排隊
const wpDone = [];         // 一批回來之後要通知誰重畫

function wpQueue(words, cb){
  if(!S.webpic) return;
  let added = 0;
  for(const w of words){
    const k = String(w).toLowerCase();
    if(WPIC[k] !== undefined || wpWaiting.indexOf(k) >= 0) continue;
    wpWaiting.push(k);
    added++;
  }
  if(cb && wpDone.indexOf(cb) < 0) wpDone.push(cb);
  if(added || !wpBusy) wpRun();
}

async function wpRun(){
  if(wpBusy || !S.webpic || Date.now() < wpCooldown) return;
  const batch = wpWaiting.splice(0, WPMAX);
  if(!batch.length) return;
  wpBusy = true;
  try{
    const url = WPAPI + "?action=query&format=json&formatversion=2&origin=*&redirects=1"
      + "&prop=pageimages%7Cpageprops&piprop=thumbnail&pithumbsize=400"
      + "&ppprop=disambiguation&titles=" + batch.map(encodeURIComponent).join("%7C");
    const r = await fetch(url, {headers:{"Api-User-Agent":WPUA}});
    if(!r.ok) throw new Error("HTTP " + r.status);
    const j = await r.json();
    /* 回來的是「正規化 / 重導向之後」的標題，要自己接回原本問的字 */
    const back = new Map(batch.map(w => [w, w]));
    ((j.query && j.query.normalized) || []).forEach(n => back.set(n.to.toLowerCase(), n.from.toLowerCase()));
    ((j.query && j.query.redirects) || []).forEach(n => {
      const from = back.get(n.from.toLowerCase()) || n.from.toLowerCase();
      back.set(n.to.toLowerCase(), from);
    });
    const got = new Set();
    ((j.query && j.query.pages) || []).forEach(p => {
      const key = back.get(String(p.title || "").toLowerCase());
      if(!key) return;
      got.add(key);
      const dis = p.pageprops && ("disambiguation" in p.pageprops);
      const src = p.thumbnail && p.thumbnail.source;
      if(WPIC[key] === -1) return;                 // 使用者已經說這張不對
      WPIC[key] = (src && !dis && !p.missing) ? src : 0;
    });
    batch.forEach(w => { if(!got.has(w) && WPIC[w] === undefined) WPIC[w] = 0; });
    wpSave();
  }catch(e){
    /* 沒網路、被擋、被限流都走這裡：不寫壞快取，安靜三十秒再說。
       沒有這個冷卻，離線時每翻一張卡就會再打一次。 */
    wpCooldown = Date.now() + 30000;
    console.info("線上圖片：這一批沒抓到（" + e.message + "），三十秒後再試");
  }
  wpBusy = false;
  const cbs = wpDone.splice(0);
  cbs.forEach(f => { try{ f(); }catch(e){} });
  if(wpWaiting.length) setTimeout(wpRun, 250);     // 別一次打太多請求
}

/* ── 單字卡正面 ─────────────────────────────────────────
   卡片是 setCard() 直接改 innerHTML 的，那是 VIEWS.vocab 裡的
   閉包，接不到。用 MutationObserver 看著卡片，換一張畫一次。 */
function wpCurrentWord(){
  if(S.view !== "vocab" || typeof filteredWords !== "function") return null;
  const ws = filteredWords();
  return ws[S.cardIndex[S.level]] || null;
}
function wpCredit(url){
  /* 縮圖網址長這樣：…/commons/thumb/2/23/File_name.jpg/400px-File_name.jpg
     取得檔名就能指回 Commons 的檔案頁，授權寫在那裡。 */
  const m = String(url).match(/\/thumb\/[0-9a-f]\/[0-9a-f]{2}\/([^/]+)/);
  return m ? "https://commons.wikimedia.org/wiki/File:" + m[1] : "";
}
function wpPaint(){
  if(!S.webpic) return;
  const front = document.getElementById("faceFront");
  const w = wpCurrentWord();
  if(!front || !w) return;
  const key = w.w.toLowerCase();
  if(front.querySelector('[data-wp="' + key + '"]')) return;   // 已經畫過這個字
  front.querySelectorAll("[data-wp]").forEach(n => n.remove());
  if(!wpEligible(w)) return;

  const url = wpUrlOf(w);
  const box = document.createElement("div");
  box.className = "webpic";
  box.setAttribute("data-wp", key);
  if(url){
    const credit = wpCredit(url);
    box.innerHTML = `<img src="${esc(url)}" alt="" loading="lazy">
      <div class="webpicbar">
        <span>圖片來自維基媒體${credit ? `　<a href="${esc(credit)}" target="_blank" rel="noreferrer noopener">授權與出處</a>` : ""}</span>
        <button class="webpicx" data-wpbad="${esc(w.w)}" title="這張圖不對，換掉">✕</button>
      </div>`;
    box.querySelector("img").onerror = () => box.remove();
  } else if(WPIC[key] === undefined){
    box.innerHTML = `<div class="webpicwait">找圖中…</div>`;
    wpQueue(wpNeighbors(w), () => { const c = document.querySelector('[data-wp="' + key + '"]'); if(c) c.remove(); wpPaint(); });
  } else {
    return;      // 查過了，維基上沒有適合的圖 —— 不留下任何痕跡
  }
  const ipa = front.querySelector(".ipa");
  const anchor = front.querySelector(".bigword");
  if(ipa) ipa.after(box);
  else if(anchor && anchor.parentElement) anchor.parentElement.after(box);
  else front.appendChild(box);
}
/* 順手把附近的字一起問掉：一次請求五十個，翻下一張就不必再等 */
function wpNeighbors(w){
  const out = [];
  try{
    const ws = filteredWords();
    const at = S.cardIndex[S.level];
    for(let i = at; i < ws.length && out.length < WPMAX; i++)
      if(wpEligible(ws[i])) out.push(ws[i].w);
  }catch(e){}
  if(!out.length) out.push(w.w);
  return out;
}

let wpObs = null;
function wpWatch(){
  const flip = document.getElementById("flip");
  if(!flip) return;
  if(wpObs) wpObs.disconnect();
  wpObs = new MutationObserver(() => wpPaint());
  wpObs.observe(flip, {childList:true, subtree:true});
  wpPaint();
}
const _vocab12 = VIEWS.vocab;
VIEWS.vocab = () => {
  _vocab12();
  if(S.webpic) wpWatch();
};
/* 「這張不對」：記下來，之後不再顯示，也不再問 */
document.addEventListener("click", e => {
  const b = e.target.closest && e.target.closest("[data-wpbad]");
  if(!b) return;
  e.preventDefault();
  WPIC[b.dataset.wpbad.toLowerCase()] = -1;
  wpSave();
  const box = b.closest(".webpic");
  if(box) box.remove();
  toast("已隱藏這張圖，之後不會再抓");
});

/* ── 進度頁：開關 ───────────────────────────────────────── */
const _progress12 = VIEWS.progress;
VIEWS.progress = () => {
  _progress12();
  const c = wpCount();
  const box = document.createElement("div");
  box.innerHTML = `
    <h2 style="margin:26px 0 12px">線上圖片</h2>
    <section class="card">
      <p class="sub" style="margin:0">
        內建的 emoji 只蓋得到 <b>${PICN.toLocaleString()}</b> 個字（另有
        ${PICND.toLocaleString()} 個向同源字借用），因為可用的 emoji 一共只有一千四百個。
        打開這個開關之後，<b>沒有 emoji 的字</b>會去英文維基百科抓那篇文章的首圖，
        顯示在單字卡上，抓過的網址存在本機，同一個字只問一次。</p>
      <p class="sub" style="margin:10px 0 0">
        代價講清楚：<b>維基媒體會知道你查了哪個字、從哪個 IP 查</b>。
        這和「每日新聞」是同一種取捨，所以預設關閉 —— 不按這顆按鈕就完全不會連外。
        圖片版權屬各自的作者，卡片上有指回出處的連結。</p>
      <div class="row" style="margin-top:14px;align-items:center;gap:12px;flex-wrap:wrap">
        <button class="btn ${S.webpic ? "line" : ""}" id="wpOn">${S.webpic ? "關閉線上圖片" : "啟用線上圖片"}</button>
        <span class="faint mono" style="font-size:11.5px">
          已查 ${c.all.toLocaleString()} 個字 · 有圖 ${c.hit.toLocaleString()} · 維基沒圖 ${c.miss.toLocaleString()}${c.hid ? " · 你隱藏了 " + c.hid : ""}</span>
        ${c.all ? `<button class="btn line sm" id="wpClear">清除圖片快取</button>` : ""}
      </div>
    </section>`;
  main.appendChild(box);
  box.querySelector("#wpOn").onclick = () => {
    S.webpic = !S.webpic; save();
    toast(S.webpic ? "已啟用：單字卡會去維基抓圖" : "已關閉，不再連外");
    go("progress");
  };
  const cl = box.querySelector("#wpClear");
  if(cl) cl.onclick = () => {
    WPIC = {}; wpSave();
    toast("圖片快取已清除");
    go("progress");
  };
};

/* ══════════════════════════════════════════════════════════
   附加模組 v6：每日新聞
   ── 從 BBC / CNN 等來源的 RSS 抓幾篇當天的文章回來
   ── 用自己的單字庫分析：難度、生字、句長、可讀性
   ── 直接拿這幾篇出題（聽打、克漏字），生字一鍵排進複習

   為什麼要經過代理：這是一個純前端的頁面，瀏覽器不會讓它直接讀
   別人網站的內容（CORS）。所以抓取一律走 r.jina.ai 或 allorigins，
   代理服務會知道你抓了哪個網址。不想讓第三方知道就別按更新，
   改用「每日一篇」自己貼文章。

   新聞快取存在另一個 localStorage 鍵（eng-lab-news-v1），
   不進 S，也就不會被匯進匯出的進度檔帶著跑。
   ══════════════════════════════════════════════════════════ */

const NEWSKEY = "eng-lab-news-v1";
const NEWSKEEP = 5;                     /* 保留最近幾天 */

/* kind:"rss" 是標準訂閱源；kind:"page" 是直接從版面頁抓連結
   （CNN 的 RSS 從 2023 年就停止更新了，只能從版面頁撈當天的文章）。
   pat 是這個站的文章網址長相，用來從代理回傳的 Markdown 裡撈連結。 */
const NEWSSRC = [
  {id:"bbc-top",   g:"BBC", n:"BBC 頭條",     kind:"rss",  d:"當天最大的幾則",
   u:"https://feeds.bbci.co.uk/news/rss.xml",              pat:/https?:\/\/(?:www\.)?bbc\.co\.uk\/news\/articles\/[a-z0-9]+/gi},
  {id:"bbc-world", g:"BBC", n:"BBC 國際",     kind:"rss",  d:"國際新聞，句子偏長",
   u:"https://feeds.bbci.co.uk/news/world/rss.xml",        pat:/https?:\/\/(?:www\.)?bbc\.co\.uk\/news\/articles\/[a-z0-9]+/gi},
  {id:"bbc-biz",   g:"BBC", n:"BBC 商業",     kind:"rss",  d:"財經字彙密集",
   u:"https://feeds.bbci.co.uk/news/business/rss.xml",     pat:/https?:\/\/(?:www\.)?bbc\.co\.uk\/news\/articles\/[a-z0-9]+/gi},
  {id:"bbc-tech",  g:"BBC", n:"BBC 科技",     kind:"rss",  d:"科技，用字最好懂",
   u:"https://feeds.bbci.co.uk/news/technology/rss.xml",   pat:/https?:\/\/(?:www\.)?bbc\.co\.uk\/news\/articles\/[a-z0-9]+/gi},
  {id:"bbc-sci",   g:"BBC", n:"BBC 科學環境", kind:"rss",  d:"科普，適合練長句",
   u:"https://feeds.bbci.co.uk/news/science_and_environment/rss.xml",
   pat:/https?:\/\/(?:www\.)?bbc\.co\.uk\/news\/articles\/[a-z0-9]+/gi},

  {id:"cnn-top",   g:"CNN", n:"CNN 頭條",     kind:"page", d:"美式用語與縮寫多",
   u:"https://edition.cnn.com/",                           pat:/https?:\/\/edition\.cnn\.com\/20\d\d\/\d\d\/\d\d\/[a-z0-9\/-]+/gi},
  {id:"cnn-world", g:"CNN", n:"CNN 國際",     kind:"page", d:"國際版",
   u:"https://edition.cnn.com/world",                      pat:/https?:\/\/edition\.cnn\.com\/20\d\d\/\d\d\/\d\d\/[a-z0-9\/-]+/gi},
  {id:"cnn-biz",   g:"CNN", n:"CNN 商業",     kind:"page", d:"財經版",
   u:"https://edition.cnn.com/business",                   pat:/https?:\/\/edition\.cnn\.com\/20\d\d\/\d\d\/\d\d\/[a-z0-9\/-]+/gi},

  {id:"npr",       g:"其他", n:"NPR News",     kind:"rss",  d:"美國公共廣播，敘事清楚",
   u:"https://feeds.npr.org/1001/rss.xml",                 pat:/https?:\/\/(?:www\.)?npr\.org\/20\d\d\/\d\d\/\d\d\/[a-z0-9\/-]+/gi},
  {id:"guardian",  g:"其他", n:"The Guardian", kind:"rss",  d:"英式書面語，難度偏高",
   u:"https://www.theguardian.com/world/rss",              pat:/https?:\/\/(?:www\.)?theguardian\.com\/[a-z-]+\/20\d\d\/[a-z]{3}\/\d\d\/[a-z0-9-]+/gi},
  {id:"sky",       g:"其他", n:"Sky News",     kind:"rss",  d:"英國，短句多，好上手",
   u:"https://feeds.skynews.com/feeds/rss/world.xml",      pat:/https?:\/\/news\.sky\.com\/story\/[a-z0-9-]+/gi}
];
/* 影音與圖輯頁沒有內文，撈到也沒用 */
const NEWSSKIP = /\/(video|videos|gallery|live-news|audio|podcasts|weather)\//i;
const NEWSIDX = new Map(NEWSSRC.map(s => [s.id, s]));

function migrate6(){
  if(!S.newsSrc || !S.newsSrc.length) S.newsSrc = ["bbc-top", "cnn-top"];
  if(S.newsPer == null)  S.newsPer  = 2;
  if(S.newsAuto == null) S.newsAuto = 0;
  if(!S.newsRead) S.newsRead = {};
  save();
}

/* 還原進度檔之後，新欄位要補齊，否則 S.newsSrc 之類會是 undefined */
if(typeof bkApply === "function"){
  const _bkApply6 = bkApply;
  bkApply = function(state){
    _bkApply6(state);
    if(typeof migrate5 === "function") migrate5();
    migrate6();
    save();
  };
}

/* ── 快取 ───────────────────────────────────────────────── */
function newsLoad(){
  try{
    const raw = localStorage.getItem(NEWSKEY);
    const o = raw ? JSON.parse(raw) : null;
    return (o && o.days) ? o : {days:{}};
  }catch(e){ return {days:{}}; }
}
function newsStore(o){
  const days = Object.keys(o.days).sort().slice(-NEWSKEEP);
  const trimmed = {days:{}};
  days.forEach(d => trimmed.days[d] = o.days[d]);
  try{ localStorage.setItem(NEWSKEY, JSON.stringify(trimmed)); }
  catch(e){
    /* 空間不足：只留今天，再不行就放棄快取，不要讓整頁壞掉 */
    try{
      const t = today();
      localStorage.setItem(NEWSKEY, JSON.stringify({days:{[t]: (trimmed.days[t] || [])}}));
    }catch(e2){ toast("瀏覽器儲存空間不足，這批新聞沒有存下來"); }
  }
  return trimmed;
}
const newsOf = d => (newsLoad().days[d] || []);

/* ── 抓取 ───────────────────────────────────────────────── */
/* r.jina.ai 回的是 Markdown，前面有幾行標頭；allorigins 回的是原始 HTML */
function readerClean(t){
  let s = String(t);
  s = s.replace(/^(Title|URL Source|Published Time|Warning|Markdown Content):.*$/gmi, "");
  s = s.replace(/!\[[^\]]*\]\([^)]*\)/g, "");            /* 圖片 */
  s = s.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");         /* 連結留文字 */
  s = s.replace(/^\s{0,3}#{1,6}\s*/gm, "");              /* 標題井號 */
  s = s.replace(/^\s*[-*>]\s+/gm, "");
  s = s.replace(/\*\*|__|`/g, "");
  s = s.replace(/\n{3,}/g, "\n\n");
  return s.trim();
}
/* 新聞頁常見的雜訊行：導覽、版權、訂閱區塊 */
const NEWSJUNK = /^(share|sign up|sign in|subscribe|follow us|advertisement|copyright|read more|related|watch|listen|getty images|image source|image caption|more on this story|©)/i;
function newsBody(text, kind){
  const raw = kind === "reader" ? readerClean(text)
            : (/<html|<body|<p[ >]/i.test(text) ? htmlToText(text) : String(text));
  const paras = raw.split(/\n{2,}/)
    .map(p => p.replace(/\s+/g, " ").trim())
    .filter(p => toks(p).length >= 12 && !NEWSJUNK.test(p));
  return paras.join("\n\n").slice(0, 16000);
}
/* r.jina.ai 免登入是每分鐘 20 次，抓太急會拿到 429，所以每次之間留一點間隔 */
const nsWait = ms => new Promise(r => setTimeout(r, ms));
async function newsFetch(url){
  const tries = [
    {u:"https://r.jina.ai/" + url, kind:"reader"},
    {u:"https://api.allorigins.win/raw?url=" + encodeURIComponent(url), kind:"raw"},
    {u:"https://api.codetabs.com/v1/proxy?quest=" + encodeURIComponent(url), kind:"raw"}
  ];
  let last = "";
  for(const t of tries){
    try{
      const res = await fetch(t.u, {redirect:"follow"});
      if(res.status === 429){ last = "代理限流（429），等一分鐘再試"; continue; }
      if(!res.ok){ last = "HTTP " + res.status; continue; }
      const text = await res.text();
      if(text.trim().length < 200){ last = "回傳內容過短"; continue; }
      return {text, kind: t.kind};
    }catch(e){ last = e.message || String(e); }
  }
  throw new Error(last || "抓不到");
}
/* reader 模式的第一行就是標題；RSS 沒給標題時用它 */
function titleFromReader(text){
  const m = String(text).match(/^Title:\s*(.+)$/mi);
  return m ? m[1].trim() : "";
}
/* 從一份 RSS 或版面頁裡找出文章連結。
   RSS 先用 XML 解析（有標題最好）；代理把 XML 轉成 Markdown 時解析不到，
   就退回用這個站的網址長相去撈，標題之後從文章本身取。 */
function newsLinks(src, text, per){
  let items = [];
  if(src.kind === "rss"){
    try{ items = rssItems(text); }catch(e){ items = []; }
  }
  if(!items.length && src.pat){
    const seen = new Set(), out = [];
    for(const u of (String(text).match(src.pat) || [])){
      const clean = u.replace(/[).,]+$/, "");
      if(seen.has(clean)) continue;
      seen.add(clean);
      out.push({title:"", link:clean});
    }
    /* 版面頁會混著舊文章，網址裡就有日期，新的排前面 */
    if(src.kind === "page") out.sort((a, b) => (a.link < b.link ? 1 : a.link > b.link ? -1 : 0));
    items = out;
  }
  const one = src.pat ? new RegExp(src.pat.source, "i") : null;
  return items
    .filter(x => x.link && !NEWSSKIP.test(x.link))
    .filter(x => !one || one.test(x.link))
    .slice(0, per + 4);
}

/* 一次更新：每個來源抓 RSS，取前 n 篇，再逐篇抓內文 */
async function newsRefresh(onStep){
  const day = today();
  const srcs = (S.newsSrc || []).map(id => NEWSIDX.get(id)).filter(Boolean);
  if(!srcs.length) throw new Error("先選至少一個來源");
  const per = Math.max(1, Math.min(3, S.newsPer | 0 || 2));
  const cache = newsLoad();
  const got = (cache.days[day] || []).slice();
  const have = new Set(got.map(a => a.url));
  let tried = 0, added = 0, failed = 0;

  for(const s of srcs){
    onStep(`讀取 ${s.n} 的文章清單…`);
    let items = [];
    try{
      const r = await newsFetch(s.u);
      items = newsLinks(s, r.text, per);
    }catch(e){ failed++; onStep(`${s.n} 的清單抓不到：${e.message}`); continue; }
    if(!items.length){ failed++; onStep(`${s.n} 找不到可以抓的文章連結`); continue; }

    let n = 0;
    for(const it of items){
      if(n >= per) break;
      if(have.has(it.link)) continue;
      tried++;
      onStep(`抓取 ${s.n}：${(it.title || it.link).slice(0, 46)}…`);
      try{
        await nsWait(700);              /* 代理有每分鐘上限，不要一次打太快 */
        const r = await newsFetch(it.link);
        const body = newsBody(r.text, r.kind);
        if(toks(body).length < 120){ failed++; continue; }
        const title = String(it.title || titleFromReader(r.text) || it.link).trim();
        got.push({
          id: s.id + ":" + day + ":" + got.length,
          src: s.id, srcName: s.n, title: title.slice(0, 160),
          url: it.link, at: day, text: body
        });
        have.add(it.link);
        added++; n++;
        cache.days[day] = got;
        newsStore(cache);                 /* 邊抓邊存，中途關掉也不會全白做 */
      }catch(e){ failed++; }
    }
  }
  cache.days[day] = got;
  newsStore(cache);
  return {added, failed, tried, total:got.length};
}

/* ── 分析 ───────────────────────────────────────────────── */
/* 用單字庫的 CEFR 標記 + 平均句長，估一個建議程度。
   這是粗估，不是正式可讀性公式：目的只是讓你知道這篇對你是偏難還是偏簡單。 */
function newsGrade(text){
  const r = analyse(text);
  const sents = splitSents(text);
  const avg = sents.length ? Math.round(toks(text).length / sents.length) : 0;
  const known = r.a + r.b + r.c;
  const hard = known ? (r.c / known) : 0;              /* C1 以上的比例 */
  const mid  = known ? ((r.b + r.c) / known) : 0;
  let lvl = "A2";
  if(hard > 0.16 || avg > 26) lvl = "C1";
  else if(hard > 0.09 || avg > 21 || mid > 0.42) lvl = "B2";
  else if(mid > 0.26 || avg > 16) lvl = "B1";
  return {r, sents, avg, lvl, words: r.total,
          mins: Math.max(1, Math.round(r.total / 180))};
}

/* ── 列表頁 ─────────────────────────────────────────────── */
let newsBusy = false, newsTriedAuto = false;

VIEWS.news = () => {
  const day = S.newsDay && newsOf(S.newsDay).length ? S.newsDay : today();
  const cache = newsLoad();
  const days = Object.keys(cache.days).filter(d => cache.days[d].length).sort().reverse();
  const list = cache.days[day] || [];
  const groups = [];
  NEWSSRC.forEach(s => { if(groups.indexOf(s.g) < 0) groups.push(s.g); });

  main.innerHTML = header("Daily News", "每日新聞",
    `每天按一次更新，從 BBC、CNN 這些來源抓幾篇當天的文章回來，
     用你自己的單字庫分析：這篇對你是幾級、生字有幾個、句子多長，然後直接拿它出題。
     抓取需要經過代理服務（r.jina.ai 或 allorigins），它們會知道你抓了哪個網址。`, false) + `

    <section class="card">
      <div class="between">
        <div>
          <p class="eyebrow">Sources</p>
          <h2 style="margin-top:2px;font-size:18px">來源（可複選）</h2>
        </div>
        <span class="row" style="gap:8px">
          <button class="btn" id="nsGo"${newsBusy ? " disabled" : ""}>抓今天的新聞</button>
        </span>
      </div>
      ${groups.map(g => `<div class="chips" style="margin-top:10px">
        <span class="faint mono" style="font-size:10.5px;align-self:center;min-width:34px">${esc(g)}</span>
        ${NEWSSRC.filter(s => s.g === g).map(s => `<button class="chip-btn" data-src="${s.id}"
          aria-pressed="${(S.newsSrc || []).indexOf(s.id) >= 0}" title="${esc(s.d)}">${esc(s.n)}</button>`).join("")}
      </div>`).join("")}
      <div class="row" style="gap:14px;margin-top:14px;flex-wrap:wrap;align-items:center">
        <label class="ckrow" style="margin:0">每個來源抓
          <select class="inp" id="nsPer" style="width:64px;margin:0 6px;padding:5px 8px">
            ${[1,2,3].map(n => `<option value="${n}"${(S.newsPer|0) === n ? " selected" : ""}>${n}</option>`).join("")}
          </select> 篇</label>
        <label class="ckrow" style="margin:0"><input type="checkbox" id="nsAuto"${S.newsAuto ? " checked" : ""}>
          <span>每天第一次打開這一頁就自動更新（會自動連上代理服務）</span></label>
      </div>
      <p class="faint mono" id="nsStat" style="font-size:11.5px;margin:12px 0 0">${
        list.length ? day + " 已有 " + list.length + " 篇" : "今天還沒抓過"}</p>
    </section>

    ${days.length > 1 ? `<div class="chips" style="margin-top:14px">
      <span class="faint mono" style="font-size:10.5px;align-self:center">歷史</span>
      ${days.map(d => `<button class="chip-btn" data-day="${d}" aria-pressed="${d === day}">
        ${d === today() ? "今天" : d} <span class="mono">${cache.days[d].length}</span></button>`).join("")}
    </div>` : ""}

    ${list.length ? "" : `<p class="muted" style="margin-top:18px">
      這一天沒有文章。按上面的「抓今天的新聞」試一次；如果來源被擋，換一個來源，
      或用「每日一篇」自己貼文章進來。</p>`}

    <div class="artgrid" style="margin-top:16px" id="nsList">${list.length ? list.map(a => {
      const g = newsGrade(a.text);
      const read = S.newsRead[a.url];
      return `<button class="acard" data-art="${esc(a.url)}">
        <span class="row" style="gap:7px">
          <span class="chip lvl">${g.lvl}</span>
          <span class="faint mono" style="font-size:10.5px">${esc(a.srcName)} · ${g.words} 字 · ${g.mins} 分鐘</span>
        </span>
        <b>${esc(a.title)}</b>
        <span class="zh">${esc(a.text.slice(0, 96).replace(/\s+/g, " "))}…</span>
        <span class="best">生字 ${g.r.news.length}　平均句長 ${g.avg}　${read ? "· 已讀" : ""}</span>
      </button>`;
    }).join("") : ""}</div>`;

  main.querySelectorAll("[data-src]").forEach(b => b.onclick = () => {
    const id = b.dataset.src, cur = S.newsSrc || [];
    S.newsSrc = cur.indexOf(id) >= 0 ? cur.filter(x => x !== id) : cur.concat([id]);
    save(); go("news");
  });
  main.querySelectorAll("[data-day]").forEach(b => b.onclick = () => { S.newsDay = b.dataset.day; save(); go("news"); });
  main.querySelectorAll("[data-art]").forEach(b => b.onclick = () => openNews(day, b.dataset.art));
  document.getElementById("nsPer").onchange = e => { S.newsPer = +e.target.value; save(); };
  document.getElementById("nsAuto").onchange = e => { S.newsAuto = e.target.checked ? 1 : 0; save(); };
  document.getElementById("nsGo").onclick = () => runRefresh();

  /* 開啟自動更新且今天還沒抓過，就在進頁面時抓一次 */
  if(S.newsAuto && !newsTriedAuto && !newsBusy && !(cache.days[today()] || []).length){
    newsTriedAuto = true;
    runRefresh();
  }
};

async function runRefresh(){
  if(newsBusy) return;
  const stat = document.getElementById("nsStat");
  const btn = document.getElementById("nsGo");
  newsBusy = true;
  if(btn){ btn.disabled = true; btn.textContent = "抓取中…"; }
  const say = m => { if(stat) stat.textContent = m; };
  try{
    const r = await newsRefresh(say);
    newsBusy = false;
    S.newsDay = today(); save();
    toast(r.added ? "抓到 " + r.added + " 篇" : "沒有抓到新的文章");
    go("news");
    const s2 = document.getElementById("nsStat");
    if(s2) s2.textContent = `新增 ${r.added} 篇${r.failed ? "，失敗 " + r.failed + " 次" : ""}，今天共 ${r.total} 篇`;
  }catch(e){
    newsBusy = false;
    say("失敗：" + (e.message || e) + "　（代理可能被擋，換個來源或稍後再試）");
    if(btn){ btn.disabled = false; btn.textContent = "抓今天的新聞"; }
  }
}

/* ── 單篇 ───────────────────────────────────────────────── */
function openNews(day, url){
  const a = (newsOf(day) || []).find(x => x.url === url);
  if(!a) return go("news");
  const g = newsGrade(a.text);
  const r = g.r;
  const inDict = r.uniq - r.unknownDict;
  const cov = r.uniq ? Math.round(inDict / r.uniq * 100) : 0;
  S.newsRead[a.url] = today(); save();

  main.innerHTML = `
    <div class="topbar"><div>
      <p class="eyebrow">${esc(a.srcName)} · ${esc(a.at)}</p>
      <h1>${esc(a.title)}</h1>
      <p class="sub">估計難度 <b>${g.lvl}</b>　${g.words} 字　約 ${g.mins} 分鐘　平均句長 ${g.avg} 字
        　<a href="${esc(a.url)}" target="_blank" rel="noopener">看原文 ↗</a></p>
    </div><button class="btn line" id="backNews">← 回列表</button></div>

    <div class="statrow">
      <div class="stat"><div class="k">總詞數</div><div class="v">${r.total}</div></div>
      <div class="stat"><div class="k">不同的字</div><div class="v">${r.uniq}</div></div>
      <div class="stat"><div class="k">單字庫查得到</div><div class="v">${cov}<small>%</small></div></div>
      <div class="stat ${r.news.length > 40 ? "hot" : ""}"><div class="k">值得學的生字</div><div class="v">${r.news.length}</div></div>
    </div>

    <div class="deck" style="grid-template-columns:minmax(0,1fr) 300px;margin-top:14px">
      <div>
        <section class="card abody">
          <div class="between" style="margin-bottom:12px">
            <span class="row" style="gap:8px">
              <span class="lg"><i class="sw b1"></i>A1–A2</span>
              <span class="lg"><i class="sw b2"></i>B1–B2</span>
              <span class="lg"><i class="sw b3"></i>C1 以上</span>
              <span class="lg"><i class="sw unk"></i>查不到</span>
            </span>
            ${TTS.ok ? `<button class="btn line sm" id="nsRead">整篇朗讀</button>` : ""}
          </div>
          ${a.text.split(/\n{2,}/).filter(p => p.trim()).map((p, i) => `<div class="para">
            <div class="prow">${speakBtns(p.slice(0, 600), {small:1})}<span class="faint mono">${i + 1}</span></div>
            <p>${markup(p, {band:1})}</p></div>`).join("")}
          <hr class="rule">
          <p class="faint" style="font-size:12px;margin:0">
            文字由 ${esc(a.srcName)} 的網頁擷取而來，版權屬原出版者；這裡只做語言分析與練習用。</p>
        </section>
      </div>
      <div style="display:grid;gap:14px;align-content:start">
        <section class="card">
          <h2 style="font-size:17px">這篇的難度</h2>
          <div class="bandbar">
            <i class="b1" style="width:${pctOf(r.a, r.a + r.b + r.c)}%"></i>
            <i class="b2" style="width:${pctOf(r.b, r.a + r.b + r.c)}%"></i>
            <i class="b3" style="width:${pctOf(r.c, r.a + r.b + r.c)}%"></i>
          </div>
          <p class="faint" style="font-size:12.5px;margin:8px 0 0">
            A1–A2 ${r.a} 字　B1–B2 ${r.b} 字　C1 以上 ${r.c} 字　查不到 ${r.unknownDict} 字。
            平均句長 ${g.avg} 個字${g.avg > 22 ? "，屬於長句型，先斷句再讀。" : "。"}</p>
        </section>
        <section class="card">
          <h2 style="font-size:17px">生字（依出現次數）</h2>
          <p class="sub" style="font-size:12.5px">已排除功能詞與最常見的 500 字。</p>
          <div class="glist" style="max-height:340px;overflow-y:auto">${r.news.slice(0, 40).map(x => `
            <div class="grow">
              <div><b>${esc(x.info.w)}</b>
                <span class="chip lvl" style="margin-left:5px">${esc(x.info.c || "")}</span>
                <span class="faint mono" style="font-size:10.5px">×${x.cnt}</span>
                <div class="faint" style="font-size:12.5px">${esc(x.info.zh || "")}</div></div>
              <span class="row" style="gap:5px">${speakBtns(x.info.w, {small:1})}
                <button class="btn line sm" data-nsrs="${esc(x.info.w)}">加入複習</button></span>
            </div>`).join("") || `<p class="muted" style="font-size:13px">這篇沒有超出你程度的生字。</p>`}</div>
          ${r.news.length ? `<button class="btn sm" id="nsAddAll" style="margin-top:12px">
            把前 20 個都加入複習</button>` : ""}
        </section>
        <section class="card">
          <h2 style="font-size:17px">拿這篇去練</h2>
          <div style="display:grid;gap:8px;margin-top:10px">
            <button class="btn sm" id="nsDict">聽打這篇的句子</button>
            <button class="btn line sm" id="nsCloze">克漏字</button>
            <button class="btn line sm" id="nsLong">看最長的五句</button>
            <button class="btn line sm" id="nsDrop">刪掉這篇</button>
          </div>
        </section>
      </div>
    </div>
    <div id="nsExtra"></div>`;

  document.getElementById("backNews").onclick = () => go("news");
  const addOne = w => {
    const k = S.level + ":" + w;
    const e = S.srs[k] || {box:0, c:0, w:0};
    e.box = Math.min(e.box, 1); e.due = dstr(1);
    S.srs[k] = e; save();
  };
  main.querySelectorAll("[data-nsrs]").forEach(b => b.onclick = () => {
    addOne(b.dataset.nsrs); b.textContent = "已排入"; b.disabled = true;
  });
  const all = document.getElementById("nsAddAll");
  if(all) all.onclick = () => {
    r.news.slice(0, 20).forEach(x => addOne(x.info.w));
    toast("已把 " + Math.min(20, r.news.length) + " 個字排進明天的複習");
  };
  const rd = document.getElementById("nsRead");
  if(rd) rd.onclick = () => speakList(splitSents(a.text).slice(0, 40));

  const sents = splitSents(a.text).filter(s => { const n = toks(s).length; return n >= 6 && n <= 20; });
  document.getElementById("nsDict").onclick = () => {
    if(!sents.length){ toast("找不到長度合適的句子"); return; }
    openCustom("dictate", shuffle(sents).slice(0, 6).map(s => ({en:s, ez:"", w:null})),
      esc(a.srcName) + "：" + a.title.slice(0, 24), "news");
  };
  document.getElementById("nsCloze").onclick = () => {
    const set = articleCloze({body:[a.text]}, 8);
    if(set.length < 3){ toast("這篇能出的克漏字太少"); return; }
    openCustom("cloze", set, esc(a.srcName) + "：" + a.title.slice(0, 24), "news");
  };
  document.getElementById("nsLong").onclick = () => {
    const long = splitSents(a.text).slice().sort((x, y) => toks(y).length - toks(x).length).slice(0, 5);
    document.getElementById("nsExtra").innerHTML = `
      <section class="card" style="margin-top:14px">
        <h2 style="font-size:17px">最長的五句</h2>
        <p class="sub" style="font-size:12.5px">新聞英文的難點多半不是生字，是一句話塞了三件事。
          先找主要動詞，再把插入語和子句拆掉。</p>
        <div class="glist">${long.map(s => `<div class="grow">
          <div style="font-size:14px">${markup(s)}
            <div class="faint mono" style="font-size:10.5px;margin-top:3px">${toks(s).length} 個字</div></div>
          ${speakBtns(s, {small:1})}</div>`).join("")}</div>
      </section>`;
  };
  document.getElementById("nsDrop").onclick = () => {
    const cache = newsLoad();
    cache.days[day] = (cache.days[day] || []).filter(x => x.url !== a.url);
    newsStore(cache);
    toast("已刪掉這篇");
    go("news");
  };
  window.scrollTo({top:0});
}
const pctOf = (n, tot) => tot ? Math.round(n / tot * 100) : 0;

/* ── 總覽頁的入口 ───────────────────────────────────────── */
const _home6 = VIEWS.home;
VIEWS.home = () => {
  _home6();
  const n = newsOf(today()).length;
  const box = document.createElement("div");
  box.innerHTML = `
    <h2 style="margin:26px 0 12px">今天的新聞</h2>
    <div class="modgrid"><button class="modcard" id="homeNews">
      <span class="mono en">Daily News</span>
      <b>每日新聞</b>
      <span class="d">${n ? "今天已抓 " + n + " 篇，點進去分析與出題" : "從 BBC / CNN 抓幾篇當天的文章回來分析"}</span>
    </button></div>`;
  main.appendChild(box);
  document.getElementById("homeNews").onclick = () => go("news");
};

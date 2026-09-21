/* ══════════════════════════════════════════════════════════
   附加模組 v12：線上圖片（找「最相關」的那一張）

   內建的 emoji 只蓋得到 1,473 個字，因為可用的 emoji 一共只有
   1,397 個。要再往上只剩兩條路：打包真實圖片（單檔會從 6.8 MB
   變成幾十 MB，離線隨身版就毀了），或是連外抓。

   這裡做的是後者。v12 第一版直接拿「英文維基那篇文章的首圖」，
   毛病很明顯：blanket 拿到的是羅特列克的油畫、stapler 拿到的是
   一張叫 2017 Zszywacz biurowy 的圖（那張其實是對的，但無從判斷），
   而 program / corner / text 這種常用字的維基頁是消歧義頁，
   一律空白 —— 取樣五十個多益名詞，首圖這條路只成立十一個。

   所以改成三段式，每一段都比上一段貴，只有前一段交不出東西才往下走：

     A. 維基百科批次（一次 25 個字）
        不只拿首圖，拿**整篇文章用到的每一張圖**，再逐一評分。
        Stapler 那篇有 McGill Stapler.jpg、Black Stapler 2024.jpg，
        評分後選出來的比首圖可靠得多。
     B. Wikidata 批次（一次 50 個 qid）
        取 P373 —— 那個概念在 Commons 的分類名。blanket→Blankets、
        invoice→Invoices、forklift→Forklifts。這一步是**閘門**：
        類別名必須對得回這個字，對不回就代表這個概念在 Commons 上
        沒有自己的一區，也就不必再往下搜。
     C. Commons 類別內搜尋（一個字一次請求，只在你正在看那張卡片時）
        gsrsearch=incategory:"Blankets" blanket，搜出來再評分。
        這一段把 blanket、invoice、paycheck、curtain 這些補回來。

   評分（wcScore）是整個模組的核心，判準就一句話：
   **檔名看得出這張圖在拍這個字嗎**。檔名沒提到這個字扣 30 分，
   提到而且在開頭加 50；「Blanket, Texas」這種地名格式扣 26；
   年份扣 18（老文件與畫作）；logo / map / portrait / painting 這類
   字扣 15；多餘的專有名詞每個扣 10（Treasury Casino Brisbane 的
   Casino 與 Brisbane 就是從這裡扣的）。

   評分終究會有選錯的時候，所以卡片上留了兩顆鈕：
   **「換一張」**走到下一個候選（每個字留三張），**✕** 永久隱藏。
   這比「一張定生死」誠實 —— 排序是機器排的，最後一關給人。

   連外的代價沒有變，所以開關還在進度頁最下面；不同的是
   **v12.1 起預設開啟**，第一次會跳一次說明告訴你可以關掉。
   ══════════════════════════════════════════════════════════ */

const WPKEY  = "eng-lab-pic-v2";
const WPAPI  = "https://en.wikipedia.org/w/api.php";
const WDAPI  = "https://www.wikidata.org/w/api.php";
const WCAPI  = "https://commons.wikimedia.org/w/api.php";
/* 維基媒體要求帶一個說得出來歷的 User-Agent。瀏覽器不讓改 User-Agent，
   但他們接受 Api-User-Agent 這個自訂標頭。 */
const WPUA   = "english-lab/2.0 (personal offline vocabulary trainer)";
const WPMAX  = 25;    // A 段一次問幾個字（prop=images 一次只回 500 張，25 個字才不會被截斷）
const WPQMAX = 50;    // B 段一次問幾個 qid（wbgetentities 的上限）
const WPMIN  = 20;    // 候選圖的分數門檻，低於這個就當作沒有圖
const WPTOP  = 3;     // 每個字留幾張備選（卡片上可以「換一張」）
const WPWAIT = 1500;  // C 段兩次請求之間至少隔多久（Commons 的搜尋 API 限流很緊）

/* ══ 快取 ═════════════════════════════════════════════════
   word ->  {c:[網址…], i:目前第幾張}   有圖
            {q:"Q5852", cat:"Blankets"}  A 段沒交出東西，記下往下走要用的線索
            0                            三段都試過了，沒有合適的圖
            -1                           使用者說這張不對
   存的是網址不是圖檔，圖檔本身走瀏覽器快取。 */
let WPIC = {};
function wpLoad(){
  try{ WPIC = JSON.parse(localStorage.getItem(WPKEY) || "{}"); }catch(e){ WPIC = {}; }
}
/* 候選網址不短，存滿一千個字大約半 MB。寫不進去的時候不是直接放棄，
   而是先砍備選（每個字只留一張），再不行才整個倒掉 —— 「查過沒有圖」
   那些記錄最省空間也最值得留，砍到最後才會動到它們。 */
function wpSave(){
  try{ localStorage.setItem(WPKEY, JSON.stringify(WPIC)); return; }catch(e){}
  for(const k in WPIC){
    const v = WPIC[k];
    if(v && v.c && v.c.length > 1) WPIC[k] = {c:[v.c[v.i] || v.c[0]], i:0};
  }
  try{ localStorage.setItem(WPKEY, JSON.stringify(WPIC)); return; }catch(e){}
  for(const k in WPIC) if(WPIC[k] && WPIC[k].c) WPIC[k] = 0;
  try{ localStorage.setItem(WPKEY, JSON.stringify(WPIC)); }catch(e){}
}
wpLoad();

/* v12.1：預設從關閉改成開啟。改預設值不能只動「沒設過的人」——
   舊使用者的 S.webpic 已經是 false 了，所以另外記一個一次性的旗標，
   翻過一次就不再翻，之後關掉就是關掉。 */
function migrate12(){
  if(S.webpic === undefined) S.webpic = true;
  if(!S.webpicSeen){ S.webpic = true; S.webpicSeen = 1; S.webpicNew = 1; }
  save();
}

const wpCount = () => {
  let hit = 0, miss = 0, hid = 0, pend = 0;
  for(const v of Object.values(WPIC)){
    if(v === -1) hid++;
    else if(v === 0) miss++;
    else if(v && v.c) hit++;
    else pend++;
  }
  return {hit, miss, hid, pend, all:hit + miss + hid + pend};
};

/* ══ 這個字值得去找圖嗎 ═══════════════════════════════════ */
/* 單字庫查得到詞性與英文釋義，兩樣都用得上：釋義拿來當搜尋與評分的
   關鍵字，詞性拿來擋掉非名詞。擋非名詞不是潔癖 —— 實測 honest 會
   配到一枚叫 Honest John 的飛彈、negotiate 配到一款叫 Negotiate 的
   字體、deadline 配到一座叫 Deadline Falls 的瀑布，而且分數都很高，
   光靠評分分不出來。 */
let WPV = null;
function wpEntry(w){
  if(!WPV){
    WPV = {};
    try{
      for(const l in VOCAB) for(const it of VOCAB[l]) if(!WPV[it.w]) WPV[it.w] = it;
    }catch(e){ WPV = {}; }
  }
  return WPV[String((w && w.w) || w || "").toLowerCase()] || null;
}
/* 「n.」與「v. / n.」都算名詞；單字庫查不到詞性的字放過去（寧可多找一次）。 */
const wpNounish = pos => !pos || /\bn\./.test(pos);

/* ── 「這個字畫得出來嗎」─────────────────────────────────
   名詞這一關還不夠。實測抽象名詞照樣會抓回**分數很高但完全沒用**的圖：
   start 拿到「新加坡唐人街的起點」、son 拿到「我兒子的名字寫在培養皿上」、
   news 拿到某份報紙的報頭、message 拿到維基的一個介面圖示。
   評分看的是檔名像不像那個字，這些檔名都像 —— 分不出來的是概念本身。

   判準改成看**英文釋義有沒有點到一個實體類別**。單字庫的釋義是 WordNet
   體例的，所以 blanket 寫 bedding、stapler 寫 machine、drawer 寫
   container / furniture、bedroom 寫 room；而 start 寫 beginning、
   news 寫 information、future 寫 time、habit 寫 custom —— 兩邊分得很開。

   下面這張表就是「實體類別」的全部內容，照類別分段，要增刪直接改這裡。
   收錄的判準：**這個詞指得出一個拍得到的東西**。所以收 room 不收 school
   （school 的釋義滿地都是，連 homework 都會沾到）、收 house 不收 home、
   收 rung 不收 step（step 會把 plan 的「a series of steps」放進來）。

   代價是誠實的：`ladder` 靠 rung 過關，`donkey` 因為單字庫給的釋義是
   「民主黨的象徵」而過不了，`warranty`「a written assurance」也過不了。
   寧可少幾個字沒圖，也不要在卡片上放一張會記錯的圖 —— 和 emoji 表
   一開始就定下的取捨同一條。 */
const WPREAL = new Set((
    /* 器物 */ "machine machinery device tool tools instrument implement utensil appliance "
  + "equipment apparatus engine motor weapon gun rifle knife blade needle pin nail screw "
  + "rope wire cable chain lever pump valve pipe tube wheel handle switch lamp lantern "
  + "rung frame rack pole post beam plank rod hook peg "
  + /* 容器 */ "container box carton bag sack basket bottle jar can barrel vessel bucket "
  + "cup mug glass plate bowl tray pot pan dish kettle crate drum tank "
  + /* 交通 */ "vehicle car truck lorry bus boat ship aircraft airplane plane "
  + "train carriage bicycle bike motorcycle cart wagon trailer tractor "
  + /* 家具 */ "furniture seat chair bench stool table desk bed bedding cabinet cupboard "
  + "shelf drawer wardrobe carpet rug curtain blind mirror clock cushion pillow mattress "
  + /* 衣物 */ "garment clothing clothes cloth fabric textile shoe boot hat cap coat jacket "
  + "dress shirt skirt trousers sock glove scarf belt button zipper thread yarn "
  + /* 場所 */ "building house hotel inn hostel shop store market room hall corridor "
  + "structure bridge tower wall fence roof floor window door gate stair staircase "
  + "road street path lane railway platform factory workshop warehouse restaurant cafe "
  + "office kitchen bathroom garden yard farm field forest mountain river lake beach island "
  + /* 生物 */ "animal mammal bird fish insect reptile amphibian creature plant tree shrub bush "
  + "flower blossom grass herb fungus mushroom seed leaf root breed species "
  + /* 食物 */ "food fruit vegetable meat bread cake biscuit pastry meal beverage "
  + "drink liquid soup sauce cheese milk candy sweet spice grain rice noodle "
  + /* 材料 */ "substance material metal steel iron wood timber stone rock brick plastic "
  + "paper powder mineral fibre fiber clay cement sand oil "
  + /* 身體 */ "organ bone muscle limb tissue joint gland tooth "
  + /* 文書 */ "document certificate bill invoice receipt cheque check form card ticket label "
  + "badge stamp coin note notebook book magazine newspaper map poster sign banner"
  ).split(" ").filter(Boolean));
const wpIsReal = t => WPREAL.has(t) || WPREAL.has(t.replace(/s$/, ""));
function wpReal(word){
  if(wpIsReal(word)) return true;                 /* 字本身就是實體類別（rope、street） */
  const e = wpEntry(word);
  if(!e || !e.d) return false;                    /* 查不到釋義就不猜，只有 86 個字走到這裡 */
  return (e.d.toLowerCase().match(/[a-z]{3,}/g) || []).some(wpIsReal);
}

/* 有 emoji 就不必連外；線上圖片是拿來補洞的，不是拿來取代的 */
const wpEligible = w => {
  if(!S.webpic || picOf(w)) return false;
  const k = String((w && w.w) || w || "").toLowerCase();
  if(!/^[a-z][a-z-]{2,19}$/.test(k)) return false;
  const e = wpEntry(k);
  return wpNounish(e && e.pos) && wpReal(k);
};
const wpCur = w => { const v = WPIC[String((w && w.w) || w).toLowerCase()];
  return (v && v.c && v.c.length) ? (v.c[v.i] || v.c[0]) : ""; };
/* 還有下一張候選嗎 —— 走到最後一張就只留 ✕，否則「換一張」按下去
   其實是把圖清掉，那顆鈕就在騙人。 */
const wpMore = w => { const v = WPIC[String((w && w.w) || w).toLowerCase()];
  return !!(v && v.c && v.i < v.c.length - 1); };

/* ══ 候選圖評分 ═══════════════════════════════════════════ */
const WPSTOP = new Set(("a an the of to in on at for with by from into over under and or "
 + "that which who whom whose this these those is are was were be been being am do does did "
 + "has have had not no nor as it its his her their our your my one two some any all each "
 + "such other another more most less least very much many few both either neither "
 + "used using use usually especially typically often something someone person people "
 + "act state quality manner way thing things kind sort type form part piece amount "
 + "make makes making made cause causes causing give gives given take takes "
 + "esp etc eg ie").split(" "));

/* 檔名裡出現這些字，圖片幾乎都不是「這個字的樣子」而是別的東西：
   徽章、地圖、畫作、紀念碑、掃描的老文件、維基自己的介面圖示。 */
const WPJUNK = new Set(("logo icon map maps flag flags coat arms seal crest emblem banner "
 + "postcard poster plaque monument memorial statue grave tomb cemetery church cathedral "
 + "portrait painting drawing engraving etching lithograph sketch cartoon caricature "
 + "banknote coin medal cover album screenshot chart graph ambox disambig "
 + "wikipedia wikimedia commons wiki wiktionary wikiquote nara dpla geograph "
 + "manuscript letterhead facsimile casino stadium arena palace castle "
 + "mascot cheer parade festival protest demo").split(" "));

const wpForms = w => [w, w + "s", w + "es", w.replace(/y$/, "ies"), w.replace(/s$/, "")];

/* 單字庫的英文釋義是 WordNet 體例的，所以**第一個實詞就是上位詞**：
   blanket 是 "bedding that keeps…"、stapler 是 "a machine that inserts…"、
   forklift 是 "industrial vehicle…"。那個詞正是搜尋時最該補上去的關鍵字
   —— 實測 blanket 單獨搜會拿到德州一個叫 Blanket 的小鎮，
   補上 bedding 就變成真的毯子。

   回傳 {q, s}：q 給搜尋用（只能補一個，補多了反而會歪掉 ——
   "invoice payment goods" 搜出來全是美國國會的文件），s 給評分用。 */
function wpCtx(word){
  const e = wpEntry(word);
  const bad = new Set(wpForms(word));
  const seen = new Set(), all = [];
  for(const t of String((e && e.d) || "").toLowerCase().match(/[a-z]{3,}/g) || []){
    if(WPSTOP.has(t) || bad.has(t) || seen.has(t)) continue;
    seen.add(t);
    all.push(t);
  }
  return {q:all[0] || "", s:all.slice().sort((a, b) => b.length - a.length).slice(0, 4)};
}

/* 檔名 -> 分數。原始檔名要保留大小寫，大寫字是判斷專有名詞的線索。 */
function wpScore(title, word, ctx, mime, lead){
  const raw = String(title).replace(/^File:/i, "").replace(/\.[a-z0-9]+$/i, "");
  /* 駝峰與字母數字相連都要先拆開：不拆的話 ReceiptSwiss.jpg 會變成一個
     誰也對不上的 receiptswiss（明明是張收據卻被判「檔名沒提到這個字」），
     而 PostcardMondayMorningInNewYorkCity1907.jpg 的 1907 前面沒有
     單字邊界，年份那一條扣分根本不會觸發，一張 1907 年的明信片就及格了。 */
  const sep = raw.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/([A-Za-z])(\d)/g, "$1 $2");
  const toks = sep.toLowerCase().match(/[a-z]+/g) || [];
  if(!toks.length) return -99;
  const forms = new Set(wpForms(word));
  let s = 0;

  const at = toks.findIndex(t => forms.has(t));
  if(at < 0) s -= 30;                     /* 檔名根本沒提到這個字 */
  else { s += 40; if(at === 0) s += 10; else if(at <= 2) s += 4; }

  let hit = 0;
  for(const c of ctx) if(toks.indexOf(c) >= 0 && hit < 2){ s += 7; hit++; }

  /* 這兩條要扣得比「檔名有這個字」的 50 分還痛，否則
     Blanket, Texas（德州的小鎮）與 Receipt … 1915（老收據）都會及格。 */
  if(/,\s+[A-Z]/.test(raw)) s -= 34;                      /* 「Blanket, Texas」是地名 */
  if(/\b(1[5-9]\d\d|20[0-2]\d)\b/.test(sep)) s -= 26;     /* 年份：老文件、老畫作 */
  if(/\b[A-Z]{3,}[-\s]?\d{3,}\b/.test(raw)) s -= 20;      /* 館藏編號：NARA - 514322 */

  for(const t of toks) if(WPJUNK.has(t) && !forms.has(t)) s -= 15;

  /* 多餘的專有名詞：人名、品牌、地名都從這裡扣 */
  const caps = (sep.match(/(?:^|[\s_\-(])([A-Z][a-z]{2,})/g) || [])
    .map(x => x.replace(/^[\s_\-(]/, "").toLowerCase())
    .filter(t => !forms.has(t) && ctx.indexOf(t) < 0);
  s -= Math.min(30, caps.length * 10);

  s -= Math.min(8, Math.max(0, toks.length - 3));         /* 檔名越短越可能是主體特寫 */

  /* 照片比圖解更像「那個東西的樣子」；svg 多半是圖示或地圖。
     png 不加滿分，因為 Ladder line.png 那種線路圖也是 png。 */
  if(lead) s += 6;                                        /* 首圖是編輯挑過的，同分時讓它贏 */
  if(mime === "image/jpeg") s += 8;
  else if(mime === "image/png") s += 2;
  else if(mime === "image/svg+xml") s -= 10;

  return s;
}
const wpMime = t => /\.jpe?g$/i.test(t) ? "image/jpeg"
  : /\.png$/i.test(t) ? "image/png"
  : /\.svg$/i.test(t) ? "image/svg+xml" : "";

/* ══ 連外 ═════════════════════════════════════════════════ */
let wpBusy = false;
let wpCooldown = 0;          // 抓失敗之後先安靜一下，離線時才不會一直重試
let wpNext = 0;              // C 段的下一次最早可以在什麼時候發
const wpWaiting = [];        // A 段還沒問過的字
const wpDeep = [];           // A 段交白卷、等著走 B/C 段的字
const wpDone = [];           // 一批回來之後要通知誰重畫

async function wpJson(url){
  const r = await fetch(url, {headers:{"Api-User-Agent":WPUA}});
  if(!r.ok) throw new Error("HTTP " + r.status);
  return r.json();
}
const wpChunk = (a, n) => { const o = []; for(let i = 0; i < a.length; i += n) o.push(a.slice(i, i + n)); return o; };
const wpJoin = a => a.map(encodeURIComponent).join("%7C");

function wpQueue(words, cb){
  if(!S.webpic) return;
  let added = 0;
  for(const w of words){
    const k = String(w).toLowerCase();
    const v = WPIC[k];
    if(v === undefined){
      if(wpWaiting.indexOf(k) < 0){ wpWaiting.push(k); added++; }
    } else if(v && !v.c && wpDeep.indexOf(k) < 0){
      wpDeep.push(k); added++;                 /* A 段問過了，排進深挖 */
    }
  }
  if(cb && wpDone.indexOf(cb) < 0) wpDone.push(cb);
  if(added || !wpBusy) wpRun();
}
function wpTell(){
  const cbs = wpDone.splice(0);
  cbs.forEach(f => { try{ f(); }catch(e){} });
}

async function wpRun(){
  if(wpBusy || !S.webpic || Date.now() < wpCooldown) return;
  wpBusy = true;
  try{
    if(wpWaiting.length) await wpStageA(wpWaiting.splice(0, WPMAX));
    else if(wpDeep.length) await wpStageBC();
  }catch(e){
    /* 沒網路、被擋、被限流都走這裡：不寫壞快取，安靜三十秒再說。
       沒有這個冷卻，離線時每翻一張卡就會再打一次。 */
    wpCooldown = Date.now() + 30000;
    console.info("線上圖片：這一批沒抓到（" + e.message + "），三十秒後再試");
  }
  wpBusy = false;
  wpTell();
  if(wpWaiting.length || wpDeep.length) setTimeout(wpRun, 300);   // 別一次打太多請求
}

/* ── A 段：維基百科批次，拿整篇文章的圖再評分 ────────────── */
async function wpStageA(batch){
  /* 回來的是「正規化 / 重導向之後」的標題，要自己接回原本問的字 */
  const back = new Map(batch.map(w => [w, w]));
  const info = {};
  let cont = "", round = 0;
  const base = WPAPI + "?action=query&format=json&formatversion=2&origin=*&redirects=1"
    + "&prop=images%7Cpageimages%7Cpageprops&imlimit=max"
    + "&piprop=thumbnail&pithumbsize=480&ppprop=disambiguation%7Cwikibase_item"
    + "&titles=" + wpJoin(batch);
  while(round++ < 4){
    const j = await wpJson(base + cont);
    const q = j.query || {};
    (q.normalized || []).forEach(n => back.set(n.to.toLowerCase(), n.from.toLowerCase()));
    (q.redirects || []).forEach(n =>
      back.set(n.to.toLowerCase(), back.get(n.from.toLowerCase()) || n.from.toLowerCase()));
    (q.pages || []).forEach(p => {
      const k = back.get(String(p.title || "").toLowerCase());
      if(!k) return;
      const e = info[k] || (info[k] = {imgs:[], lead:"", leadFile:"", dis:0, qid:"", missing:!!p.missing});
      (p.images || []).forEach(i => e.imgs.push(i.title));
      if(p.thumbnail && p.thumbnail.source){ e.lead = p.thumbnail.source; e.leadFile = p.pageimage || ""; }
      const pp = p.pageprops || {};
      if("disambiguation" in pp) e.dis = 1;
      if(pp.wikibase_item) e.qid = pp.wikibase_item;
    });
    /* imlimit=max 一次只回 500 張圖，二十五個字有可能被截斷 */
    if(!j.continue || !j.continue.imcontinue) break;
    cont = "&imcontinue=" + encodeURIComponent(j.continue.imcontinue);
  }

  /* 評分，挑出每個字的前幾名檔名 */
  const want = {};                 // 檔名 -> 1（等一下一次換成縮圖網址）
  const rank = {};                 // 字 -> [檔名…]
  for(const w of batch){
    const e = info[w];
    if(!e || e.missing){ WPIC[w] = 0; continue; }
    /* 消歧義頁沒有代表性的圖（bank、crane、stamp），但它多半有 qid，
       B/C 段還有機會，所以留著線索而不是直接判 0 */
    const ctx = wpCtx(w).s;
    const cand = e.dis ? [] : e.imgs
      .filter(t => /\.(jpe?g|png|gif|webp)$/i.test(t))
      .map(t => ({t, s:wpScore(t, w, ctx, wpMime(t), e.leadFile && t === "File:" + e.leadFile)}))
      .sort((a, b) => b.s - a.s)
      .filter(c => c.s >= WPMIN)
      .slice(0, WPTOP);
    if(WPIC[w] === -1) continue;                        // 使用者已經說這個字的圖不對
    if(cand.length){
      rank[w] = cand.map(c => c.t);
      cand.forEach(c => { want[c.t] = 1; });
    } else if(e.qid){
      /* 只記下線索，**不主動**排進深挖 —— C 段是一個字一次請求，
         一批二十五個字全丟進去就是二十五次 Commons 搜尋，必被限流。
         真正要深挖的只有你正在看的那一個字（wpPaint 會排）。 */
      WPIC[w] = {q:e.qid};
    } else {
      WPIC[w] = 0;
    }
  }

  /* 檔名 -> 480px 縮圖網址，一次 50 個 */
  const files = Object.keys(want);
  const url = {};
  for(const b of wpChunk(files, 50)){
    const j = await wpJson(WPAPI + "?action=query&format=json&formatversion=2&origin=*"
      + "&prop=imageinfo&iiprop=url&iiurlwidth=480&titles=" + wpJoin(b));
    ((j.query || {}).pages || []).forEach(p => {
      const ii = (p.imageinfo || [{}])[0] || {};
      if(ii.thumburl) url[p.title] = ii.thumburl;
    });
  }
  for(const w in rank){
    const list = rank[w].map(t => url[t]).filter(Boolean);
    if(list.length) WPIC[w] = {c:list, i:0};
    else if(WPIC[w] === undefined) WPIC[w] = 0;
  }
  batch.forEach(w => { if(WPIC[w] === undefined) WPIC[w] = 0; });
  wpSave();
}

/* ── B 段：Wikidata 批次拿 P373（Commons 分類名） ─────────
   這一步是閘門。類別名必須對得回這個字（Blankets→blanket），
   對不回就代表這個概念在 Commons 上沒有自己的一區 ——
   honest 的 qid 指到 Honesty，Commons 那一區是一種叫 honesty
   的植物，硬搜只會搜到花。 */
function wpCatOk(cat, word){
  const t = String(cat).toLowerCase().match(/[a-z]+/g) || [];
  const f = new Set(wpForms(word));
  return t.length <= 3 && t.some(x => f.has(x));
}
async function wpStageBC(){
  const need = wpDeep.filter(w => { const v = WPIC[w]; return v && v.q && v.cat === undefined; });
  if(need.length){
    /* Wikidata 一次問五十個 id 跟問一個一樣貴，所以順手把 A 段留下線索、
       但還沒查過類別的字一起帶上 —— 之後翻到那些卡片就少一次往返。 */
    const spare = Object.keys(WPIC).filter(w =>
      need.indexOf(w) < 0 && WPIC[w] && WPIC[w].q && WPIC[w].cat === undefined);
    const ids = [...new Set(need.concat(spare).map(w => WPIC[w].q))].slice(0, WPQMAX);
    const j = await wpJson(WDAPI + "?action=wbgetentities&format=json&formatversion=2&origin=*"
      + "&props=claims&ids=" + wpJoin(ids));
    const byQ = {};
    for(const q in (j.entities || {})){
      try{ byQ[q] = j.entities[q].claims.P373[0].mainsnak.datavalue.value; }catch(e){}
    }
    for(const w of need.concat(spare)){
      const v = WPIC[w];
      if(ids.indexOf(v.q) < 0) continue;
      const cat = byQ[v.q];
      if(cat && wpCatOk(cat, w)) v.cat = cat;
      else { WPIC[w] = 0; const at = wpDeep.indexOf(w); if(at >= 0) wpDeep.splice(at, 1); }
    }
    wpSave();
    return;
  }

  /* ── C 段：Commons 類別內搜尋。一個字一次請求，而且 Commons 的
     搜尋 API 限流很緊（實測兩秒一次還是會被擋），所以一次只做一個，
     兩次之間隔 WPWAIT，而且只有你正在看的那張卡片會排進來。 */
  const w = wpDeep.find(x => { const v = WPIC[x]; return v && v.cat; });
  if(!w){ wpDeep.length = 0; return; }
  const wait = wpNext - Date.now();
  if(wait > 0) await new Promise(r => setTimeout(r, wait));
  wpNext = Date.now() + WPWAIT;

  const v = WPIC[w], cx = wpCtx(w);
  async function search(srch, min){
    const j = await wpJson(WCAPI + "?action=query&format=json&formatversion=2&origin=*"
      + "&generator=search&gsrnamespace=6&gsrlimit=16&gsrsearch=" + encodeURIComponent(srch)
      + "&prop=imageinfo&iiprop=url%7Cmime&iiurlwidth=480");
    return (((j.query || {}).pages) || []).map(p => {
      const ii = (p.imageinfo || [{}])[0] || {};
      return {u:ii.thumburl, s:wpScore(p.title, w, cx.s, ii.mime)};
    }).filter(c => c.u && c.s >= min).sort((a, b) => b.s - a.s).slice(0, WPTOP);
  }
  /* 在類別裡搜的時候**不要**再補上位詞：類別本身已經把主題框住了，
     多一個關鍵字只會把結果過濾成空的 —— incategory:"Baths" bath 找得到
     十四張，加上 vessel 就變成零張。上位詞留給下面那個不限類別的補救。 */
  let cand = await search('incategory:"' + v.cat + '" ' + w + " filetype:bitmap", WPMIN);
  if(!cand.length && cx.q){
    /* 類別是空的或裡面沒有像樣的圖（Commons 的 Oils 就是這樣），
       退一步不限類別、改用上位詞收斂。少了類別這個錨，雜訊明顯變多
       —— bath 會拿到安大略一個叫 Bath 的小鎮 —— 所以這一關的門檻
       要拉高，只收檔名明顯就在講這個字的那種。 */
    await new Promise(r => setTimeout(r, WPWAIT));
    wpNext = Date.now() + WPWAIT;
    cand = await search(w + " " + cx.q + " filetype:bitmap", WPMIN + 14);
  }

  const at = wpDeep.indexOf(w);
  if(at >= 0) wpDeep.splice(at, 1);
  if(WPIC[w] !== -1) WPIC[w] = cand.length ? {c:cand.map(c => c.u), i:0} : 0;
  wpSave();
}

/* ══ 出處 ═════════════════════════════════════════════════
   縮圖網址長這樣：…/commons/thumb/2/23/File_name.jpg/480px-File_name.jpg
   取得檔名就能指回 Commons 的檔案頁，授權寫在那裡。 */
function wpCredit(url){
  const m = String(url).match(/\/thumb\/[0-9a-f]\/[0-9a-f]{2}\/([^/]+)/);
  return m ? "https://commons.wikimedia.org/wiki/File:" + m[1] : "";
}

/* ══ 單字卡正面 ═══════════════════════════════════════════
   卡片是 setCard() 直接改 innerHTML 的，那是 VIEWS.vocab 裡的
   閉包，接不到。用 MutationObserver 看著卡片，換一張畫一次。 */
function wpCurrentWord(){
  if(S.view !== "vocab" || typeof filteredWords !== "function") return null;
  const ws = filteredWords();
  return ws[S.cardIndex[S.level]] || null;
}
function wpBox(w, key){
  const url = wpCur(w);
  const box = document.createElement("div");
  box.className = "webpic";
  box.setAttribute("data-wp", key);
  if(url){
    const credit = wpCredit(url);
    box.innerHTML = `<img src="${esc(url)}" alt="" loading="lazy">
      <div class="webpicbar">
        <span>圖片來自維基媒體${credit ? `　<a href="${esc(credit)}" target="_blank" rel="noreferrer noopener">授權與出處</a>` : ""}</span>
        <span class="row" style="gap:4px;flex:none">
          ${wpMore(w) ? `<button class="webpicx" data-wpnext="${esc(w.w)}" title="換下一張候選圖">換一張</button>` : ""}
          <button class="webpicx" data-wpbad="${esc(w.w)}" title="這張圖不對，永久隱藏">✕</button>
        </span>
      </div>`;
    box.querySelector("img").onerror = () => wpSkip(w.w, box);
  } else {
    box.innerHTML = `<div class="webpicwait">找圖中…</div>`;
  }
  return box;
}
/* 卡片高度是寫死的 290px（兩面都 position:absolute，翻面才對得起來），
   而 .face 是 flex column —— 圖片塞進去會被壓成六十幾 px，出處那一條
   直接被裁掉。所以有圖的時候整張卡加高，圖本身不准被壓縮。 */
function wpTall(on){
  const flip = document.getElementById("flip");
  if(flip) flip.classList.toggle("webpicon", !!on);
}
function wpPaint(){
  if(!S.webpic) return;
  const front = document.getElementById("faceFront");
  const w = wpCurrentWord();
  if(!front || !w) return;
  const key = w.w.toLowerCase();
  if(front.querySelector('[data-wp="' + key + '"]')) return;   // 已經畫過這個字
  front.querySelectorAll("[data-wp]").forEach(n => n.remove());
  if(!wpEligible(w)){ wpTall(0); return; }

  const v = WPIC[key];
  if(v === 0 || v === -1){ wpTall(0); return; }   // 試過了，或你說過不對 —— 不留下任何痕跡
  const box = wpBox(w, key);
  wpTall(1);
  if(!wpCur(w)){
    /* 這個字連 A 段都還沒問過：順手把後面二十四個字一起問掉（一次請求），
       翻下一張就不必再等。已經問過的字只補它自己 —— 否則每翻一張
       沒圖的卡片就再抓二十五個新字，會一路把整份清單抓完。 */
    wpQueue(WPIC[key] === undefined ? wpNeighbors(w) : [w.w], () => {
      const c = document.querySelector('[data-wp="' + key + '"]');
      if(c) c.remove();
      wpPaint();
    });
  }
  const ipa = front.querySelector(".ipa");
  const anchor = front.querySelector(".bigword");
  if(ipa) ipa.after(box);
  else if(anchor && anchor.parentElement) anchor.parentElement.after(box);
  else front.appendChild(box);
}
/* 順手把附近的字一起問掉：A 段一次二十五個，翻下一張就不必再等 */
function wpNeighbors(w){
  const out = [];
  try{
    const ws = filteredWords();
    const at = S.cardIndex[S.level];
    for(let i = at; i < ws.length && out.length < WPMAX; i++)
      if(wpEligible(ws[i]) && WPIC[ws[i].w.toLowerCase()] === undefined) out.push(ws[i].w);
  }catch(e){}
  if(out.indexOf(w.w) < 0) out.unshift(w.w);
  return out;
}
/* 「換一張」與圖片載入失敗都走這裡：走到下一個候選，走完就當作沒有圖 */
function wpSkip(word, box){
  const k = String(word).toLowerCase();
  const v = WPIC[k];
  if(v && v.c && v.i < v.c.length - 1) v.i++;
  else WPIC[k] = 0;
  wpSave();
  if(box) box.remove();
  wpPaint();
  wpThumbs(true);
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

/* ══ 清單縮圖 ═════════════════════════════════════════════
   單字清單一頁 120 列，全部載入就是 120 次圖片下載、好幾 MB，
   所以用 IntersectionObserver：捲到看得見的那幾列才下載，
   而且只用 A 段已經查到的結果 —— 清單不觸發任何新的連外請求，
   要不然捲一下就是上百次。 */
let wpIO = null;
function wpIOInit(){
  if(wpIO || !window.IntersectionObserver) return;
  wpIO = new IntersectionObserver(es => {
    es.forEach(en => {
      if(!en.isIntersecting) return;
      const n = en.target, url = wpCur(n.dataset.wpt);
      wpIO.unobserve(n);
      if(!url) return;
      const img = document.createElement("img");
      img.src = url; img.alt = ""; img.loading = "lazy";
      img.onerror = () => n.remove();
      n.appendChild(img);
      n.classList.add("on");
    });
  }, {rootMargin:"200px"});
}
/* 清單列 -> 掛一個縮圖占位。force 時連已經掛過的也重畫（換圖之後用）。 */
function wpThumbs(force){
  if(!S.webpic || !main) return;
  wpIOInit();
  if(!wpIO) return;
  const rows = main.querySelectorAll(".wrow, .prow .pmain > .row");
  rows.forEach(row => {
    const b = row.querySelector(":scope > b") || row.querySelector("b");
    if(!b) return;
    const word = (b.textContent || "").trim();
    const old = row.querySelector(".wthumb");
    if(old && !force) return;
    if(old) old.remove();
    if(!wpEligible(word)) return;
    if(!wpCur(word)) return;                 /* 清單不主動連外，只用查過的 */
    const ph = document.createElement("span");
    ph.className = "wthumb";
    ph.dataset.wpt = word.toLowerCase();
    b.insertAdjacentElement("beforebegin", ph);
    wpIO.observe(ph);
  });
}
/* 清單是各頁自己 innerHTML 重畫的（單字頁換頁、多益篩選、單字包切換），
   接不到那些閉包，所以看著 main 重掛。插進去的節點自己帶 class，
   下一輪掃到就跳過，不會無限觸發。 */
let wpListObs = null;
let wpListTimer = 0;
function wpWatchLists(){
  if(!main) return;
  if(wpListObs) wpListObs.disconnect();
  wpListObs = new MutationObserver(() => {
    clearTimeout(wpListTimer);
    wpListTimer = setTimeout(() => wpThumbs(), 60);
  });
  wpListObs.observe(main, {childList:true, subtree:true});
  wpThumbs();
}

/* ══ 接到各頁 ═════════════════════════════════════════════ */
const _vocab12 = VIEWS.vocab;
VIEWS.vocab = () => {
  _vocab12();
  if(S.webpic){ wpWatch(); wpWatchLists(); }
};
["toeic", "packs", "pack"].forEach(v => {
  if(typeof VIEWS[v] !== "function") return;
  const prev = VIEWS[v];
  VIEWS[v] = () => { prev(); if(S.webpic) wpWatchLists(); };
});

document.addEventListener("click", e => {
  const t = e.target.closest && e.target.closest("[data-wpbad], [data-wpnext]");
  if(!t) return;
  e.preventDefault();
  const box = t.closest(".webpic");
  if(t.dataset.wpnext !== undefined){
    wpSkip(t.dataset.wpnext, box);
    return;
  }
  WPIC[t.dataset.wpbad.toLowerCase()] = -1;
  wpSave();
  if(box) box.remove();
  wpThumbs(true);
  toast("已隱藏這張圖，之後不會再抓");
});

/* ══ 第一次的說明 ═════════════════════════════════════════
   預設改成開啟，就有責任講一次「這會連外」，而且要講在
   使用者第一次可能連外之前，不是藏在設定頁裡。 */
function wpNotice(){
  if(!S.webpicNew) return;
  S.webpicNew = 0; save();
  toast("已開啟線上圖片：沒有 emoji 的字會去維基百科找圖，"
    + "所以維基媒體會知道你查了哪個字。進度頁最下面可以關掉。");
}
setTimeout(wpNotice, 1200);

/* ══ 進度頁：開關 ═════════════════════════════════════════ */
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
        開著這個開關的時候，<b>沒有 emoji 的具體名詞</b>會去維基百科與 Wikimedia Commons
        找圖，顯示在單字卡與清單上。每個字留三張候選，卡片上可以按「換一張」或
        <b>✕</b> 永久隱藏；查過的網址存在本機，同一個字只問一次。</p>
      <p class="sub" style="margin:10px 0 0">
        代價講清楚：<b>維基媒體會知道你查了哪個字、從哪個 IP 查</b>。
        這和「每日新聞」是同一種取捨 —— 關掉之後就完全不會連外，
        已經抓到的網址也不會再用。圖片版權屬各自的作者，卡片上有指回出處的連結。</p>
      <div class="row" style="margin-top:14px;align-items:center;gap:12px;flex-wrap:wrap">
        <button class="btn ${S.webpic ? "line" : ""}" id="wpOn">${S.webpic ? "關閉線上圖片" : "啟用線上圖片"}</button>
        <span class="faint mono" style="font-size:11.5px">
          已查 ${c.all.toLocaleString()} 個字 · 有圖 ${c.hit.toLocaleString()} · 找不到 ${c.miss.toLocaleString()}${c.pend ? " · 待深挖 " + c.pend : ""}${c.hid ? " · 你隱藏了 " + c.hid : ""}</span>
        ${c.all ? `<button class="btn line sm" id="wpClear">清除圖片快取</button>` : ""}
      </div>
    </section>`;
  main.appendChild(box);
  box.querySelector("#wpOn").onclick = () => {
    S.webpic = !S.webpic; save();
    toast(S.webpic ? "已啟用：單字卡與清單會去維基找圖" : "已關閉，不再連外");
    go("progress");
  };
  const cl = box.querySelector("#wpClear");
  if(cl) cl.onclick = () => {
    WPIC = {}; wpSave();
    toast("圖片快取已清除");
    go("progress");
  };
};

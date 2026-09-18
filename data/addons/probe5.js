/* 用真實資料跑 v5 / v6 的純邏輯：
   單字包（能不能出成克漏字與四選一）、字根（干擾項夠不夠）、
   新增的對話與文章（欄位、id 不重複、對話排序抽得出五句）、
   以及每日新聞的文字清理（把導覽與版權行濾掉）。 */
const fs = require("fs");
const path = require("path");
const HERE = __dirname;
const j = n => JSON.parse(fs.readFileSync(path.join(HERE, n), "utf8"));

const PACKS = j("wordpacks.json");
const ROOTS = j("roots.json");
const DLG_OLD = j("dialogues.json");
const DLG_NEW = j("dialogues-more.json");
const ART_NEW = j("reading-more3.json");
const ART_OLD = ["reading-a2", "reading-b1", "reading-b2", "reading-c1",
                 "reading-more1", "reading-more2"].flatMap(f => j(f + ".json"));

const toks = s => String(s).trim().split(/\s+/).filter(Boolean);
const normTok = s => String(s).toLowerCase().replace(/[^a-z0-9']/g, "");
/* clozeIdx 的近似版：例句裡找不找得到這個字（允許常見的變化形）*/
function formsOf(w){
  /* 和 normTok 一樣把連字號等符號去掉，follow-up 才比對得到 follow-up */
  const b = normTok(w);
  const out = [b];
  out.push(b + "s", b + "es", b + "ed", b + "d", b + "ing");
  if(/e$/.test(b)) out.push(b.slice(0, -1) + "ing");
  if(/y$/.test(b)) out.push(b.slice(0, -1) + "ies", b.slice(0, -1) + "ied");
  return out;
}
const inSentence = (sent, w) => {
  const f = new Set(formsOf(w));
  return toks(sent).some(t => f.has(normTok(t)));
};

let bad = 0;
const fail = m => { console.log("  ✗ " + m); bad++; };

/* ── 主題單字包 ─────────────────────────────────────────── */
const PACKW = PACKS.flatMap(p => p.words.map(w => Object.assign({}, w, {pk:p.id})));
console.log("單字包:", PACKS.length, "包 ·", PACKW.length, "字");
const pids = PACKS.map(p => p.id);
if(new Set(pids).size !== pids.length) fail("單字包 id 重複");
PACKS.forEach(p => {
  ["id", "n", "en", "lv", "d", "words"].forEach(k => { if(!p[k]) fail(p.id + " 缺 " + k); });
  if(["A2", "B1", "B2", "C1"].indexOf(p.lv) < 0) fail(p.id + " 程度標記怪異: " + p.lv);
  if(p.words.length < 8) fail(p.id + " 字數太少");

  const seen = new Set();
  p.words.forEach(w => {
    ["w", "ipa", "pos", "zh", "en", "ez"].forEach(k => { if(!w[k]) fail(p.id + " / " + w.w + " 缺 " + k); });
    if(!/^\/.+\/$/.test(w.ipa || "")) fail(p.id + " / " + w.w + " 音標沒有用斜線包起來");
    if(seen.has(w.w)) fail(p.id + " 內有重複的字: " + w.w);
    seen.add(w.w);
    if(w.en && !inSentence(w.en, String(w.w).split(" ")[0]))
      fail(p.id + " / " + w.w + " 的例句裡找不到這個字");
  });

  /* 主題速測要湊得出三個同包、不同中譯的干擾項 */
  const glosses = new Set(p.words.map(w => w.zh));
  if(glosses.size < 4) fail(p.id + " 同包的中譯不夠分辨（干擾項會重複）");

  /* 克漏字：UI 要求至少三題 */
  const clozable = p.words.filter(w => /^[A-Za-z][A-Za-z-]*$/.test(w.w) && w.en && inSentence(w.en, w.w));
  if(clozable.length < 3) fail(p.id + " 可出克漏字的字不足（" + clozable.length + "）");
});
/* 跨主題速測：整體中譯要夠散 */
if(new Set(PACKW.map(w => w.zh)).size < PACKW.length * 0.9)
  fail("跨主題的中譯重複太多");

/* ── 字根字首 ───────────────────────────────────────────── */
console.log("字根:", ROOTS.root.length, "· 字首:", ROOTS.prefix.length, "· 字尾:", ROOTS.suffix.length);
["root", "prefix", "suffix"].forEach(k => {
  if(!ROOTS[k] || !ROOTS[k].length) fail(k + " 是空的");
  ROOTS[k].forEach(r => {
    if(!r.a || !r.zh) fail(k + " 有條目缺 a / zh");
    if(!r.words || r.words.length < 3) fail(r.a + " 例字少於三個");
    r.words.forEach(w => {
      if(!w.w || !w.zh) fail(r.a + " 的例字不完整");
      if(!/^[A-Za-z][A-Za-z -]*$/.test(w.w || "")) fail(r.a + " 的例字不是英文: " + w.w);
    });
  });
});
/* 字根拆解要抽三個「意思不同」的干擾字根 */
ROOTS.root.forEach(r => {
  const others = new Set(ROOTS.root.filter(x => x.a !== r.a && x.zh !== r.zh).map(x => x.zh));
  if(others.size < 3) fail("字根干擾項不足: " + r.a);
  if(!r.words.every(w => w.split)) fail(r.a + " 有例字沒有拆解說明");
});

/* ── 新增的對話 ─────────────────────────────────────────── */
const DLG = DLG_OLD.concat(DLG_NEW);
const dids = DLG.map(d => d.id);
if(new Set(dids).size !== dids.length) fail("對話 id 重複");
DLG_NEW.forEach(d => {
  ["id", "lv", "title", "zh", "scene", "roles", "turns", "patterns", "gloss"].forEach(k => {
    if(!d[k]) fail(d.id + " 缺欄位 " + k);
  });
  /* 列表只畫 A2 / B1 / B2 三組，標成 C1 會整場消失 */
  if(["A2", "B1", "B2"].indexOf(d.lv) < 0) fail(d.id + " 的程度不在列表會顯示的範圍: " + d.lv);
  if(!d.roles.a || !d.roles.b) fail(d.id + " 角色不完整");
  d.turns.forEach(t => {
    if(t.r !== "a" && t.r !== "b") fail(d.id + " 角色代號怪異: " + t.r);
    if(!t.en || !t.zh) fail(d.id + " 有台詞缺英文或中譯");
  });
  ["a", "b"].forEach(r => {
    if(d.turns.filter(t => t.r === r).length < 4) fail(d.id + " 角色 " + r + " 台詞太少");
  });
  if(d.patterns.length < 3) fail(d.id + " 句型卡太少");
  d.patterns.forEach(p => { if(!p.en || !p.zh || !p.note) fail(d.id + " 句型卡不完整"); });
});
/* 對話排序：抽得出連續五句 */
const orderable = DLG.filter(d => d.turns.length >= 6);
console.log("對話:", DLG.length, "場（新增 " + DLG_NEW.length + "）· 可出排序題:", orderable.length);
if(orderable.length < 3) fail("對話排序的題池不足");

/* ── 新增的文章 ─────────────────────────────────────────── */
const AIDS = ART_OLD.concat(ART_NEW).map(a => a.id);
if(new Set(AIDS).size !== AIDS.length) fail("文章 id 重複");
ART_NEW.forEach(a => {
  ["id", "lv", "title", "zh", "tags", "body", "gloss", "quiz"].forEach(k => { if(!a[k]) fail(a.id + " 缺 " + k); });
  if(["A2", "B1", "B2", "C1"].indexOf(a.lv) < 0) fail(a.id + " 程度標記怪異");
  if(a.body.length < 3) fail(a.id + " 段落太少");
  if(a.quiz.length < 3) fail(a.id + " 題目太少");
  a.quiz.forEach(q => {
    if(!q.opts || q.opts.length !== 4) fail(a.id + " 選項不是四個");
    if(!(q.a >= 0 && q.a < 4)) fail(a.id + " 答案索引錯誤");
    if(!q.why) fail(a.id + " 缺解析");
    if(new Set(q.opts).size !== q.opts.length) fail(a.id + " 選項重複");
  });
});
console.log("新文章:", ART_NEW.length, "· 總字數:",
  ART_NEW.reduce((n, a) => n + a.body.reduce((x, p) => x + toks(p).length, 0), 0));

/* ── 每日新聞：文字清理 ─────────────────────────────────── */
const NEWSJUNK = /^(share|sign up|sign in|subscribe|follow us|advertisement|copyright|read more|related|watch|listen|getty images|image source|image caption|more on this story|©)/i;
function readerClean(t){
  let s = String(t);
  s = s.replace(/^(Title|URL Source|Published Time|Warning|Markdown Content):.*$/gmi, "");
  s = s.replace(/!\[[^\]]*\]\([^)]*\)/g, "");
  s = s.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");
  s = s.replace(/^\s{0,3}#{1,6}\s*/gm, "");
  s = s.replace(/^\s*[-*>]\s+/gm, "");
  s = s.replace(/\*\*|__|`/g, "");
  s = s.replace(/\n{3,}/g, "\n\n");
  return s.trim();
}
function newsBody(text){
  const raw = readerClean(text);
  return raw.split(/\n{2,}/)
    .map(p => p.replace(/\s+/g, " ").trim())
    .filter(p => toks(p).length >= 12 && !NEWSJUNK.test(p))
    .join("\n\n").slice(0, 16000);
}
const sample = [
  "Title: Something happened today",
  "URL Source: https://example.com/a",
  "Markdown Content:",
  "![](https://example.com/pic.jpg)",
  "# A heading that is short",
  "Image caption: the prime minister arrives at the summit in the rain this morning",
  "The committee met for three hours on Tuesday and agreed to delay the vote until the "
  + "following week, according to two people familiar with the discussion.",
  "Share this story with a friend right now on every social network you have ever joined",
  "**Read more** on this story from our correspondents in the region and beyond today",
  "A second paragraph that is long enough to survive the filter because it has plenty of words in it."
].join("\n\n");
const cleaned = newsBody(sample);
if(/Title:|URL Source:|Markdown Content:/.test(cleaned)) fail("reader 標頭沒有濾掉");
if(/example\.com/.test(cleaned)) fail("markdown 連結網址沒有濾掉");
if(/^Share this/m.test(cleaned)) fail("分享列沒有濾掉");
if(/^Image caption/m.test(cleaned)) fail("圖說沒有濾掉");
if(!/committee met for three hours/.test(cleaned)) fail("正文段落被誤刪");
if(!/second paragraph/.test(cleaned)) fail("第二段被誤刪");
if(/A heading that is short/.test(cleaned)) fail("太短的標題行應該被長度門檻擋掉");
console.log("新聞清理: 保留", cleaned.split(/\n{2,}/).length, "段");

/* 來源清單：網址不重複，而且每個來源的 pat 要真的比對得到自家的文章網址 */
const labjs = fs.readFileSync(path.join(HERE, "lab-news.js"), "utf8");
const SRC = [
  "https://feeds.bbci.co.uk/news/rss.xml",
  "https://feeds.bbci.co.uk/news/world/rss.xml",
  "https://feeds.bbci.co.uk/news/business/rss.xml",
  "https://feeds.bbci.co.uk/news/technology/rss.xml",
  "https://feeds.bbci.co.uk/news/science_and_environment/rss.xml",
  "https://edition.cnn.com/",
  "https://edition.cnn.com/world",
  "https://edition.cnn.com/business",
  "https://feeds.npr.org/1001/rss.xml",
  "https://www.theguardian.com/world/rss",
  "https://feeds.skynews.com/feeds/rss/world.xml"
];
SRC.forEach(u => { if(labjs.indexOf(u) < 0) fail("lab-news.js 少了來源 " + u); });
if(new Set(SRC).size !== SRC.length) fail("來源網址重複");
/* CNN 的 RSS 從 2023 年就沒更新了，別再放回去 */
if(/rss\.cnn\.com/.test(labjs)) fail("lab-news.js 還在用已經停更的 rss.cnn.com");
console.log("新聞來源:", SRC.length);

/* 網址樣式：抓得到文章、擋得掉影音頁 */
const PAT = {
  bbc:  /https?:\/\/(?:www\.)?bbc\.co\.uk\/news\/articles\/[a-z0-9]+/gi,
  cnn:  /https?:\/\/edition\.cnn\.com\/20\d\d\/\d\d\/\d\d\/[a-z0-9\/-]+/gi,
  npr:  /https?:\/\/(?:www\.)?npr\.org\/20\d\d\/\d\d\/\d\d\/[a-z0-9\/-]+/gi,
  grd:  /https?:\/\/(?:www\.)?theguardian\.com\/[a-z-]+\/20\d\d\/[a-z]{3}\/\d\d\/[a-z0-9-]+/gi,
  sky:  /https?:\/\/news\.sky\.com\/story\/[a-z0-9-]+/gi
};
Object.keys(PAT).forEach(k => {
  if(labjs.indexOf(PAT[k].source) < 0) fail("lab-news.js 的 " + k + " 網址樣式和檢查不一致");
});
const NEWSSKIP = /\/(video|videos|gallery|live-news|audio|podcasts|weather)\//i;
const hit = (re, s) => { const r = new RegExp(re.source, "i"); return r.test(s); };
[["bbc", "https://www.bbc.co.uk/news/articles/cdj43zkjweyo", true],
 ["bbc", "https://www.bbc.co.uk/news/videos/cj06j16vpr5o", false],
 ["cnn", "https://edition.cnn.com/2026/08/28/europe/iceland-eu-referendum-intl", true],
 ["cnn", "https://edition.cnn.com/world", false],
 ["npr", "https://www.npr.org/2026/08/28/1234567/a-story-slug", true],
 ["grd", "https://www.theguardian.com/world/2026/aug/28/a-story-slug", true],
 ["sky", "https://news.sky.com/story/a-story-slug-13456789", true]
].forEach(([k, url, want]) => {
  if(hit(PAT[k], url) !== want) fail("網址樣式判斷錯誤: " + k + " " + url);
});
["https://edition.cnn.com/2026/08/28/world/video/some-clip",
 "https://edition.cnn.com/2026/08/28/style/gallery/some-photos"].forEach(u => {
  if(!NEWSSKIP.test(u)) fail("影音／圖輯頁沒有被擋掉: " + u);
});

/* 版面頁的連結要能照日期由新到舊排 */
const pageLinks = ["https://edition.cnn.com/2026/01/30/world/a",
                   "https://edition.cnn.com/2026/08/28/world/b",
                   "https://edition.cnn.com/2026/06/04/style/c"];
const sorted = pageLinks.slice().sort((a, b) => (a < b ? 1 : a > b ? -1 : 0));
if(sorted[0].indexOf("/2026/08/28/") < 0) fail("版面頁連結沒有把最新的排前面");

console.log(bad ? "\n" + bad + " 個問題" : "\n全部檢查通過");
process.exit(bad ? 1 : 0);

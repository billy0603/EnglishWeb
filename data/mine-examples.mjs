/* 從 Tatoeba 的完整匯出檔挑例句，補給練習範圍裡還缺例句的字。
 * 不呼叫任何付費 API：資料是 Tatoeba 的公開匯出（CC-BY 2.0 FR，要標示來源）。
 *
 * 先下載三個檔到 data/tatoeba/（各自解壓成 .tsv）：
 *   https://downloads.tatoeba.org/exports/per_language/eng/eng_sentences.tsv.bz2
 *   https://downloads.tatoeba.org/exports/per_language/cmn/cmn_sentences.tsv.bz2
 *   https://downloads.tatoeba.org/exports/per_language/eng/eng-cmn_links.tsv.bz2
 *
 * 用法：
 *   node mine-examples.mjs                      挑句子，寫出 examples-tatoeba.jsonl
 *   node mine-examples.mjs --words <file>       只補這些字（預設 pool-missing.txt）
 *   node mine-examples.mjs --sample 20          挑完後印 20 筆出來看
 *   node mine-examples.mjs --merge              併回 vocab-full.js（標記 es="t"）
 *   node mine-examples.mjs --merge-mt <file>   把批次機器翻譯的中譯補進去（標記 es="m"）
 *
 * 為什麼要挑不是隨便抓：Tatoeba 是使用者投稿的句子，長短、難度、專有名詞都很雜。
 * 一個「例句」要能讓人從上下文猜出字義，句子本身就不能比那個字還難，
 * 所以下面用一組分數挑：有中譯最好、長度九個字上下、其他字都是常用字、
 * 少一點 Tom 和 Mary。
 */
import fs from "fs";
import readline from "readline";

const argv = process.argv.slice(2);
const flag = n => argv.includes(n);
const val = (n, d) => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };

const WORDS  = val("--words", "pool-missing.txt");
const OUT    = val("--out", "examples-tatoeba.jsonl");
const SAMPLE = parseInt(val("--sample", "0"), 10);
/* 分數低於這個門檻的就不要了：句子太長、專有名詞太多、其他字比目標字還難。
   寧可少補幾個字，也不要放一句看不懂的例句上去。 */
const MIN    = parseInt(val("--min", "-15"), 10);
const DIR    = "tatoeba";

/* ── OpenCC 簡→繁（台灣用詞）：與 build2.js 同一套字典與作法 ────── */
function loadDict(file){
  const m = new Map();
  for(const line of fs.readFileSync(file, "utf8").split("\n")){
    if(!line || line[0] === "#") continue;
    const [k, v] = line.split("\t");
    if(k && v) m.set(k, v.trim().split(" ")[0]);
  }
  return m;
}
function longestMatch(text, phrases, chars){
  let out = "", i = 0;
  while(i < text.length){
    let hit = null;
    for(let n = Math.min(8, text.length - i); n >= 2; n--){
      const seg = text.substr(i, n);
      if(phrases.has(seg)){ hit = [seg, phrases.get(seg)]; break; }
    }
    if(hit){ out += hit[1]; i += hit[0].length; continue; }
    const c = text[i];
    out += (chars && chars.has(c)) ? chars.get(c) : c;
    i++;
  }
  return out;
}
let s2twp = s => s;
function initOpenCC(){
  const stPhrases = loadDict("STPhrases.txt"), stChars = loadDict("STCharacters.txt");
  const twPhrases = loadDict("TWPhrases.txt"), twVariants = loadDict("TWVariants.txt");
  s2twp = s => {
    if(!s) return s;
    let t = longestMatch(s, stPhrases, stChars);
    t = longestMatch(t, twPhrases, null);
    return t.split("").map(c => twVariants.get(c) || c).join("");
  };
}

/* ── 單字庫 ─────────────────────────────────────────────── */
const VOCAB = new Function(fs.readFileSync("vocab-full.js", "utf8") + "; return VOCAB;")();
const ALL = [].concat(VOCAB.L1, VOCAB.L2, VOCAB.L3);
const META = new Map(ALL.map(e => [e.w, e]));

/* 例句裡「其他的字」如果比目標字還難，這個例句就沒有教學價值。
   常用字＝詞頻六千名內的字，加上功能詞。 */
const COMMON = new Set(ALL.filter(e => (e.f || 9e5) <= 6000).map(e => e.w));
("the a an and or but if of to in on at for with as by from that this these those i you he she it we they " +
 "is am are was were be been being do does did done have has had having will would can could shall should " +
 "may might must not no yes there here what when where who whom whose which why how all any some each " +
 "my your his her its our their me him us them mine yours very too so than then also just only about " +
 "into out up down over under again more most other another such own same s t don didn doesn isn aren wasn " +
 "weren won wouldn couldn shouldn can t let s"
).split(" ").forEach(w => COMMON.add(w));

/* ── 目標字與變化形 ─────────────────────────────────────── */
const want = new Set(fs.readFileSync(WORDS, "utf8").split(/\s+/).filter(Boolean));
const forms = new Map();               /* 表面形 → [原型…] */
const addForm = (f, w) => {
  if(!f || f.length < 2) return;
  const a = forms.get(f);
  if(a){ if(a.indexOf(w) < 0) a.push(w); } else forms.set(f, [w]);
};
for(const w of want){
  if(!META.has(w)) continue;
  addForm(w, w);
  addForm(w + "s", w); addForm(w + "es", w); addForm(w + "ed", w); addForm(w + "d", w);
  addForm(w + "ing", w);
  if(/e$/.test(w)){ addForm(w.slice(0, -1) + "ing", w); }
  if(/y$/.test(w)){ addForm(w.slice(0, -1) + "ies", w); addForm(w.slice(0, -1) + "ied", w); }
  if(/[^aeiou][aeiou][bdgklmnprt]$/.test(w)){          /* plan → planned / planning */
    const dbl = w + w[w.length - 1];
    addForm(dbl + "ed", w); addForm(dbl + "ing", w);
  }
}
console.log("目標字:", want.size, "· 展開後的表面形:", forms.size);

/* ── 不適合出現在單字卡上的句子 ─────────────────────────── */
const BLOCK = /\b(fuck|shit|damn|bitch|sex|sexy|rape|kill(ed|s)?|murder|suicide|drunk|drug|whore|nazi|hell)\b/i;

const tokenize = s => s.split(/\s+/).filter(Boolean);
const bare = t => t.toLowerCase().replace(/[^a-z']/g, "");

function usable(en){
  if(!/^[A-Za-z"'(]/.test(en)) return false;
  if(!/[.!?]["')]?$/.test(en)) return false;
  if(/[0-9]/.test(en)) return false;
  if(/[^\x20-\x7E]/.test(en)) return false;            /* 只收純 ASCII，避免破字 */
  const n = tokenize(en).length;
  if(n < 5 || n > 16) return false;
  if(BLOCK.test(en)) return false;
  return true;
}

/* 分數越高越適合當例句 */
function scoreOf(en, hasZh, target){
  const tk = tokenize(en);
  let s = hasZh ? 50 : 0;
  s -= Math.abs(tk.length - 9) * 1.5;                  /* 九個字上下最好讀 */
  tk.forEach((raw, i) => {
    const b = bare(raw);
    if(!b) return;
    if(i > 0 && /^[A-Z]/.test(raw)) s -= 6;            /* Tom、Mary、地名 */
    if(b !== target && !COMMON.has(b) && !forms.has(b)) s -= 4;
  });
  if(/["()]/.test(en)) s -= 3;
  if(new RegExp("\\b" + target + "\\b", "i").test(en)) s += 3;   /* 原型出現，最好認 */
  return s;
}

/* ── 中譯：先讀 cmn 句子與 eng-cmn 連結 ─────────────────── */
function loadZh(){
  const zh = new Map();                                 /* cmnId → 中文 */
  for(const line of fs.readFileSync(`${DIR}/cmn_sentences.tsv`, "utf8").split("\n")){
    const i1 = line.indexOf("\t"); if(i1 < 0) continue;
    const i2 = line.indexOf("\t", i1 + 1); if(i2 < 0) continue;
    zh.set(line.slice(0, i1), line.slice(i2 + 1).trim());
  }
  const link = new Map();                               /* engId → cmnId */
  for(const line of fs.readFileSync(`${DIR}/eng-cmn_links.tsv`, "utf8").split("\n")){
    const [a, b] = line.split("\t");
    if(!a || !b) continue;
    if(!link.has(a)) link.set(a, b.trim());
  }
  console.log("中文句子:", zh.size, "· 英中對照:", link.size);
  return {zh, link};
}

async function mine(){
  initOpenCC();
  const {zh, link} = loadZh();
  const best = new Map();                               /* 原型 → {en, ez, score} */
  let seen = 0, kept = 0;

  const rl = readline.createInterface({
    input: fs.createReadStream(`${DIR}/eng_sentences.tsv`, {encoding:"utf8"}),
    crlfDelay: Infinity
  });
  for await (const line of rl){
    const i1 = line.indexOf("\t"); if(i1 < 0) continue;
    const i2 = line.indexOf("\t", i1 + 1); if(i2 < 0) continue;
    const id = line.slice(0, i1);
    const en = line.slice(i2 + 1).trim();
    seen++;
    if(!usable(en)) continue;
    const tk = tokenize(en);
    const hits = new Set();
    for(const raw of tk){
      const b = bare(raw);
      const list = b && forms.get(b);
      if(list) list.forEach(w => hits.add(w));
    }
    if(!hits.size) continue;
    const cmnId = link.get(id);
    const zhRaw = cmnId ? zh.get(cmnId) : null;
    for(const w of hits){
      const sc = scoreOf(en, !!zhRaw, w);
      const prev = best.get(w);
      if(!prev || sc > prev.score){ best.set(w, {en, zhRaw, score:sc}); kept++; }
    }
  }
  console.log("掃過英文句子:", seen, "· 更新最佳例句", kept, "次");

  /* 中譯轉繁體（台灣用詞），順便擋掉轉不乾淨的 */
  const rows = [];
  let withZh = 0;
  for(const [w, r] of best){
    let ez = "";
    if(r.zhRaw){
      ez = s2twp(r.zhRaw).replace(/\s+/g, "");
      if(!/[一-鿿]/.test(ez) || ez.length > 60) ez = "";
    }
    if(ez) withZh++;
    rows.push({w, en:r.en, ez, sc:Math.round(r.score)});
  }
  const dropped = rows.filter(r => r.sc < MIN);
  const keepRows = rows.filter(r => r.sc >= MIN);
  keepRows.sort((a, b) => a.w.localeCompare(b.w));
  fs.writeFileSync(OUT, keepRows.map(r => JSON.stringify(r)).join("\n") + "\n");

  const missing = [...want].filter(w => META.has(w) && !best.has(w));
  console.log("\n寫出", keepRows.length, "筆 →", OUT,
    "（品質分數低於", MIN, "被剔除", dropped.length, "筆）");
  console.log("  其中有中譯:", keepRows.filter(r => r.ez).length,
    "· 只有英文:", keepRows.filter(r => !r.ez).length);
  console.log("  仍然找不到句子:", missing.length,
    missing.length ? "（例：" + missing.slice(0, 8).join(" ") + "）" : "");

  if(SAMPLE){
    console.log("\n抽樣:");
    for(const r of keepRows.slice(0, 2000).filter((_, i) => i % Math.ceil(2000 / SAMPLE) === 0).slice(0, SAMPLE)){
      console.log("  " + r.w.padEnd(16) + r.en + (r.ez ? "\n" + " ".repeat(18) + r.ez : "  〔無中譯〕"));
    }
  }
}

function merge(){
  const map = new Map();
  for(const line of fs.readFileSync(OUT, "utf8").split("\n")){
    if(!line.trim()) continue;
    const o = JSON.parse(line);
    map.set(o.w, o);
  }
  let n = 0, nEn = 0;
  for(const lid of Object.keys(VOCAB))
    VOCAB[lid].forEach(e => {
      const o = map.get(e.w);
      if(!o || e.en) return;
      e.en = o.en;
      e.ez = o.ez || "";
      e.es = "t";                                       /* 來源：Tatoeba */
      n++;
      if(!o.ez) nEn++;
    });
  const bands = new Function(fs.readFileSync("vocab-full.js", "utf8") + "; return BANDS;")();
  fs.writeFileSync("vocab-full.js",
    "const BANDS = " + JSON.stringify(bands) + ";\n\n"
    + "const VOCAB = " + JSON.stringify(VOCAB).replace(/\},\{/g, "},\n{")
        .replace(/"(L[123])":\[/g, '\n"$1":[\n') + ";\n");
  console.log("已併入", n, "筆例句（其中", nEn, "筆只有英文、沒有中譯）。");
  console.log("接著執行 node addons/vocab-into-base.js 寫回基底檔。");
}

/* 把批次翻譯的結果（tools/translate-examples.html 產出的 examples-mt.jsonl）
   補進已經有例句、但沒有中譯的字。英文句子不動，只補中譯，
   來源改標 es="m"：句子是人寫的，中譯是機器翻的，兩者可靠度不同。 */
function mergeMT(){
  const file = val("--merge-mt", "examples-mt.jsonl");
  const map = new Map();
  for(const line of fs.readFileSync(file, "utf8").split("\n")){
    if(!line.trim()) continue;
    const o = JSON.parse(line);
    map.set(o.w, o);
  }
  let n = 0, skipped = 0;
  for(const lid of Object.keys(VOCAB))
    VOCAB[lid].forEach(e => {
      const o = map.get(e.w);
      if(!o || !e.en || e.ez) return;          /* 已經有中譯的不動 */
      if(o.en !== e.en){ skipped++; return; }  /* 例句對不上就不要亂填 */
      e.ez = o.ez;
      e.es = "m";
      n++;
    });
  const bands = new Function(fs.readFileSync("vocab-full.js", "utf8") + "; return BANDS;")();
  fs.writeFileSync("vocab-full.js",
    "const BANDS = " + JSON.stringify(bands) + ";\n\n"
    + "const VOCAB = " + JSON.stringify(VOCAB).replace(/\},\{/g, "},\n{")
        .replace(/"(L[123])":\[/g, '\n"$1":[\n') + ";\n");
  console.log("已補上", n, "筆機器翻譯的中譯" + (skipped ? "（例句對不上、跳過 " + skipped + " 筆）" : "") + "。");
  console.log("接著執行 node addons/vocab-into-base.js 寫回基底檔。");
}

if(flag("--merge")) merge();
else if(flag("--merge-mt")) mergeMT();
else await mine();

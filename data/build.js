/* 建置單字庫：CEFR-J / Octanove 分級表 × ECDICT 中文釋義 × OpenCC 簡→繁（台灣用詞）
   輸出 vocab-full.js 供 english-lab.html 使用。 */
const fs = require("fs");

/* ── 1. OpenCC 轉換器（近似 s2twp） ───────────────────────── */
function loadDict(file){
  const m = new Map();
  for(const line of fs.readFileSync(file, "utf8").split("\n")){
    if(!line || line[0] === "#") continue;
    const [k, v] = line.split("\t");
    if(k && v) m.set(k, v.trim().split(" ")[0]);   // 一對多取第一個（OpenCC 預設）
  }
  return m;
}
const stPhrases = loadDict("STPhrases.txt");
const stChars   = loadDict("STCharacters.txt");
const twPhrases = loadDict("TWPhrases.txt");
const twVariants= loadDict("TWVariants.txt");

function longestMatch(text, phrases, chars){
  let out = "", i = 0;
  const maxLen = 8;
  while(i < text.length){
    let hit = null;
    for(let n = Math.min(maxLen, text.length - i); n >= 2; n--){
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
const s2twp = s => {
  if(!s) return s;
  let t = longestMatch(s, stPhrases, stChars);      // 簡 → 繁
  t = longestMatch(t, twPhrases, null);             // 繁 → 台灣用詞
  t = t.split("").map(c => twVariants.get(c) || c).join("");
  return t;
};

/* ── 2. 分級表 ───────────────────────────────────────────── */
function parseCsv(text){
  const rows = []; let row = [], cell = "", q = false;
  for(let i = 0; i < text.length; i++){
    const c = text[i];
    if(q){
      if(c === '"'){ if(text[i+1] === '"'){ cell += '"'; i++; } else q = false; }
      else cell += c;
    } else if(c === '"') q = true;
    else if(c === ","){ row.push(cell); cell = ""; }
    else if(c === "\n"){ row.push(cell); rows.push(row); row = []; cell = ""; }
    else if(c !== "\r") cell += c;
  }
  if(cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
const POS = {noun:"n.", verb:"v.", adjective:"adj.", adverb:"adv.", preposition:"prep.",
  conjunction:"conj.", pronoun:"pron.", determiner:"det.", number:"num.", numeral:"num.",
  interjection:"int.", exclamation:"int.", modal:"aux.", auxiliary:"aux.", article:"det.",
  "modal verb":"aux.", "phrasal verb":"phr.v."};

const graded = new Map();   // word -> {c:CEFR, pos}
function ingest(file, hCol, pCol, cCol){
  const rows = parseCsv(fs.readFileSync(file, "utf8"));
  rows.slice(1).forEach(r => {
    const w = (r[hCol] || "").trim();
    const cefr = (r[cCol] || "").trim().toUpperCase();
    if(!/^[A-Za-z][a-z-]+$/.test(w)) return;               // 只收單字（排除片語、縮寫、多形式）
    if(!/^(A1|A2|B1|B2|C1|C2)$/.test(cefr)) return;
    const key = w.toLowerCase();
    const pos = POS[(r[pCol] || "").trim().toLowerCase()] || "";
    const prev = graded.get(key);
    if(!prev || cefr < prev.c) graded.set(key, {c:cefr, pos:pos || (prev && prev.pos) || ""});
  });
}
ingest("cefrj.csv", 0, 1, 2);
ingest("octanove-vocabulary-profile-c1c2-1.0.csv", 0, 1, 2);
console.log("分級表收錄:", graded.size, "字");

/* ── 3. ECDICT：串流比對，只留需要的字 ───────────────────── */
const need = new Set(graded.keys());
const dict = new Map();
{
  const text = fs.readFileSync("ecdict.csv", "utf8");
  const rows = parseCsv(text);
  const H = rows[0].reduce((o,n,i) => (o[n] = i, o), {});
  for(let i = 1; i < rows.length; i++){
    const r = rows[i];
    const w = (r[H.word] || "").trim().toLowerCase();
    if(!need.has(w) || dict.has(w)) continue;
    dict.set(w, {
      ph: (r[H.phonetic] || "").trim(),
      tr: (r[H.translation] || "").trim(),
      df: (r[H.definition] || "").trim(),
      tag:(r[H.tag] || "").trim(),
      frq:parseInt(r[H.frq] || "0", 10) || 0
    });
  }
}
console.log("ECDICT 命中:", dict.size, "/", need.size);

/* ── 4. 清理釋義 ─────────────────────────────────────────── */
const POSMARK = /^(n|v|vi|vt|adj|adv|prep|conj|pron|art|num|int|aux|abbr|a|ad)\s*\.\s*/i;
function gloss(tr){
  if(!tr) return "";
  const lines = s2twp(tr).split(/\\n|\n/).map(s => s.trim())
    .filter(s => s && !/^[[【]/.test(s));
  if(!lines.length) return "";
  const senses = [];
  for(const ln of lines){
    const body = ln.replace(POSMARK, "").replace(/^[（(][^）)]*[）)]\s*/, "")
      .replace(/[（(][^）)]*[）)]/g, "").trim();
    if(!body) continue;
    // 每個義項最多留兩個近義詞，避免一長串
    const parts = body.split(/\s*[,，、;；]\s*/).filter(Boolean).slice(0, 2);
    senses.push(parts.join("、"));
    if(senses.length >= 2 || senses.join("；").length >= 14) break;   // 最多兩個義項
  }
  let g = senses.join("；").replace(/、+/g, "、").replace(/[、；]+$/, "");
  if(g.length > 18){                       // 在分隔符處切乾淨，不用省略號（省略號留給來源判定）
    const cut = g.slice(0, 18);
    const at = Math.max(cut.lastIndexOf("、"), cut.lastIndexOf("；"));
    g = (at >= 4 ? cut.slice(0, at) : cut).replace(/[、；]+$/, "");
  }
  return g;
}

/* ECDICT 的音標是舊式 ASCII 轉寫（'beisbɒ:l、ә'reindʒ），整理成正規 IPA */
const IPAMAP = {"ә":"ə", ":":"ː", "'":"ˈ", ".":"ˌ", ",":"ˌ", "ˊ":"ˈ", "ɑ":"ɑ", "ɔ":"ɔ"};
const IPA_OK = /^[a-zæɑɒɔəɜɪiʊuʌeɛɐʃʒθðŋɹɾjwhszfvbdgɡkptmnlrxaːˈˌ()·̩˞ -]+$/i;
function fixIpa(ph){
  if(!ph) return "";
  let s = ph.trim().replace(/^\/|\/$/g, "").replace(/^\[|\]$/g, "");
  if(/[\^~*#@=<>{}|\\]/.test(s)) return "";            // 來源損壞
  s = s.split("").map(c => IPAMAP[c] !== undefined ? IPAMAP[c] : c).join("");
  s = s.replace(/\s+/g, " ").trim();
  if(!s || !IPA_OK.test(s)) return "";
  return "/" + s + "/";
}
function endef(df){
  if(!df) return "";
  let d = df.split(/\\n|\n/)[0].trim().replace(/^\d+\.\s*/, "");
  if(d.length > 96) d = d.slice(0, 96).replace(/\s+\S*$/, "") + "…";
  return d;
}

/* ── 5. 讀回原本手寫的 189 個精選字 ──────────────────────── */
const html = fs.readFileSync("../english-lab.html", "utf8");
const src = html.match(/<script>([\s\S]*)<\/script>/)[1];
const CUR = new Function(src.slice(0, src.indexOf("const GRAMMAR")) + "; return VOCAB;")();
const curated = new Map();
for(const lid of Object.keys(CUR))
  CUR[lid].forEach(w => curated.set(w.w.toLowerCase(), {...w, lid}));
console.log("精選字（附例句）:", curated.size);

/* ── 6. 合併輸出 ─────────────────────────────────────────── */
const BAND = {A1:"L1", A2:"L1", B1:"L2", B2:"L2", C1:"L3", C2:"L3"};
const out = {L1:[], L2:[], L3:[]};
let noGloss = 0;

const DROP_POS = new Set(["pron.", "det.", "aux."]);   // 代名詞/限定詞/助動詞不適合當單字卡
/* 純語法詞：釋義只能寫成「在…之間」這類語法說明，不適合做單字卡或配對題。
   然而 / 除非 / 是否 這類連接詞釋義是好的，所以不列入，改由下面的「釋義含省略號」規則過濾。 */
const STOP = new Set(`a an the and or but if as of to in on at by for with from into onto
 than then so such that this these those there here it its be am is are was were been being
 do does did done have has had having will would shall should can could may might must
 not no nor yes too also just only even up down out off over under
 again more most much many some any all both each every other another same own
 who whom whose which what when where why how
 i you he she we they me him her us them my your his their our mine yours ours theirs
 one two three four five six seven eight nine ten pm etc ok okay yeah yep`
 .split(/\s+/).filter(Boolean));
let dropped = 0;
for(const [w, meta] of graded){
  const d = dict.get(w);
  const cur = curated.get(w);
  const zh = cur ? cur.zh : gloss(d && d.tr);
  if(!zh){ noGloss++; continue; }
  if(!cur){
    if(DROP_POS.has(meta.pos) || STOP.has(w)){ dropped++; continue; }
    if(/[a-zA-Z]{4,}/.test(zh)){ dropped++; continue; }        // 釋義夾雜英文
    if(!/[一-鿿]/.test(zh)){ dropped++; continue; }    // 沒有中文
    if(/\.\.\.|…/.test(zh)){ dropped++; continue; }            // 只是語法框架，非釋義
  }
  const lid = cur ? cur.lid : BAND[meta.c];
  const ipa = cur ? cur.ipa : fixIpa(d && d.ph);
  const e = {w, c:meta.c, pos:(cur ? cur.pos : meta.pos) || "", ipa, zh};
  if(cur){ e.g = cur.g; e.en = cur.en; e.ez = cur.ez; e.k = 1; }   // k = 精選
  else { const ed = endef(d && d.df); if(ed) e.d = ed; }
  if(d && d.frq) e.f = d.frq;
  out[lid].push(e);
}
// 精選字若不在分級表內也要保留
for(const [w, cur] of curated){
  if(out[cur.lid].some(e => e.w === w)) continue;
  out[cur.lid].push({w, c:cur.lid === "L1" ? "A2" : cur.lid === "L2" ? "B2" : "C1",
    pos:cur.pos, ipa:cur.ipa, zh:cur.zh, g:cur.g, en:cur.en, ez:cur.ez, k:1});
}

// 排序：精選優先，其次 CEFR，再按詞頻（常用字在前）
const CORD = {A1:1,A2:2,B1:3,B2:4,C1:5,C2:6};
for(const lid of Object.keys(out))
  out[lid].sort((a,b) => (b.k||0)-(a.k||0) || CORD[a.c]-CORD[b.c]
    || ((a.f||99999)-(b.f||99999)) || a.w.localeCompare(b.w));

const json = "const VOCAB = " + JSON.stringify(out)
  .replace(/","/g, '","')
  .replace(/\},\{/g, "},\n{")
  .replace(/"(L[123])":\[/g, '\n"$1":[\n') + ";\n";
fs.writeFileSync("vocab-full.js", json);

console.log("\n無中文釋義而捨棄:", noGloss);
console.log("各級字數:", Object.keys(out).map(l => l + "=" + out[l].length).join("  "),
  "| 總計", Object.values(out).flat().length);
for(const lid of Object.keys(out)){
  const c = {};
  out[lid].forEach(e => c[e.c] = (c[e.c]||0)+1);
  console.log("  " + lid + ":", Object.entries(c).map(([k,v]) => k+"="+v).join(" "),
    "| 精選", out[lid].filter(e=>e.k).length, "| 有英文定義", out[lid].filter(e=>e.d).length,
    "| 有音標", out[lid].filter(e=>e.ipa).length);
}
console.log("輸出檔:", Math.round(fs.statSync("vocab-full.js").size/1024), "KB");

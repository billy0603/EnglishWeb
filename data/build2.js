/* 擴充單字庫
   收錄規則：ECDICT 原型（非變化形）且有中文釋義，並且滿足其一
     (a) 收錄於標準考試字表（zk 中考 / gk 高考 / cet4 / cet6 / ky 考研 / toefl / ielts / gre）
     (b) 詞頻排名在最高頻 30000 名內（COCA frq 與 BNC 取較好者）
   分級：CEFR-J / Octanove 有 CEFR 者以其為準；其餘依詞頻分段。
*/
const fs = require("fs");

/* ── OpenCC 簡→繁（台灣用詞） ─────────────────────────── */
function loadDict(file){
  const m = new Map();
  for(const line of fs.readFileSync(file, "utf8").split("\n")){
    if(!line || line[0] === "#") continue;
    const [k, v] = line.split("\t");
    if(k && v) m.set(k, v.trim().split(" ")[0]);
  }
  return m;
}
const stPhrases = loadDict("STPhrases.txt"), stChars = loadDict("STCharacters.txt");
const twPhrases = loadDict("TWPhrases.txt"), twVariants = loadDict("TWVariants.txt");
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
const s2twp = s => {
  if(!s) return s;
  let t = longestMatch(s, stPhrases, stChars);
  t = longestMatch(t, twPhrases, null);
  return t.split("").map(c => twVariants.get(c) || c).join("");
};

/* ── 釋義 / 音標 / 英文定義的清理（與前版一致） ─────────── */
let usedFallback = false;
const POSMARK = /^(n|v|vi|vt|adj|adv|prep|conj|pron|art|num|int|aux|abbr|a|ad)\s*\.\s*/i;
function gloss(tr){
  if(!tr) return "";
  const raw = s2twp(tr).split(/\\n|\n/).map(s => s.trim()).filter(Boolean);
  let lines = raw.filter(s => !/^[[【]/.test(s));
  if(!lines.length){
    // 只剩 [計] [醫] [經] 這類領域標記的釋義時，去掉標記照用。
    // 少了這個回退，download（[計] 下載）、upload、laptop、firewall 全都會漏掉。
    lines = raw.map(s => s.replace(/^[[【][^\]】]*[\]】]\s*/, "")).filter(Boolean);
    usedFallback = true;
  }
  if(!lines.length) return "";
  const senses = [];
  for(const ln of lines){
    const body = ln.replace(POSMARK, "").replace(/^[（(][^）)]*[）)]\s*/, "")
      .replace(/[（(][^）)]*[）)]/g, "").trim();
    if(!body) continue;
    // 「對…過敏的」「把…歸於」本身就是好釋義，只把省略號正規化，不再剔除
    senses.push(body.replace(/\.\.\./g, "…").split(/\s*[,，、;；]\s*/)
      .filter(Boolean).slice(0, 2).join("、"));
    if(senses.length >= 2 || senses.join("；").length >= 14) break;
  }
  let g = senses.join("；").replace(/、+/g, "、").replace(/[、；]+$/, "");
  if(g.length > 18){
    const cut = g.slice(0, 18);
    const at = Math.max(cut.lastIndexOf("、"), cut.lastIndexOf("；"));
    g = (at >= 4 ? cut.slice(0, at) : cut).replace(/[、；]+$/, "");
  }
  return g;
}
const IPAMAP = {"ә":"ə", ":":"ː", "'":"ˈ", ".":"ˌ", ",":"ˌ", "ˊ":"ˈ"};
const IPA_OK = /^[a-zæɑɒɔəɜɪiʊuʌeɛɐʃʒθðŋɹɾjwhszfvbdgɡkptmnlrxaːˈˌ()·̩˞ -]+$/i;
function fixIpa(ph){
  if(!ph) return "";
  let s = ph.trim().replace(/^\/|\/$/g, "").replace(/^\[|\]$/g, "");
  if(/[\^~*#@=<>{}|\\]/.test(s)) return "";
  s = s.split("").map(c => IPAMAP[c] !== undefined ? IPAMAP[c] : c).join("").replace(/\s+/g, " ").trim();
  return (s && IPA_OK.test(s)) ? "/" + s + "/" : "";
}
function endef(df){
  if(!df) return "";
  let d = df.split(/\\n|\n/)[0].trim().replace(/^\d+\.\s*/, "");
  if(d.length > 84) d = d.slice(0, 84).replace(/\s+\S*$/, "") + "…";
  return d;
}
/* 例句裡出現的往往是變化形（create → created / creates），
   所以查 Tatoeba 時要把 ECDICT exchange 欄位列出的所有詞形都試一遍。
   代碼 0 與 1 指向原型本身，不是可用的表面形式。 */
function surfaceForms(w, exchange){
  const forms = [w];
  (exchange || "").split("/").forEach(part => {
    const i = part.indexOf(":");
    if(i < 0) return;
    const code = part.slice(0, i), val = part.slice(i + 1).trim().toLowerCase();
    if(code === "0" || code === "1") return;
    if(/^[a-z']{2,}$/.test(val) && forms.indexOf(val) < 0) forms.push(val);
  });
  return forms;
}

/* WordNet 定義的開頭代碼可以補出詞性：n 名詞 / v 動詞 / a,s 形容詞 / r 副詞 */
const WNPOS = {n:"n.", v:"v.", a:"adj.", s:"adj.", r:"adv."};
function posFromDef(df){
  const m = (df || "").trim().match(/^([nvasr])[\s.]/);
  return m ? WNPOS[m[1]] : "";
}

/* ── Tatoeba 英中句對（CC-BY 2.0）：人工撰寫、人工翻譯的例句 ── */
/* 只擋真正不適合出現在教材裡的內容。
   原本把 war / die / kill / gun 也擋掉，結果反而讓這些常用字自己拿不到例句 */
const BLOCK = /\b(rape|raped|suicide|damn|hell|shit|fuck|fucking|bastard|whore|bitch|slut|penis|vagina|porn|sex|sexual|nigger)\b/i;
const tatoeba = new Map();       // word -> {en, zh}
if(fs.existsSync("cmn.txt")){
  const cands = new Map();
  for(const line of fs.readFileSync("cmn.txt", "utf8").split("\n")){
    const p = line.split("\t");
    if(p.length < 2) continue;
    const en = p[0].trim(), zh = p[1].trim();
    if(!en || !zh || BLOCK.test(en)) continue;
    const n = en.split(/\s+/).length;
    if(n < 3 || n > 16) continue;                 // 太短沒語境，太長不好背
    const toks = new Set(en.toLowerCase().match(/[a-z']+/g) || []);
    for(const t of toks){
      if(!cands.has(t)) cands.set(t, []);
      const arr = cands.get(t);
      if(arr.length < 12) arr.push({en, zh, n});
    }
  }
  for(const [w, arr] of cands){
    // 挑最短、且該字以完整單詞出現的句子
    const re = new RegExp("\\b" + w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b", "i");
    const hit = arr.filter(s => re.test(s.en)).sort((a,b) => a.n - b.n)[0];
    if(hit) tatoeba.set(w, {en:hit.en, zh:s2twp(hit.zh)});
  }
  console.log("Tatoeba 可用例句:", tatoeba.size, "字");
}

/* ── CSV ─────────────────────────────────────────────── */
function parseCsv(text, sep){
  sep = sep || ",";
  const rows = []; let row = [], cell = "", q = false;
  for(let i = 0; i < text.length; i++){
    const c = text[i];
    if(q){ if(c === '"'){ if(text[i+1] === '"'){ cell += '"'; i++; } else q = false; } else cell += c; }
    else if(c === '"') q = true;
    else if(c === sep){ row.push(cell); cell = ""; }
    else if(c === "\n"){ row.push(cell); rows.push(row); row = []; cell = ""; }
    else if(c !== "\r") cell += c;
  }
  if(cell || row.length){ row.push(cell); rows.push(row); }
  return rows;
}

/* ── 1. 權威 CEFR 分級 ───────────────────────────────── */
const POS = {noun:"n.", verb:"v.", adjective:"adj.", adverb:"adv.", preposition:"prep.",
  conjunction:"conj.", pronoun:"pron.", determiner:"det.", number:"num.", numeral:"num.",
  interjection:"int.", exclamation:"int.", modal:"aux.", auxiliary:"aux.", article:"det."};
const cefr = new Map();
function ingest(file){
  parseCsv(fs.readFileSync(file, "utf8")).slice(1).forEach(r => {
    const w = (r[0] || "").trim().toLowerCase();
    const lv = (r[2] || "").trim().toUpperCase();
    if(!/^[a-z][a-z-]+$/.test(w) || !/^(A1|A2|B1|B2|C1|C2)$/.test(lv)) return;
    const pos = POS[(r[1] || "").trim().toLowerCase()] || "";
    const prev = cefr.get(w);
    if(!prev || lv < prev.c) cefr.set(w, {c:lv, pos:pos || (prev && prev.pos) || ""});
  });
}
ingest("cefrj.csv");
ingest("octanove-vocabulary-profile-c1c2-1.0.csv");
console.log("CEFR 權威分級:", cefr.size, "字");

/* ── 2. 手寫精選字 ───────────────────────────────────── */
const html = fs.readFileSync("../english-lab.html", "utf8");
const src = html.match(/<script>([\s\S]*)<\/script>/)[1];
const OLD = new Function(src.slice(0, src.indexOf("const GRAMMAR")) + "; return VOCAB;")();
const curated = new Map();
for(const lid of Object.keys(OLD))
  OLD[lid].filter(w => w.k).forEach(w => curated.set(w.w, {...w, lid}));
console.log("手寫精選字:", curated.size);

/* ── 3. 掃 ECDICT ────────────────────────────────────── */
const DROP_POS = new Set(["pron.", "det.", "aux."]);
const STOP = new Set(`a an the and or but if as of to in on at by for with from into onto
 than then so such that this these those there here it its be am is are was were been being
 do does did done have has had having will would shall should can could may might must
 not no nor yes too also just only even up down out off over under
 again more most much many some any all both each every other another same own
 who whom whose which what when where why how
 i you he she we they me him her us them my your his their our mine yours ours theirs
 one two three four five six seven eight nine ten pm etc ok okay yeah yep`
 .split(/\s+/).filter(Boolean));
const EXAM = ["zk","gk","cet4","cet6","ky","toefl","ielts","gre"];

/* 29 個 CEFR 常用字，ECDICT 只有 [計] [經] 這類領域釋義且品質很差
   （firewall→放火牆、download→卸載下栽），這裡直接手寫正確釋義 */
const MANUAL = {
  remaining:"剩下的、其餘的", online:"線上的、網路上的", max:"最大值、上限",
  affordable:"負擔得起的、價格合理的", laptop:"筆記型電腦", recycling:"回收、資源回收",
  download:"下載", dating:"約會、交往", illegally:"非法地、違法地", rainforest:"雨林",
  unrelated:"無關的、不相關的", doc:"醫生（口語）；文件檔", globally:"全球地、在全球範圍",
  micro:"微小的、極小的", improperly:"不適當地、不恰當地", correctness:"正確性、得體",
  bourbon:"波本威士忌", cyberspace:"網路空間", attractiveness:"吸引力",
  untreated:"未經處理的、未治療的", broadband:"寬頻", functionality:"功能、功能性",
  tanned:"曬黑的", upload:"上傳", conferencing:"視訊會議", timeliness:"及時性、時效性",
  cashpoint:"自動提款機", nano:"奈米的、極微小的", unclearly:"不清楚地、含糊地",
  // C1 / C2 同樣狀況的字（firewall→放火牆 是來源的錯字）
  firewall:"防火牆", genome:"基因組", autopilot:"自動駕駛裝置", burgeoning:"快速成長的、蓬勃發展的",
  closeness:"親密、接近", compromised:"受損的、被破壞的", dynamically:"動態地",
  facilitation:"促進、協助", intrinsically:"本質上、根本上", intuitively:"直覺地、憑直覺",
  spatially:"在空間上", stretching:"伸展、拉伸", structurally:"結構上",
  unnerving:"令人不安的", echolocation:"回聲定位", aqua:"水；水藍色", "side-step":"迴避、閃避"
};

/* 專有名詞辨識：WordNet 定義的句型 */
const PROPER = [
  /\(\s*\d{3,4}\s*[-–]\s*\d{0,4}\s*\)/,                 // 生卒年 (1911-2004)
  /\((?:Old|New) Testament\)|\(Bible\)/i,
  /\b\d+(?:st|nd|rd|th) President\b/i,
  /\bassassin(?:ated)? of\b/i,
  /^(?:[nv]\.?\s+)?a (?:male|female) given name/i,
  /^(?:[nv]\.?\s+)?a (?:town|city|state|river|province|county|region|island|mountain|lake|village|port|peninsula|bay|desert|gulf|strait|commonwealth|kingdom)\b.{0,40}\b(?:in|of|on)\b/i,
  /^(?:[nv]\.?\s+)?the (?:capital|largest city|second largest city)\b/i,
  /^(?:[nv]\.?\s+)?(?:United States|English|French|German|Italian|Russian|Greek|Roman|Irish|Scottish|Welsh|Spanish|Dutch|Israeli|Chinese|Japanese|Canadian|Australian|Austrian|Swiss|Swedish|Norwegian|Danish|Polish|Hungarian|Czech|Belgian|Portuguese|Brazilian|Indian|Persian|Egyptian|Turkish)\s+\S+(?:\s+\S+)?\s+who\b/i
];
const isProperNoun = def => !!def && PROPER.some(re => re.test(def));

/* 音譯釋義辨識：字在人名表中，且中文只有單一短義項（亨利、邁克爾、約旦） */
const NAMES = new Set(fs.existsSync("names.txt")
  ? fs.readFileSync("names.txt", "utf8").split("\n").map(s => s.trim()).filter(Boolean) : []);
const isTranslit = (w, zh) => NAMES.has(w) && zh.length <= 4 && !/[、；]/.test(zh);

const BAND_CEFR = {A1:"L1", A2:"L1", B1:"L2", B2:"L2", C1:"L3", C2:"L3"};
/* 無 CEFR 者依詞頻分段；標籤只在完全沒有排名時當備援 */
function bandByFreq(rank, tags){
  if(rank && rank <= 3000)  return ["L1", "3K"];
  if(rank && rank <= 8000)  return ["L2", "8K"];
  if(rank && rank <= 15000) return ["L3", "15K"];
  if(rank && rank <= 30000) return ["L3", "30K"];
  if(tags.includes("zk") || tags.includes("cet4")) return ["L2", "EXAM"];
  return ["L3", "EXAM"];
}

const out = {L1:[], L2:[], L3:[]};
const stat = {收錄:0, 無中文釋義:0, 語法詞:0, 釋義品質:0, 拼寫不符:0, 查無英文定義:0, 領域釋義不可靠:0, 專有名詞:0, 音譯釋義:0};

/* ECDICT 索引：以小寫為鍵，讓 april / friday 這種只有大寫條目的字也查得到 */
const rows = parseCsv(fs.readFileSync("ecdict.csv", "utf8"));
const H = rows[0].reduce((o,n,i) => (o[n] = i, o), {});
const ec = new Map();
for(let i = 1; i < rows.length; i++){
  const raw = (rows[i][H.word] || "").trim();
  const key = raw.toLowerCase();
  if(!/^[a-z][a-z-]*$/.test(key)) continue;
  const prev = ec.get(key);
  if(!prev) ec.set(key, {raw, r:rows[i]});
  else if(prev.raw !== key && raw === key) ec.set(key, {raw, r:rows[i]});  // 優先用本來就小寫的條目
}
console.log("ECDICT 索引:", ec.size, "字");

const meta = rec => {
  const r = rec.r;
  const tags = (r[H.tag] || "").trim().split(/\s+/).filter(t => EXAM.includes(t));
  const frq = parseInt(r[H.frq] || "0", 10) || 0;
  const bnc = parseInt(r[H.bnc] || "0", 10) || 0;
  return {tags, rank:(frq && bnc) ? Math.min(frq, bnc) : (frq || bnc || 0),
          inflected:/(^|\/)0:/.test(r[H.exchange] || "")};
};

/* 候選字：手寫精選 ∪ 有 CEFR 分級 ∪ 符合收錄規則的 ECDICT 原型 */
const candidates = new Set();
curated.forEach((_, w) => candidates.add(w));
cefr.forEach((_, w) => candidates.add(w));
for(const [w, rec] of ec){
  if(!/^[a-z]{3,20}$/.test(w)) continue;
  const m = meta(rec);
  if(m.inflected) continue;                       // 只有大宗字彙才排除變化形
  if(!m.tags.length && !(m.rank && m.rank <= 30000)) continue;
  // ECDICT 的正規形式若是大寫（Henry / Reagan / Ashton），多半是專有名詞。
  // 有考試標籤的例外放行 —— Christmas、Russian 這類在字表裡，人名不會在。
  if(rec.raw !== w && !m.tags.length) continue;
  candidates.add(w);
}
console.log("候選字:", candidates.size);

for(const w of candidates){
  const cur = curated.get(w);
  const known = cefr.get(w);
  const rec = ec.get(w);
  const authoritative = !!(cur || known);   // 有權威分級者放寬過濾，不因 ECDICT 的變化形標記而剔除

  // 有分級的字允許連字號與 2 字母（brother-in-law、ad）；大宗字彙維持 3–20 純字母
  if(!(authoritative ? /^[a-z][a-z-]{1,19}$/ : /^[a-z]{3,20}$/).test(w)){ stat.拼寫不符++; continue; }
  if(!cur && STOP.has(w)){ stat.語法詞++; continue; }
  if(!cur && known && DROP_POS.has(known.pos)){ stat.語法詞++; continue; }

  usedFallback = false;
  usedFallback = false;
  let zh = cur ? cur.zh : (rec ? gloss(rec.r[H.translation]) : "");
  // 領域標記釋義品質太差：常用字用手寫的，其餘一概不收
  if(usedFallback && !cur){
    if(MANUAL[w]) zh = MANUAL[w];
    else { stat.領域釋義不可靠++; continue; }
  }
  if(!zh){ stat.無中文釋義++; continue; }
  if(!authoritative && (/[a-zA-Z]{4,}/.test(zh) || !/[一-鿿]/.test(zh))){ stat.釋義品質++; continue; }

  const m = rec ? meta(rec) : {tags:[], rank:0};
  let lid, code;
  if(cur){ lid = cur.lid; code = cur.c; }
  else if(known){ lid = BAND_CEFR[known.c]; code = known.c; }
  else { const b = bandByFreq(m.rank, m.tags); lid = b[0]; code = b[1]; }

  const def = (!cur && rec) ? endef(rec.r[H.definition]) : "";
  // 沒有 CEFR 分級的字必須在 WordNet 有英文定義才收。
  // 純人名（jeremy、marlene、hannah）查不到定義，釋義只是音譯，對背單字毫無用處。
  if(!authoritative && !def){ stat.查無英文定義++; continue; }
  // 有定義但本身是專有名詞（kennedy、reagan），或中文只是音譯（henry→亨利）也要剔除。
  // 有考試標籤者放行 —— 字表不會收人名，但會收 rose、mark、grace 這些同形的真字。
  if(!authoritative && !m.tags.length){
    if(isProperNoun(def)){ stat.專有名詞++; continue; }
    if(isTranslit(w, zh)){ stat.音譯釋義++; continue; }
  }

  const e = {w, c:code,
             // 詞性：CEFR-J 有就用，沒有就從 WordNet 定義的開頭代碼推出來
             pos:(cur ? cur.pos : (known && known.pos) || posFromDef(rec && rec.r[H.definition])) || "",
             ipa:cur ? cur.ipa : (rec ? fixIpa(rec.r[H.phonetic]) : ""), zh};
  if(cur){ e.g = cur.g; e.en = cur.en; e.ez = cur.ez; e.k = 1; }
  else {
    if(def) e.d = def;
    // 先試原形，再試各種變化形
    const forms = surfaceForms(w, rec && rec.r[H.exchange]);
    let t = null;
    for(const f of forms){ t = tatoeba.get(f); if(t) break; }
    if(t){ e.en = t.en; e.ez = t.zh; e.es = "t"; }   // es = 例句來源：t 為 Tatoeba
  }
  if(m.rank) e.f = m.rank;
  if(m.tags.length) e.t = m.tags.join(" ");
  out[lid].push(e);
  stat.收錄++;
}

/* ── 4. 排序與輸出 ───────────────────────────────────── */
const CORD = {A1:1, A2:2, B1:3, B2:4, C1:5, C2:6, "3K":7, "8K":8, "15K":9, "30K":10, EXAM:11};
for(const lid of Object.keys(out))
  out[lid].sort((a,b) => (b.k||0)-(a.k||0) || (CORD[a.c]||99)-(CORD[b.c]||99)
    || ((a.f||999999)-(b.f||999999)) || a.w.localeCompare(b.w));

// 各級實際出現的分級代碼（給前端做篩選籤）
const bands = {};
for(const lid of Object.keys(out)){
  const seen = new Set(out[lid].map(e => e.c));
  bands[lid] = Object.keys(CORD).filter(c => seen.has(c));
}

const js = "const BANDS = " + JSON.stringify(bands) + ";\n\n"
  + "const VOCAB = " + JSON.stringify(out).replace(/\},\{/g, "},\n{")
      .replace(/"(L[123])":\[/g, '\n"$1":[\n') + ";\n";
fs.writeFileSync("vocab-full.js", js);

console.log("\n處理統計:");
Object.entries(stat).forEach(([k,v]) => console.log("  " + k + ":", v));
console.log("\n各級字數:", Object.keys(out).map(l => l + "=" + out[l].length).join("  "),
  "| 總計", Object.values(out).flat().length);
for(const lid of Object.keys(out)){
  const c = {};
  out[lid].forEach(e => c[e.c] = (c[e.c]||0)+1);
  console.log("  " + lid + " " + bands[lid].map(b => b + "=" + c[b]).join(" "));
  console.log("      精選 " + out[lid].filter(e=>e.k).length
    + " | 音標 " + out[lid].filter(e=>e.ipa).length
    + " | 英文釋義 " + out[lid].filter(e=>e.d).length
    + " | 考試標籤 " + out[lid].filter(e=>e.t).length);
}
console.log("\n輸出檔:", Math.round(fs.statSync("vocab-full.js").size/1024), "KB");

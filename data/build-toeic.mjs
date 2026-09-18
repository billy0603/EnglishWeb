/* 多益必考單字 7000 —— 從公開字表組出來，不是抄書
   ═══════════════════════════════════════════════════════════
   坊間的「多益必考單字 7000」是書名，沒有公開的字表可以照抄。
   但是有三份研究者做的、授權開放的字表，加起來就是這件事的骨架：

     TSL  1,250  TOEIC Service List —— 直接從多益語料庫做出來的字表
     BSL  1,744  Business Service List —— 商用英文
     NGSL 2,809  New General Service List —— 一般英文最高頻的核心
                 （另加 52 個補充字：星期、月份、數字）

   三份都是 Browne, Culligan & Phillips 的成果，CC BY-SA 4.0。
   TSL + NGSL 兩份合起來對多益語料的覆蓋率約 99%，BSL 補的是
   商用書信與報告裡才會出現、但多益 Part 6/7 常考的字。

   聯集是 5,2xx 個字，離 7,000 還差一千八百多。差額用本站單字庫
   補：有 CEFR 分級或有考試標籤、詞頻夠前面、字形乾淨的字。
   補進來的字都不是聯集裡任何一個字的變化形（三份字表本身是
   lemma，所以 7,000 指的是 7,000 個「字頭」，不含變化形）。

   用法：
     node data/build-toeic.mjs           產出 addons/toeic7000.json + 補字
     node data/build-toeic.mjs --check   只印統計，不寫檔

   需要 data/toeic-src/ 下的來源檔（見 README「多益 7000」一節）。
   ═══════════════════════════════════════════════════════════ */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(HERE, "toeic-src");
const CHECK = process.argv.includes("--check");
const TARGET = 7000;

const rd = f => fs.readFileSync(path.join(SRC, f), "utf8");
const exists = f => fs.existsSync(path.join(SRC, f));

for(const f of ["TSL_12_stats.csv", "BSL_120_stats.csv", "NGSL_12_stats.csv",
                "TSL_12_lemmatized_for_teaching.csv", "BSL_120_lemmatized_for_teaching.csv",
                "ecdict.csv"]){
  if(!exists(f)){ console.error("缺少來源檔 data/toeic-src/" + f + "（見 README）"); process.exit(1); }
}

/* ── CSV（與 build2.js 同一支） ─────────────────────────── */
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

/* ── OpenCC 簡→繁（台灣用詞），與 build2.js 同一套字典 ──── */
function loadDict(file){
  const m = new Map();
  for(const line of fs.readFileSync(path.join(HERE, file), "utf8").split("\n")){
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

/* ── 釋義 / 音標 / 英文定義的清理（與 build2.js 同一套） ── */
const POSMARK = /^(n|v|vi|vt|adj|adv|prep|conj|pron|art|num|int|aux|abbr|a|ad)\s*\.\s*/i;
function gloss(tr){
  if(!tr) return "";
  const raw = s2twp(tr).split(/\\n|\n/).map(s => s.trim()).filter(Boolean);
  let lines = raw.filter(s => !/^[[【]/.test(s));
  if(!lines.length) lines = raw.map(s => s.replace(/^[[【][^\]】]*[\]】]\s*/, "")).filter(Boolean);
  if(!lines.length) return "";
  const senses = [];
  for(const ln of lines){
    const body = ln.replace(POSMARK, "").replace(/^[（(][^）)]*[）)]\s*/, "")
      .replace(/[（(][^）)]*[）)]/g, "").trim();
    if(!body) continue;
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
const WNPOS = {n:"n.", v:"v.", a:"adj.", s:"adj.", r:"adv."};
const posFromDef = df => { const m = (df || "").trim().match(/^([nvasr])[\s.]/); return m ? WNPOS[m[1]] : ""; };

/* ── 1. 三份字表 ─────────────────────────────────────── */
const norm = s => (s || "").trim().toLowerCase().replace(/ /g, "");
function statList(file, rankCol){
  const rows = parseCsv(rd(file)).slice(1);
  const out = [];
  for(const r of rows){
    const w = norm(r[0]);
    if(!/^[a-z][a-z'-]{1,19}$/.test(w)) continue;
    const rank = parseInt(r[rankCol], 10);
    out.push([w, rank || out.length + 1]);
  }
  return out;
}
const TSL = statList("TSL_12_stats.csv", 1);
const BSL = statList("BSL_120_stats.csv", 1);
const NGSL = statList("NGSL_12_stats.csv", 1);
/* 補充字（星期、月份、數字）：官方檔是「字頭,變化形…」，舊的鏡像檔只有一欄，
   兩種都吃得下 —— 只取第一欄，順手把 BOM 去掉。 */
const SUPFILE = ["SUP_lemmatized.csv", "ngsl_supp.csv"].find(exists);
const SUP = SUPFILE
  ? rd(SUPFILE).replace(/^\uFEFF/, "").split("\n")
      .map(line => norm(line.split(",")[0])).filter(w => /^[a-z]{3,12}$/.test(w))
  : [];

/* 三份字表的排名尺度不同（TSL 到 1250、NGSL 到 2809），
   直接比大小沒有意義，先各自壓成 0–1 的百分位再取最好的那個。 */
const src = new Map();     // word -> {t,b,n, p:最好的百分位}
function add(list, flag){
  const n = list.length;
  list.forEach(([w, rank]) => {
    const p = (rank - 0.5) / n;
    const e = src.get(w) || {t:0, b:0, n:0, s:0, p:1};
    e[flag] = 1;
    if(p < e.p) e.p = p;
    src.set(w, e);
  });
}
add(TSL, "t"); add(BSL, "b"); add(NGSL, "n");
SUP.forEach(w => { const e = src.get(w) || {t:0, b:0, n:0, s:0, p:1}; e.s = 1; if(e.p > 0.55) e.p = 0.55; src.set(w, e); });

console.log("字表 · TSL", TSL.length, "· BSL", BSL.length, "· NGSL", NGSL.length,
            "· 補充", SUP.length, "→ 聯集", src.size);

/* 變化形：teaching 版每列是「字頭, 變化形, 變化形…」。
   補字時要把這些擋掉，7000 才是 7000 個字頭而不是混著 -ed -ing。 */
const inflected = new Set();
for(const f of ["TSL_12_lemmatized_for_teaching.csv", "BSL_120_lemmatized_for_teaching.csv"]){
  for(const line of rd(f).split("\n")){
    if(!line || line.startsWith("#")) continue;
    const cells = line.split(",").map(norm).filter(Boolean);
    cells.slice(1).forEach(w => { if(!src.has(w)) inflected.add(w); });
  }
}
/* NGSL 的 stats 檔沒有變化形欄位，用構詞規則補一組保守的候選 */
for(const [w] of src){
  const add2 = x => { if(!src.has(x)) inflected.add(x); };
  add2(w + "s"); add2(w + "es"); add2(w + "ed"); add2(w + "ing"); add2(w + "ly");
  if(/e$/.test(w)){ add2(w.slice(0, -1) + "ing"); add2(w + "d"); }
  if(/y$/.test(w)){ add2(w.slice(0, -1) + "ies"); add2(w.slice(0, -1) + "ied"); }
}
console.log("字表變化形（補字時排除）:", inflected.size);

/* ── 2. 本站單字庫 ───────────────────────────────────── */
const vocabSrc = fs.readFileSync(path.join(HERE, "vocab-full.js"), "utf8");
const { BANDS, VOCAB } = new Function(vocabSrc + "; return {BANDS, VOCAB};")();
const LV = ["L1", "L2", "L3"];
const lib = new Map();
for(const l of LV) for(const e of VOCAB[l]) if(!lib.has(e.w.toLowerCase())) lib.set(e.w.toLowerCase(), {l, e});
console.log("單字庫:", lib.size, "字");

/* ── 3. ECDICT（補字的釋義、音標；也用來認出專有名詞） ── */
const ecRows = parseCsv(fs.readFileSync(path.join(SRC, "ecdict.csv"), "utf8"));
const H = ecRows[0].reduce((o, n, i) => (o[n] = i, o), {});
const ec = new Map();
for(let i = 1; i < ecRows.length; i++){
  const raw = (ecRows[i][H.word] || "").trim();
  const key = raw.toLowerCase();
  if(!/^[a-z][a-z '-]*$/.test(key)) continue;
  const prev = ec.get(key);
  if(!prev) ec.set(key, {raw, r:ecRows[i]});
  else if(prev.raw !== key && raw === key) ec.set(key, {raw, r:ecRows[i]});
}
console.log("ECDICT:", ec.size, "字");

/* 專有名詞：ECDICT 的正規形式是大寫（London / Smith / Soviet）。
   星期與月份也是大寫，但那是字表明列的補充字，前面已經收進聯集，
   所以這裡一律擋掉不會誤傷。 */
const isProper = w => { const r = ec.get(w); return !!r && r.raw !== w; };

/* 英式拼法：美式那個字已經在名單裡就不要重複收
   （多益的閱讀以美式拼法為主，兩種都收只會讓配對題出現兩張一樣的卡） */
const BRIT = [[/our$/, "or"], [/re$/, "er"], [/ise$/, "ize"], [/ised$/, "ized"],
  [/isation$/, "ization"], [/yse$/, "yze"], [/logue$/, "log"], [/ll(ing|ed|er)$/, "l$1"],
  [/ae/, "e"], [/oe/, "e"], [/mme$/, "m"], [/ce$/, "se"]];
const EXTRA_BRIT = {defence:"defense", sceptical:"skeptical", cheque:"check", tyre:"tire",
  grey:"gray", aluminium:"aluminum", storey:"story", plough:"plow", draught:"draft",
  kerb:"curb", jewellery:"jewelry", moustache:"mustache", pyjamas:"pajamas",
  aeroplane:"airplane", whilst:"while", amongst:"among", cosy:"cozy", gaol:"jail",
  mum:"mom", maths:"math", pretence:"pretense", speciality:"specialty", axe:"ax"};
function britOf(w){
  if(EXTRA_BRIT[w]) return EXTRA_BRIT[w];
  for(const [re, to] of BRIT){ if(re.test(w)) return w.replace(re, to); }
  return "";
}

/* ── 4. 不當成「單字」的字 ───────────────────────────── */
/* NGSL 是語料庫字表，前一百名幾乎都是 the / of / to 這種功能詞。
   它們當然「必考」，但沒有人會拿 the 來背，卡片上也寫不出有意義的
   釋義（ECDICT 給的是「那」）。單字庫本來就把這些擋在外面
   （build2.js 的 STOP），這裡沿用同一份，7000 就是 7000 個實詞。
   另外擋掉構詞用的詞素（pre- multi- semi-）與數字。 */
const STOP = new Set(`a an the and or but if as of to in on at by for with from into onto
 than then so such that this these those there here it its be am is are was were been being
 do does did done have has had having will would shall should can could may might must
 not no nor yes too also just only even up down out off over under
 again more most much many some any all both each every other another same own
 who whom whose which what when where why how
 i you he she we they me him her us them my your his their our mine yours ours theirs
 myself yourself himself herself itself ourselves yourselves themselves
 something anything nothing everything someone anyone everyone somebody anybody
 nobody everybody whatever whoever whenever wherever however
 one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen
 sixteen seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety
 hundred thousand million billion trillion quadrillion quintillion
 first second third fourth fifth last least few several none
 pm am etc ok okay yeah yep yea nope
 pre post multi semi non anti inter intra sub super neo quasi macro micro auto mono bi tri
 ex per via vs cos aka`
 .split(/\s+/).filter(Boolean));
/* ECDICT 只給詞素或縮寫標記的條目，補進來也是空卡片 */
const BAD_GLOSS = /^(pref|suf|pl|abbr|art|aux|conj|pron|num)\b|^[a-z]+ *$/i;
/* 字表尾巴上的統計 / 數學術語，出現在多益卷子的機率比出現在
   高中數學課本還低，收進來只是讓 7000 這個數字好看 */
const DROPW = new Set(["tuple", "ordinate", "washbowl", "stochastic", "histogram",
  "denominate", "monopolist", "covariance", "quantile", "eigenvalue"]);

/* 變化形第二道：ECDICT 的 exchange 欄位會指出原型（0:lemma）。
   known → know、better → good 這種不規則變化靠構詞規則抓不到。 */
function lemmaOf(w){
  const rec = ec.get(w);
  if(!rec) return "";
  const m = (rec.r[H.exchange] || "").match(/(?:^|\/)0:([a-z']+)/i);
  return m ? m[1].toLowerCase() : "";
}

/* ── 5. 差額：從單字庫補到 7000 ───────────────────────── */
const TAGOK = new Set(["cet4", "cet6", "ielts", "toefl", "ky", "gk", "zk"]);
const CEFR_ORD = {A1:0, A2:1, B1:2, B2:3, C1:4};
const chosen = new Map();     // word -> {t,b,n,s,f, p, l, e}
for(const [w, m] of src){
  if(STOP.has(w) || DROPW.has(w)) continue;
  const hit = lib.get(w);
  chosen.set(w, {...m, f:0, l:hit ? hit.l : "", e:hit ? hit.e : null});
}
console.log("字表扣掉功能詞與詞素後:", chosen.size);

const fill = [];
for(const l of LV) for(const e of VOCAB[l]){
  const w = e.w.toLowerCase();
  if(chosen.has(w) || inflected.has(w) || STOP.has(w) || DROPW.has(w)) continue;
  if(!/^[a-z]{3,14}$/.test(w) || !e.zh) continue;
  if(isProper(w)) continue;
  const lem = lemmaOf(w);
  if(lem && lem !== w && (chosen.has(lem) || lib.has(lem))) continue;   // known → know
  const am = britOf(w);
  if(am && am !== w && (chosen.has(am) || lib.has(am))) continue;
  const graded = CEFR_ORD[e.c] !== undefined;
  const tagged = (e.t || "").split(" ").some(t => TAGOK.has(t));
  if(!graded && !tagged) continue;
  fill.push({w, l, e, c:graded ? CEFR_ORD[e.c] : 5, f:e.f || 9e5});
}
/* 排序：有 CEFR 分級的先（那是給學習者用的字表，冷僻字不會在裡面），
   同一級之內比詞頻。差額不夠才輪到只有考試標籤的字。 */
fill.sort((a, b) => (a.c - b.c) || (a.f - b.f));
const need = TARGET - chosen.size;
if(need > fill.length){ console.error("補字池不夠：需要 " + need + "，只有 " + fill.length); process.exit(1); }
for(const x of fill.slice(0, need)) chosen.set(x.w, {t:0, b:0, n:0, s:0, f:1, p:1, l:x.l, e:x.e});
console.log("字表 " + (chosen.size - need) + " ＋ 單字庫補 " + need + " = " + chosen.size);

/* ── 6. 分數帶 ───────────────────────────────────────── */
/* 分數帶要照「難度」排，不是照字表名次排。
   照字表名次排的話 BSL 第 8 名的 amortization 會落到最低的 350 帶，
   而那個字連母語者都不見得天天用 —— BSL 的名次是「在商用語料裡多常
   出現」，不是「多好學」。所以排序鍵這樣算：

     底：一般詞頻排名（單字庫的 f，沒有就查 ECDICT，再沒有算 40000）
     ×：TSL 的字打 0.55 折、NGSL 0.70、BSL 0.80
        —— 在多益語料裡高頻，就算一般語料少見也該早點學
     ＋：有 CEFR 分級的再和該級的錨點取平均，把明顯偏掉的拉回來 */
const ANCHOR = {A1:600, A2:1800, B1:4000, B2:9000, C1:18000, C2:26000};
function ecFrq(w){
  const r = ec.get(w);
  if(!r) return 0;
  return parseInt(r.r[H.frq] || "0", 10) || parseInt(r.r[H.bnc] || "0", 10) || 0;
}
const all = [...chosen.entries()].map(([w, m]) => {
  const e = m.e;
  const cef = e && CEFR_ORD[e.c] !== undefined ? CEFR_ORD[e.c] : 5;
  let key = (e && e.f) || ecFrq(w) || 40000;
  key *= m.t ? 0.55 : (m.n ? 0.70 : (m.b ? 0.80 : 1));
  /* 這一支自己補進單字庫的字，CEFR 是照分數帶硬給的（見下面第 7 節），
     拿它回來當錨點等於用上一次的結論影響這一次，第二次跑就會排出不一樣的
     順序。標了 tx 的字直接跳過錨點，跑幾次結果都一樣。 */
  const anc = e && !e.tx && ANCHOR[e.c];
  if(anc) key = (key + anc) / 2;
  return {w, m, key, cef, frq:(e && e.f) || 0};
});
all.sort((a, b) => (a.key - b.key) || a.w.localeCompare(b.w));

const BANDN = [1500, 1700, 1900, TARGET - 5100];   // 350 / 550 / 750 / 900
const words = [];
let at = 0;
BANDN.forEach((n, bi) => {
  for(let i = 0; i < n && at < all.length; i++, at++){
    const x = all[at], m = x.m;
    const s = (m.t ? "t" : "") + (m.b ? "b" : "") + (m.n ? "n" : "") + (m.s ? "s" : "") + (m.f ? "f" : "");
    words.push({w:x.w, b:bi, s, l:m.l});
  }
});
console.log("分數帶:", BANDN.map((n, i) => [350, 550, 750, 900][i] + "→" + n).join(" · "));

/* ── 7. 不在單字庫裡的字：從 ECDICT 補成正式條目 ──────── */
/* ECDICT 對這些字給的釋義不能用（donut→電子迴旋加速器環狀真空室、
   internet→因特網），或根本查不到，這裡直接寫。 */
const MANUAL = {
  "e-book":["電子書", "n."], "o'clock":["…點鐘", "adv."], "ice cream":["冰淇淋", "n."],
  résumé:["履歷", "n."], café:["咖啡館", "n."], entrée:["主菜", "n."], "ma'am":["女士", "n."],
  internet:["網際網路", "n."], webpage:["網頁", "n."], login:["登入", "n."],
  donut:["甜甜圈", "n."], hacker:["駭客", "n."], smartphone:["智慧型手機", "n."],
  coworker:["同事", "n."], attendee:["出席者、與會者", "n."], reschedule:["改期、重新安排", "v."],
  hotline:["專線電話", "n."], telecom:["電信業", "n."], salespeople:["業務人員", "n."],
  flextime:["彈性工時", "n."], videoconference:["視訊會議", "n."], proofread:["校對", "v."],
  refundable:["可退款的", "adj."], deliverable:["交付項目、可交付的", "n."],
  payout:["支出、給付", "n."], benchmark:["基準、標竿", "n."], offset:["抵銷", "v."],
  outdated:["過時的", "adj."], anytime:["隨時", "adv."], sightsee:["觀光", "v."],
  policymaker:["決策者", "n."], prepayment:["預付款", "n."], deployment:["部署、調度", "n."],
  competitiveness:["競爭力", "n."], purser:["事務長、乘務長", "n."],
  housekeep:["做家事、管理家務", "v."], repairperson:["維修人員", "n."],
  paralegal:["法務助理", "n."], antitrust:["反壟斷的", "adj."],
  privatization:["民營化", "n."], globalization:["全球化", "n."],
  amortization:["分期攤還、攤銷", "n."], reinvest:["再投資", "v."],
  reinvestment:["再投資", "n."], ceasefire:["停火", "n."], "by-law":["章程、內部規章", "n."],
  fundraise:["募款", "v."], subprime:["次級的（次貸）", "adj."],
  counterparty:["交易對手方", "n."], tranche:["分批發行的一部分", "n."],
  annualize:["換算成年率", "v."], realizable:["可實現的", "adj."],
  worksheet:["工作表", "n."], outgoing:["即將離任的；外向的", "adj."],
  peacekeeping:["維和的", "adj."], computerize:["電腦化", "v."],
  maximization:["最大化", "n."], flotation:["（公司）上市、發行股票", "n."],
  redesign:["重新設計", "v."], extremist:["極端份子", "n."],
  internally:["在內部", "adv."], distractor:["（選擇題的）干擾選項", "n."],
  bacteria:["細菌", "n."], alas:["唉（表遺憾）", "int."], dozen:["一打、十二個", "n."],
  lure:["誘使、吸引", "v."], populist:["民粹主義者", "n."],
  discretionary:["可自由裁量的", "adj."], stockmarket:["股票市場", "n."],
  macroeconomics:["總體經濟學", "n."], payback:["回收、回報", "n."],
  ecologist:["生態學家", "n."], mister:["先生", "n."], whoever:["無論是誰", "pron."],
  capita:["每人（per capita 每人平均）", "n."], annum:["年（per annum 每年）", "n."],
  dvd:["數位影音光碟", "n."], receivable:["應收的（accounts receivable 應收帳款）", "adj."],
  accrual:["應計、累積", "n."], proprietorship:["獨資企業、所有權", "n."],
  repurchase:["買回、回購", "v."], amortize:["攤還、分期償還", "v."],
  cashpoint:["自動提款機", "n."], collocation:["搭配詞", "n."]
};
const extra = [];
const dropped = [];
for(const x of words){
  if(x.l) continue;                                   // 已經在單字庫裡
  const w = x.w;
  const rec = ec.get(w);
  const man = MANUAL[w];
  let zh = man ? man[0] : (rec ? gloss(rec.r[H.translation]) : "");
  if(!zh || (!man && BAD_GLOSS.test(zh))){ dropped.push(w); continue; }
  const ipa = rec ? fixIpa(rec.r[H.phonetic]) : "";
  const def = rec ? endef(rec.r[H.definition]) : "";
  const pos = man ? man[1] : (posFromDef(def) || "");
  const frq = rec ? (parseInt(rec.r[H.frq] || "0", 10) || parseInt(rec.r[H.bnc] || "0", 10) || 0) : 0;
  /* 分級：多益字表裡的字都算實用字，照分數帶落到 L1 / L2 / L3 */
  const l = x.b === 0 ? "L1" : (x.b <= 2 ? "L2" : "L3");
  const c = x.b === 0 ? "A2" : (x.b === 1 ? "B1" : (x.b === 2 ? "B2" : "C1"));
  const e = {w, c, pos, ipa, zh, tx:1};   /* tx：這個字是多益建置補進來的 */
  if(def) e.d = def;
  if(frq) e.f = frq;
  e.t = "toeic";
  extra.push({l, e});
  x.l = l;
}
console.log("補進單字庫:", extra.length, "字 · 查不到釋義而放棄:", dropped.length,
            dropped.length ? "（" + dropped.slice(0, 20).join(" ") + "）" : "");

/* 放棄的字不能留在 7000 裡（沒有釋義的卡片是空的），從尾巴補回來 */
if(dropped.length){
  const droppedSet = new Set(dropped);
  const kept = words.filter(x => !droppedSet.has(x.w));
  const used = new Set(kept.map(x => x.w));
  let i = need;
  while(kept.length < TARGET && i < fill.length){
    const x = fill[i++];
    if(used.has(x.w)) continue;
    kept.push({w:x.w, b:3, s:"f", l:x.l});
    used.add(x.w);
  }
  words.length = 0; words.push(...kept);
  console.log("遞補後:", words.length, "字");
}

/* ── 8. 統計 ─────────────────────────────────────────── */
const libAfter = new Map(lib);
extra.forEach(({l, e}) => libAfter.set(e.w, {l, e}));
const stat = {有例句:0, 有中譯例句:0, 有音標:0, 在練習範圍:0};
const POOLMAX = {L1:25000, L2:15000, L3:15000};
for(const x of words){
  const hit = libAfter.get(x.w);
  if(!hit) continue;
  const e = hit.e;
  if(e.en) stat.有例句++;
  if(e.ez) stat.有中譯例句++;
  if(e.ipa) stat.有音標++;
  if(/^[a-z]{3,12}$/.test(e.w) && e.zh && (e.k || (e.f || 9e5) <= POOLMAX[hit.l])) stat.在練習範圍++;
}
const bandCount = [0, 0, 0, 0];
words.forEach(x => bandCount[x.b]++);
console.log("分數帶人數:", bandCount.join(" / "));
console.log("來源:", ["t", "b", "n", "f"].map(k =>
  k + "=" + words.filter(x => x.s.includes(k)).length).join(" · "));
console.log("品質:", JSON.stringify(stat));

if(CHECK){
  fs.writeFileSync(path.join(SRC, "preview.json"),
    JSON.stringify({words, extra:extra.map(x => x.e)}, null, 1), "utf8");
  console.log("\n--check：只統計，未寫檔（名單預覽寫到 data/toeic-src/preview.json）");
  process.exit(0);
}

/* ── 9. 寫檔 ─────────────────────────────────────────── */
/* 8a. 補字寫進 vocab-full.js */
if(extra.length){
  for(const {l, e} of extra) VOCAB[l].push(e);
}
/* 8b. 7000 個字全部打上 toeic 標籤 */
const want = new Map(words.map(x => [x.w, x.b]));
let tagged = 0;
for(const l of LV) for(const e of VOCAB[l]){
  const b = want.get(e.w.toLowerCase());
  if(b === undefined) continue;
  const ts = (e.t || "").split(" ").filter(Boolean);
  if(!ts.includes("toeic")){ ts.push("toeic"); tagged++; }
  e.t = ts.join(" ");
}
console.log("打上 toeic 標籤:", tagged, "字");

const dump = obj => JSON.stringify(obj, null, 0);
let out = "const BANDS = " + dump(BANDS) + ";\n\nconst VOCAB = {\n";
out += LV.map(l => '"' + l + '":[\n' + VOCAB[l].map(dump).join(",\n") + "]").join(",\n");
out += "};\n";
fs.writeFileSync(path.join(HERE, "vocab-full.js"), out, "utf8");
console.log("已寫回 data/vocab-full.js");

/* 8c. 名單本身 */
const outJson = {
  n: words.length,
  built: new Date().toISOString().slice(0, 10),
  bands: [{score:350, n:bandCount[0]}, {score:550, n:bandCount[1]},
          {score:750, n:bandCount[2]}, {score:900, n:bandCount[3]}],
  src: {tsl:TSL.length, bsl:BSL.length, ngsl:NGSL.length + SUP.length},
  words: words.map(x => [x.w, x.b, x.s, x.l])
};
fs.writeFileSync(path.join(HERE, "addons", "toeic7000.json"),
                 JSON.stringify(outJson, null, 0), "utf8");
console.log("已寫出 data/addons/toeic7000.json");
console.log("\n接著跑：node data/addons/vocab-into-base.js && python data/addons/splice.py && python data/addons/build-site.py");

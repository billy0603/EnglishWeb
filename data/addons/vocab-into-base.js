/* 把 data/vocab-full.js 的 BANDS + VOCAB 寫回「基底檔」。

   為什麼不是 data/splice-vocab.js：那支寫的是 english-lab.html，也就是
   splice.py 的產出，下一次建置就被覆蓋掉。單字庫要留下來，得寫進
   english-lab.backup-20260824.html —— 那才是所有建置的來源。

   用法：
     node data/addons/vocab-into-base.js --check   只比對，不寫檔
     node data/addons/vocab-into-base.js           寫回基底檔（先存一份 .bak）

   寫入前的三道檢查：字數不能變少、原有的字不能消失、原有的例句不能被蓋掉。
   任何一項不過就中止，不寫檔。 */
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..", "..");
const BASE = path.join(ROOT, "english-lab.backup-20260824.html");
const FULL = path.join(ROOT, "data", "vocab-full.js");
const CHECK = process.argv.includes("--check");

const html = fs.readFileSync(BASE, "utf8");
const i = html.indexOf("const BANDS = ");
const j = html.indexOf("\nconst GRAMMAR = ", i);
if(i < 0 || j < 0){ console.error("基底檔裡找不到 BANDS…GRAMMAR 這一段"); process.exit(1); }

const oldSrc = html.slice(i, j);
const newSrc = fs.readFileSync(FULL, "utf8").trim();
const load = src => new Function(src + "; return {BANDS, VOCAB};")();
const O = load(oldSrc), N = load(newSrc);

let bad = 0;
const fail = m => { console.error("  ✗ " + m); bad++; };
const LV = ["L1", "L2", "L3"];

let gained = 0, gainedZh = 0, lost = 0, lostZh = 0, added = 0;
for(const l of LV){
  const o = O.VOCAB[l] || [], n = N.VOCAB[l] || [];
  if(n.length < o.length) fail(l + " 字數變少了：" + o.length + " → " + n.length);
  const nmap = new Map(n.map(e => [e.w, e]));
  let miss = 0;
  for(const e of o){
    const x = nmap.get(e.w);
    if(!x){ miss++; continue; }
    if(e.en && !x.en) lost++;             /* 原本有例句、新的沒有 */
    if(!e.en && x.en) gained++;
    if(e.ez && !x.ez) lostZh++;           /* 原本有中譯、新的沒有 */
    if(!e.ez && x.ez) gainedZh++;
  }
  if(miss) fail(l + " 有 " + miss + " 個原有的字在新檔裡不見了");
  added += n.length - o.length;
  console.log(l, "字數", o.length, "→", n.length,
    "· 有例句", o.filter(e => e.en).length, "→", n.filter(e => e.en).length,
    "· 有中譯", o.filter(e => e.ez).length, "→", n.filter(e => e.ez).length);
}
if(lost) fail(lost + " 個字原本有例句，新檔卻沒有");
if(lostZh) fail(lostZh + " 個字原本有中譯，新檔卻沒有");
console.log("新增例句:", gained, "筆 · 新增中譯:", gainedZh, "筆 · 新增單字:", added, "字");
/* 只數「新增」會漏掉純粹改欄位的情況（例如補上一個標記欄位），
   所以要不要寫檔是直接比文字，不是比統計。 */

if(bad){ console.error("\n" + bad + " 個問題，沒有寫檔"); process.exit(1); }
if(CHECK){ console.log("\n--check：只比對，未寫檔"); process.exit(0); }
if(oldSrc.trim() === newSrc){ console.log("\n沒有變化，不需要寫檔"); process.exit(0); }

const bak = BASE + ".bak";
if(!fs.existsSync(bak)) fs.copyFileSync(BASE, bak);
fs.writeFileSync(BASE, html.slice(0, i) + newSrc + "\n" + html.slice(j), "utf8");
console.log("\n已寫回", path.basename(BASE), "（原檔備份為", path.basename(bak) + "）");
console.log("接著跑：python data/addons/splice.py && python data/addons/build-site.py");

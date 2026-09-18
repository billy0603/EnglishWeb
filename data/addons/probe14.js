/* v14 自我檢查：主題單字包 12 包 → 40+ 包

   包是從 Wiktionary 的主題分類切出來的，所以要驗的不只是結構，
   還有「切得乾不乾淨」：

     · 每個字都要真的在單字庫裡（包只是單字庫的一個切片，不是另一份資料）
     · 同一包裡中譯不能重複 —— 主題速測從同一包抽干擾項，兩個一樣的中文
       會出現兩個正解
     · 不能塞通用字。put / group / water 在 Wiktionary 的 en:Finance 底下，
       但把它們放進「金融」包只會讓人以為自己不會的是常用字
     · 每個字要帶自己的級別 l，複習盒子才對得起單字頁 */
const fs = require("fs");
const path = require("path");
const HERE = __dirname;
const ROOT = path.join(HERE, "..", "..");

let bad = 0;
const fail = m => { console.log("  ✗ " + m); bad++; };
const j = f => JSON.parse(fs.readFileSync(path.join(HERE, f), "utf8"));

/* 通用字的門檻直接從建置腳本讀，兩邊各寫一個遲早會對不起來 */
const builder = fs.readFileSync(path.join(HERE, "..", "build-packs.mjs"), "utf8");
const GENMIN = +(builder.match(/const GENMIN = (\d+)/) || [0, 1200])[1];
const SIZE = +(builder.match(/const SIZE = (\d+)/) || [0, 30])[1];
console.log("建置門檻: GENMIN", GENMIN, "· 每包上限", SIZE);

const OLD = j("wordpacks.json");
const NEW = j("wordpacks-more.json");
const ALL = OLD.concat(NEW);
const words = n => n.reduce((s, p) => s + p.words.length, 0);
console.log("主題包:", OLD.length, "＋", NEW.length, "=", ALL.length, "包 ·",
            words(OLD), "＋", words(NEW), "=", words(ALL), "字");
if(NEW.length < 30) fail("v14 新增的包不足 30（" + NEW.length + "）");
if(words(NEW) < 800) fail("v14 新增的字不足 800（" + words(NEW) + "）");

/* ── 單字庫 ─────────────────────────────────────────────── */
const base = fs.readFileSync(path.join(ROOT, "english-lab.backup-20260824.html"), "utf8");
const iv = base.indexOf("const VOCAB = ");
const jv = base.indexOf("\nconst GRAMMAR = ", iv);
if(iv < 0 || jv < 0){ console.log("  ✗ 基底檔裡找不到 VOCAB"); process.exit(1); }
const VOCAB = new Function(base.slice(iv, jv) + "; return VOCAB;")();
const LV = ["L1", "L2", "L3"];
const POOLMAX = {L1:25000, L2:15000, L3:15000};
const lib = new Map();
LV.forEach(l => VOCAB[l].forEach(e => { if(!lib.has(e.w)) lib.set(e.w, {l, e}); }));

/* ── 結構 ───────────────────────────────────────────────── */
const ids = [];
ALL.forEach(p => {
  ["id", "n", "en", "lv", "tags", "d", "words"].forEach(k => {
    if(!p[k]) fail("包「" + (p.n || p.id) + "」缺欄位 " + k);
  });
  if(ids.indexOf(p.id) >= 0) fail("包 id 重複: " + p.id);
  ids.push(p.id);
  if(!/^(A2|B1|B2|C1)$/.test(p.lv || "")) fail(p.n + " 的分級怪異: " + p.lv);
  if(!p.words || p.words.length < 12) fail(p.n + " 只有 " + (p.words || []).length + " 個字");
  if(!/[一-鿿]/.test(p.d || "")) fail(p.n + " 的說明沒有中文");
});

const use = new Map();
NEW.forEach(p => {
  const gloss = new Set();
  p.words.forEach(w => {
    if(!w.w || !w.zh) fail(p.n + " 有字缺 w / zh");
    if(!/^[a-z][a-z-]{2,19}$/.test(w.w || "")) fail(p.n + " 的字形怪異: " + w.w);
    if(!w.l || LV.indexOf(w.l) < 0) fail(p.n + " 的「" + w.w + "」沒有帶級別 l");
    /* 包只是單字庫的切片，字一定要查得到 */
    const hit = lib.get(w.w);
    if(!hit){ fail(p.n + " 的「" + w.w + "」不在單字庫裡"); return; }
    if(hit.l !== w.l) fail(p.n + " 的「" + w.w + "」級別對不上：包說 " + w.l + "，單字庫是 " + hit.l);
    if(hit.e.zh !== w.zh) fail(p.n + " 的「" + w.w + "」中譯和單字庫不一致");
    /* 主題速測從同一包抽干擾項，中譯重複就會有兩個正解 */
    if(gloss.has(w.zh)) fail(p.n + " 裡有兩個字的中譯都是「" + w.zh + "」");
    gloss.add(w.zh);
    /* 通用字不該被當成主題代表字 */
    if((hit.e.f || 9e5) < GENMIN)
      fail(p.n + " 收了通用字「" + w.w + "」（詞頻第 " + hit.e.f + " 名）");
    /* 得在練習範圍內，不然遊戲抽不到 */
    if(!(hit.e.k || (hit.e.f || 9e5) <= POOLMAX[hit.l]))
      fail(p.n + " 的「" + w.w + "」不在練習範圍內");
    use.set(w.w, (use.get(w.w) || 0) + 1);
  });
});
const over = [...use].filter(([, n]) => n > 2);
if(over.length) fail("有 " + over.length + " 個字進了三包以上（" +
  over.slice(0, 6).map(([w, n]) => w + "×" + n).join(" ") + "）");

/* ── 品質統計 ───────────────────────────────────────────── */
const withEx = NEW.reduce((n, p) => n + p.words.filter(w => w.en).length, 0);
const withIpa = NEW.reduce((n, p) => n + p.words.filter(w => w.ipa).length, 0);
console.log("新包的字：有例句", withEx, "· 有音標", withIpa, "/", words(NEW));
if(withEx < words(NEW) * 0.6) fail("有例句的字不到六成，克漏字與聽打會抽不到題");

const sizes = NEW.map(p => p.words.length);
console.log("每包字數:", Math.min(...sizes), "–", Math.max(...sizes),
            "· 平均", (words(NEW) / NEW.length).toFixed(1));

/* 標籤要分得動：篩選鈕只顯示至少三包共用的標籤 */
const tagN = {};
ALL.forEach(p => (p.tags || []).forEach(t => tagN[t] = (tagN[t] || 0) + 1));
const chips = Object.keys(tagN).filter(t => tagN[t] >= 3);
console.log("標籤共", Object.keys(tagN).length, "種 · 會做成篩選鈕的", chips.length, "種:", chips.join(" "));
if(chips.length < 4) fail("能做成篩選鈕的標籤太少（" + chips.length + "）");
if(chips.length > 18) fail("篩選鈕會有 " + chips.length + " 顆，兩排也放不下");
/* 沒有任何篩選鈕標籤的包，只能靠「全部主題」看到 —— 少數幾個可以接受，
   多了就代表標籤沒設計好。 */
const orphanTag = ALL.filter(p => !(p.tags || []).some(t => chips.indexOf(t) >= 0));
if(orphanTag.length) console.log("只能從「全部主題」看到的包:",
  orphanTag.map(p => p.n).join(" "));
if(orphanTag.length > 3) fail("有 " + orphanTag.length + " 包篩不到，標籤要重新分");

/* ── 模組與建置的接點 ───────────────────────────────────── */
const packs = fs.readFileSync(path.join(HERE, "lab-packs.js"), "utf8");
[["跨級別的盒子", "const pkLv = w =>"],
 ["熟記數用字自己的級別", "S.known[srsKey(w.w, pkLv(w))]"],
 ["主題速測寫回正確級別", 'srsAnswer(it.w, !!o.ok, "主題速測", pkLv(it))'],
 ["標籤收斂", "n[t] >= 3"]].forEach(([n, k]) => {
  if(packs.indexOf(k) < 0) fail("lab-packs.js 少了「" + n + "」");
});
const addons = fs.readFileSync(path.join(HERE, "lab-addons.js"), "utf8");
if(addons.indexOf("const srsKey = (w, lv) =>") < 0)
  fail("lab-addons.js 的 srsKey 沒有接受級別參數");
if(addons.indexOf("function srsAnswer(word, correct, tag, lv)") < 0)
  fail("lab-addons.js 的 srsAnswer 沒有接受級別參數");

const sp = fs.readFileSync(path.join(HERE, "splice.py"), "utf8");
["wordpacks-more.json", "wordpacks = wordpacks + wordpacks_new"].forEach(k => {
  if(sp.indexOf(k) < 0) fail("splice.py 少了 " + k);
});

const out = path.join(ROOT, "english-lab.html");
if(fs.existsSync(out)){
  const html = fs.readFileSync(out, "utf8");
  [NEW[0].n, NEW[NEW.length - 1].n, "pkLv"].forEach(k => {
    if(html.indexOf(k) < 0) fail("english-lab.html 裡找不到 " + k + "（重跑 splice.py）");
  });
} else {
  console.log("（還沒建置 english-lab.html，跳過產出檔檢查）");
}

console.log(bad ? "\n" + bad + " 個問題" : "\n全部通過");
process.exit(bad ? 1 : 0);

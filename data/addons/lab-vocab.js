/* ══════════════════════════════════════════════════════════
   附加模組 v7：把「練習範圍」從 663 字擴到一萬三千字

   原本的題池是「精選字 63 個 ＋ 該級最高頻 600 字」，也就是每一級
   只有 663 個字會出現在遊戲、複習與進度條裡，其餘兩萬多字只能翻卡片。
   那個 600 的上限是為了擋掉冷僻字：單字庫裡 L3 有一萬六千多字，
   其中大半排名在兩萬名以後，全開會變成猜謎。

   這裡改成用「詞頻門檻」而不是「固定筆數」：排名在門檻內、字形乾淨、
   有中譯的字全部納入。擋冷僻字的目的一樣達成，但範圍大了二十倍。

      L1  排名 25000 內   （這一級本來就都是常用字）
      L2  排名 15000 內
      L3  排名 15000 內   （L3 的字本身就偏難，門檻不用再放寬）

   ══════════════════════════════════════════════════════════ */

const POOLMAX = {L1:25000, L2:15000, L3:15000};

/* 字形乾淨：三到十二個小寫字母，且有中譯。
   排除的是縮寫、專有名詞、帶符號的條目，這些出成選擇題只會干擾。 */
const poolOK = w => /^[a-z]{3,12}$/.test(w.w) && !!w.zh;

const _poolList = {}, _poolSet = {};
function poolOf(lid){
  if(_poolList[lid]) return _poolList[lid];
  const max = POOLMAX[lid] || 15000;
  _poolList[lid] = (VOCAB[lid] || []).filter(w => poolOK(w) && (w.k || (w.f || 9e5) <= max));
  return _poolList[lid];
}
function poolSetOf(lid){
  if(!_poolSet[lid]) _poolSet[lid] = new Set(poolOf(lid).map(w => w.w));
  return _poolSet[lid];
}
const inPool = w => poolSetOf(S.level).has(w.w);
const poolTotal = () => (typeof LEVELS === "undefined" ? 0
  : LEVELS.reduce((n, l) => n + poolOf(l.id).length, 0));

/* ── 釋義去重 ───────────────────────────────────────────────
   來源資料有一百多個字把同一個意思寫了兩次（say = 「說、講；說、講」）。
   配對題與詞義速選會因此出現兩個長得一樣的選項，看起來像出錯。
   載入時清一次，成本是掃過兩萬多筆字串。 */
(function cleanGloss(){
  if(typeof LEVELS === "undefined") return;
  let n = 0;
  LEVELS.forEach(l => (VOCAB[l.id] || []).forEach(w => {
    if(!w.zh || w.zh.indexOf("；") < 0) return;
    const parts = w.zh.split("；").map(s => s.trim()).filter(Boolean);
    const uniq = [];
    parts.forEach(p => { if(uniq.indexOf(p) < 0) uniq.push(p); });
    if(uniq.length !== parts.length){ w.zh = uniq.join("；"); n++; }
  }));
  if(n) console.info("釋義去重：" + n + " 筆");
})();

function migrate7(){
  if(S.poolOnly === undefined) S.poolOnly = false;
  save();
}

/* ── 單字頁：告訴使用者「練習範圍」是什麼 ─────────────────
   多一個篩選鈕還不夠，得說清楚這個範圍怎麼來的，否則看到
   「練習範圍 5638」只會覺得又是一個沒有來歷的數字。 */
const _vocabV7 = VIEWS.vocab;
VIEWS.vocab = () => {
  _vocabV7();
  const key = main.querySelector(".bandkey");
  if(!key) return;
  const p = document.createElement("p");
  p.className = "bandkey";
  p.style.marginTop = "6px";
  p.innerHTML = `<b>練習範圍</b> 是遊戲、複習與進度條實際會抽到的字：
    字形乾淨、有中譯，而且詞頻排名在 ${POOLMAX[S.level].toLocaleString()} 名以內。
    本級 ${poolOf(S.level).length.toLocaleString()} 字，全站 ${poolTotal().toLocaleString()} 字。
    範圍外的字仍然查得到、翻得到，只是不會被隨機抽出來考你 ——
    否則到了高級會變成在猜冷僻字。`;
  key.after(p);
};

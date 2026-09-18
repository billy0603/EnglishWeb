/* ══════════════════════════════════════════════════════════
   附加模組 v2
   ── 間隔複習（Leitner）＋ 錯題本
   ── 三個吃例句的新練習：聽打 / 克漏字 / 中翻英
   ── 分級閱讀（內建 24 篇）
   ── 每日一篇（貼上或抓取外部文章後分析）
   全部只依賴既有資料與瀏覽器 API，不需要連外也能跑。
   ══════════════════════════════════════════════════════════ */

const SKILLKEYS = ["grammar","vocab","listening","reading"];
const SKILLNAME = {grammar:"文法判斷", vocab:"單字辨義", listening:"聽力聽寫", reading:"閱讀理解"};

/* 第 n 盒答對後，隔幾天再考。答錯退兩盒，所以錯的字會很快回來。 */
const SRS_STEPS = [0, 1, 2, 4, 8, 16, 32];
const dstr = n => new Date(Date.now() + (n || 0) * 864e5).toISOString().slice(0,10);

/* 舊存檔沒有這些欄位，開檔時補上；known 視為已經記得的字，種進第 4 盒 */
function migrate(){
  if(!S.srs) S.srs = {};
  if(!S.wrongs) S.wrongs = {};
  if(!S.read) S.read = {};
  if(!S.feed) S.feed = {};
  SKILLKEYS.forEach(k => { if(!S.skill[k]) S.skill[k] = {c:0, t:0}; });
  if(S.v !== 2){
    Object.keys(S.known).forEach(k => {
      if(!S.srs[k]) S.srs[k] = {box:4, due:dstr(7), c:0, w:0};
    });
    S.v = 2;
  }
  save();
}

/* ── SRS ────────────────────────────────────────────────── */
/* 盒子是「級別:單字」為鍵。第二個參數是給主題單字包用的：
   一包三十個字可能橫跨三級，用目前選的程度當前綴會讓進度對不起來
   （在 L1 打開一個多半是 L3 的字的包，熟記數永遠是 0）。
   不傳就照舊用 S.level，既有的呼叫全部不受影響。 */
const srsKey = (w, lv) => (lv || S.level) + ":" + w;
function srsAnswer(word, correct, tag, lv){
  if(!word) return;
  const k = srsKey(word, lv);
  const e = S.srs[k] || {box:0, due:today(), c:0, w:0};
  if(correct){
    e.c++; e.box = Math.min(e.box + 1, SRS_STEPS.length - 1);
    if(e.box >= 3 && S.wrongs[k]) delete S.wrongs[k];   // 連續答對就從錯題本畢業
    if(e.box >= 5) S.known[k] = 1;
  }else{
    e.w++; e.box = Math.max(0, e.box - 2);
    delete S.known[k];
    const wr = S.wrongs[k] || {n:0, last:"", tag:""};
    wr.n++; wr.last = today(); wr.tag = tag || "";
    S.wrongs[k] = wr;
  }
  e.due = dstr(SRS_STEPS[e.box]);
  S.srs[k] = e;
  save();
}
const srsOf = (w, lv) => S.srs[srsKey(w, lv)] || null;
function dueWords(){
  const t = today();
  return words().filter(w => { const e = srsOf(w.w); return e && e.due <= t; });
}
function trackedCount(){
  const p = S.level + ":";
  return Object.keys(S.srs).filter(k => k.startsWith(p)).length;
}
function boxSpread(){
  const p = S.level + ":", out = new Array(SRS_STEPS.length).fill(0);
  Object.keys(S.srs).forEach(k => { if(k.startsWith(p)) out[S.srs[k].box || 0]++; });
  return out;
}
function wrongRows(){
  const p = S.level + ":";
  return Object.keys(S.wrongs).filter(k => k.startsWith(p)).map(k => {
    const w = k.slice(p.length);
    return {k, w, info:lookup(w) || {w, zh:"（不在單字庫）", ipa:"", c:""}, ...S.wrongs[k]};
  }).sort((a,b) => b.n - a.n || (a.last < b.last ? 1 : -1));
}

/* ── 全庫查字（含簡單還原字形）─────────────────────────── */
let WORDIDX = null;
function wordIndex(){
  if(WORDIDX) return WORDIDX;
  WORDIDX = new Map();
  LEVELS.forEach(l => VOCAB[l.id].forEach(w => {
    const k = w.w.toLowerCase();
    const prev = WORDIDX.get(k);
    if(!prev || (w.k && !prev.k)) WORDIDX.set(k, Object.assign({}, w, {lv:l.id}));
  }));
  return WORDIDX;
}
const IRREG = {
  was:"be", were:"be", been:"be", am:"be", is:"be", are:"be", being:"be",
  has:"have", had:"have", having:"have", does:"do", did:"do", done:"do", doing:"do",
  went:"go", gone:"go", goes:"go", said:"say", says:"say", made:"make", making:"make",
  took:"take", taken:"take", taking:"take", came:"come", coming:"come", got:"get",
  gotten:"get", getting:"get", saw:"see", seen:"see", seeing:"see", knew:"know",
  known:"know", thought:"think", found:"find", gave:"give", given:"give", giving:"give",
  told:"tell", became:"become", left:"leave", felt:"feel", kept:"keep", held:"hold",
  brought:"bring", bought:"buy", built:"build", sold:"sell", paid:"pay", met:"meet",
  ran:"run", running:"run", began:"begin", begun:"begin", wrote:"write", written:"write",
  spoke:"speak", spoken:"speak", broke:"break", broken:"break", chose:"choose",
  children:"child", people:"person", men:"man", women:"woman", feet:"foot", teeth:"tooth",
  better:"good", best:"good", worse:"bad", worst:"bad", more:"much", most:"much"
};
const CONTR = {"won't":"will", "can't":"can", "shan't":"shall", "ain't":"be", "n't":"not"};
const PREFIX = ["un", "re", "mis", "dis", "non", "over", "under", "pre", "in", "im"];
function lemmas(tok){
  const s = String(tok).toLowerCase().replace(/[^a-z'-]/g, "");
  if(!s) return [];
  const out = [s];
  const add = x => { if(x && x.length >= 2 && out.indexOf(x) < 0) out.push(x); };
  if(IRREG[s]) add(IRREG[s]);
  if(CONTR[s]) add(CONTR[s]);
  if(/n't$/.test(s)) add(s.replace(/n't$/, ""));
  if(/'(s|re|ve|ll|d|m)$/.test(s)) add(s.replace(/'(s|re|ve|ll|d|m)$/, ""));
  if(s.endsWith("ies")) add(s.slice(0,-3) + "y");
  if(s.endsWith("ves")) add(s.slice(0,-3) + "f");
  if(s.endsWith("es")) add(s.slice(0,-2));
  if(s.endsWith("s") && !s.endsWith("ss")) add(s.slice(0,-1));
  if(s.endsWith("ied")) add(s.slice(0,-3) + "y");
  if(s.endsWith("ed")){
    add(s.slice(0,-2)); add(s.slice(0,-1));
    if(s.length > 4 && s[s.length-3] === s[s.length-4]) add(s.slice(0,-3));
  }
  if(s.endsWith("ing")){
    add(s.slice(0,-3)); add(s.slice(0,-3) + "e");
    if(s.length > 5 && s[s.length-4] === s[s.length-5]) add(s.slice(0,-4));
  }
  if(s.endsWith("ly")) add(s.slice(0,-2));
  if(s.endsWith("ily")) add(s.slice(0,-3) + "y");
  if(s.endsWith("est")) add(s.slice(0,-3));
  if(s.endsWith("er")) add(s.slice(0,-2));
  return out;
}
/* ECDICT 那份資料只收實詞，26,000 個字裡沒有任何一個功能詞（the / is / to
   全都查不到）。閱讀分析要是把這些標成生字就毫無意義，所以自己補一張表。 */
const FUNC = {
  the:"定冠詞：那個、這個|art.", a:"一個（不定冠詞）|art.", an:"一個（母音前）|art.",
  this:"這個|det.", these:"這些|det.", that:"那個；引導子句|det./conj.", those:"那些|det.",
  some:"一些|det.", any:"任何|det.", no:"沒有|det.", every:"每一個|det.", each:"各自、每個|det.",
  all:"全部|det.", both:"兩者都|det.", either:"兩者之一|det.", neither:"兩者都不|det.",
  much:"許多（不可數）|det.", many:"許多（可數）|det.", more:"更多|det.", most:"大多數|det.",
  few:"很少（可數）|det.", little:"很少（不可數）|det.", less:"較少|det.", least:"最少|det.",
  other:"其他的|adj.", another:"另一個|det.", such:"這樣的|det.", same:"相同的|adj.",
  enough:"足夠的|det.", several:"好幾個|det.", own:"自己的|adj.",
  i:"我|pron.", me:"我（受格）|pron.", my:"我的|det.", mine:"我的（東西）|pron.", myself:"我自己|pron.",
  you:"你、你們|pron.", your:"你的|det.", yours:"你的（東西）|pron.", yourself:"你自己|pron.",
  he:"他|pron.", him:"他（受格）|pron.", his:"他的|det.", himself:"他自己|pron.",
  she:"她|pron.", her:"她（受格）、她的|pron.", hers:"她的（東西）|pron.", herself:"她自己|pron.",
  it:"它|pron.", its:"它的|det.", itself:"它本身|pron.",
  we:"我們|pron.", us:"我們（受格）|pron.", our:"我們的|det.", ours:"我們的（東西）|pron.",
  ourselves:"我們自己|pron.", they:"他們|pron.", them:"他們（受格）|pron.", their:"他們的|det.",
  theirs:"他們的（東西）|pron.", themselves:"他們自己|pron.",
  who:"誰、（關代）|pron.", whom:"誰（受格）|pron.", whose:"誰的|pron.", what:"什麼|pron.",
  which:"哪一個、（關代）|pron.", someone:"某人|pron.", anyone:"任何人|pron.", everyone:"每個人|pron.",
  nobody:"沒有人|pron.", something:"某事物|pron.", anything:"任何事物|pron.",
  everything:"每件事|pron.", nothing:"什麼都沒有|pron.", one:"一、（代指前面提過的）|pron.",
  am:"是（我）|v.", is:"是（單數）|v.", are:"是（複數）|v.", was:"是（過去單數）|v.",
  were:"是（過去複數）|v.", be:"是（原形）|v.", been:"是（過去分詞）|v.", being:"是（進行）|v.",
  have:"有；完成式助動詞|v.", has:"有（第三人稱）|v.", had:"有（過去）|v.", having:"有（進行）|v.",
  do:"做；助動詞|v.", does:"做（第三人稱）|v.", did:"做（過去）|v.", doing:"做（進行）|v.", done:"做（完成）|v.",
  will:"將會|aux.", would:"會（假設、過去未來）|aux.", shall:"將（正式）|aux.", should:"應該|aux.",
  can:"能夠|aux.", could:"可以（較客氣、過去）|aux.", may:"可能、可以|aux.", might:"可能（較不確定）|aux.",
  must:"必須|aux.", cannot:"不能|aux.", ought:"應該（ought to）|aux.", need:"需要|v.", let:"讓|v.", get:"得到、變成|v.",
  of:"的（所屬）|prep.", to:"到；不定詞記號|prep.", in:"在…裡|prep.", on:"在…上|prep.",
  at:"在（點）|prep.", for:"為了、給|prep.", with:"和…一起、用|prep.", by:"由、藉由|prep.",
  from:"從|prep.", as:"作為、如同|prep.", into:"進入|prep.", onto:"到…上|prep.",
  over:"在上方、超過|prep.", under:"在下方|prep.", above:"在…之上|prep.", below:"在…之下|prep.",
  between:"在兩者之間|prep.", among:"在…之中|prep.", through:"穿過|prep.", during:"在…期間|prep.",
  before:"在…之前|prep.", after:"在…之後|prep.", since:"自從|prep.", until:"直到|prep.",
  about:"關於|prep.", against:"對抗、靠著|prep.", without:"沒有|prep.", within:"在…之內|prep.",
  across:"橫越|prep.", behind:"在後面|prep.", beyond:"超出|prep.", along:"沿著|prep.",
  around:"around 周圍|prep.", near:"靠近|prep.", despite:"儘管|prep.", besides:"除此之外|prep.",
  toward:"朝向|prep.", towards:"朝向|prep.", upon:"在…之上（正式）|prep.", off:"離開、關掉|prep.",
  out:"向外|adv.", up:"向上|adv.", down:"向下|adv.",
  and:"和|conj.", or:"或|conj.", but:"但是|conj.", if:"如果|conj.", because:"因為|conj.",
  although:"雖然|conj.", though:"雖然|conj.", while:"當…時、然而|conj.", when:"當…時|conj.",
  whenever:"每當|conj.", where:"在哪裡|conj.", whereas:"然而（對比）|conj.", unless:"除非|conj.",
  so:"所以；如此|conj.", than:"比|conj.", whether:"是否|conj.", nor:"也不|conj.",
  not:"不|adv.", never:"從不|adv.", always:"總是|adv.", often:"經常|adv.", usually:"通常|adv.",
  sometimes:"有時|adv.", rarely:"很少|adv.", seldom:"難得、很少|adv.", already:"已經|adv.",
  still:"仍然|adv.", yet:"還（沒）|adv.", just:"剛剛、只是|adv.", only:"只有|adv.",
  even:"甚至|adv.", also:"也|adv.", too:"也、太|adv.", very:"非常|adv.", quite:"相當|adv.",
  rather:"相當、寧可|adv.", almost:"幾乎|adv.", here:"這裡|adv.", there:"那裡；there is 有|adv.",
  now:"現在|adv.", then:"然後、那時|adv.", again:"再一次|adv.", once:"一次、曾經|adv.",
  however:"然而|adv.", therefore:"因此|adv.", moreover:"此外|adv.", instead:"取而代之|adv.",
  otherwise:"否則|adv.", perhaps:"也許|adv.", maybe:"也許|adv.", indeed:"確實|adv.",
  thus:"因此|adv.", hence:"因此|adv.", how:"如何|adv.", why:"為什麼|adv.", yes:"是|adv.",
  please:"請|adv.", ago:"以前|adv.", ever:"曾經|adv.", far:"遠|adv.", well:"好地|adv.",
  /* 單字庫收了 eleven 以上，卻沒有 one 到 ten */
  one:"一|num.", two:"二|num.", three:"三|num.", four:"四|num.", five:"五|num.",
  six:"六|num.", seven:"七|num.", eight:"八|num.", nine:"九|num.", ten:"十|num.",
  last:"最後的、上一個|adj.", "o'clock":"點鐘|adv.", okay:"好、可以|adv.", yeah:"對啊（口語）|adv."
};
function funcLook(tok){
  const s = String(tok).toLowerCase().replace(/[^a-z']/g, "");
  const v = FUNC[s];
  if(!v) return null;
  const p = v.split("|");
  return {w:s, zh:p[0], pos:p[1] || "", c:"A1", ipa:"", fn:1};
}
function lookup(tok, depth){
  const idx = wordIndex();
  const cands = lemmas(tok);
  for(const c of cands) if(idx.has(c)) return idx.get(c);
  for(const c of cands){ const f = funcLook(c); if(f) return f; }
  /* 查不到再剝一層字首：unsaid → said → say、misreadings → readings → reading */
  if(!depth){
    const s = String(tok).toLowerCase().replace(/[^a-z'-]/g, "");
    for(const pre of PREFIX){
      if(s.length > pre.length + 3 && s.indexOf(pre) === 0){
        const r = lookup(s.slice(pre.length), 1);
        if(r) return r;
      }
    }
  }
  return null;
}
/* 這個 token 是不是 base 這個字的某個變化形 */
const isFormOf = (tok, base) => lemmas(tok).indexOf(String(base).toLowerCase()) >= 0;

/* ── 逐詞比對（最長共同子序列，漏字不會讓整句變紅）─────── */
const normTok = s => String(s).toLowerCase().replace(/[^a-z0-9']/g, "");
const toks = s => String(s).trim().split(/\s+/).filter(Boolean);
function diffWords(said, target){
  const A = toks(said), B = toks(target);
  const a = A.map(normTok), b = B.map(normTok);
  const n = a.length, m = b.length;
  const dp = Array.from({length:n+1}, () => new Array(m+1).fill(0));
  for(let i = n-1; i >= 0; i--) for(let j = m-1; j >= 0; j--)
    dp[i][j] = a[i] === b[j] ? dp[i+1][j+1] + 1 : Math.max(dp[i+1][j], dp[i][j+1]);
  const parts = []; let i = 0, j = 0;
  while(i < n && j < m){
    if(a[i] === b[j]){ parts.push({t:B[j], s:"ok"}); i++; j++; }
    else if(dp[i+1][j] >= dp[i][j+1]){ parts.push({t:A[i], s:"extra"}); i++; }
    else { parts.push({t:B[j], s:"miss"}); j++; }
  }
  while(i < n){ parts.push({t:A[i], s:"extra"}); i++; }
  while(j < m){ parts.push({t:B[j], s:"miss"}); j++; }
  const hit = parts.filter(x => x.s === "ok").length;
  return {parts, hit, total:m, pct: m ? Math.round(hit / m * 100) : 0};
}
const diffHtml = d => `<div class="dbox">` + d.parts.map(p =>
  `<span class="dw ${p.s}">${esc(p.t)}</span>`).join(" ") + `</div>`;

/* ── 例句題池 ───────────────────────────────────────────── */
/* 中譯不是必要條件：聽打只需要英文句子，克漏字的中譯只是提示。
   要中譯的是中翻英，那一關自己再篩一次（見 playTrans）。 */
const exOK = w => w.en && /^[a-z][a-z-]{2,13}$/.test(w.w)
  && toks(w.en).length >= 4 && toks(w.en).length <= 16;
function exPool(){
  /* 這裡不必再設上限：進得了 exOK 的字都有人工或語料庫來的例句與翻譯，
     本來就不是冷僻字，全部放進來只會讓題目更不重複。 */
  const ws = words().filter(exOK);
  const core = ws.filter(w => w.k);
  return core.concat(ws.filter(w => !w.k).sort((a,b) => (a.f || 999999) - (b.f || 999999)));
}
/* 到期的字排前面，這樣任何一場練習都順便是複習 */
function dueFirst(pool){
  const t = today(), due = [], rest = [];
  pool.forEach(w => { const e = srsOf(w.w); (e && e.due <= t ? due : rest).push(w); });
  return shuffle(due).concat(shuffle(rest));
}
const clozeIdx = w => toks(w.en).findIndex(t => isFormOf(t, w.w));
function clozePool(){ return exPool().filter(w => clozeIdx(w) >= 0); }

/* 複習用題目：到期的字優先，不夠就用錯題本和高頻字補滿 */
function reviewSet(n){
  const t = today(), pool = clozePool();
  const isDue = w => { const e = srsOf(w.w); return e && e.due <= t; };
  const inWrong = w => !!S.wrongs[srsKey(w.w)];
  const due = pool.filter(isDue), wrong = pool.filter(w => !isDue(w) && inWrong(w));
  const out = shuffle(due).concat(shuffle(wrong));
  if(out.length < n) out.push(...shuffle(pool.filter(w => !isDue(w) && !inWrong(w))).slice(0, n - out.length));
  return out.slice(0, n);
}

/* ── 自訂題目的遊戲入口（複習與文章練習都走這裡）───────── */
const GAMEFN = {match:playMatch, quiz:playQuiz, build:playBuild, spell:playSpell,
                rush:playRush, dictate:playDictate, cloze:playCloze, trans:playTrans};
function openCustom(id, set, subtitle, back){
  stopTimer(); spellHandler = null;
  const g = GAMES.find(x => x.id === id);
  S.playedGames[id + ":" + S.level] = 1; save();
  main.innerHTML = `
    <div class="topbar"><div>
      <p class="eyebrow">${g.en}</p>
      <h1>${esc(g.name)}</h1>
      <p class="sub">${esc(subtitle || g.desc)}</p>
    </div><button class="btn line" id="quitGame">結束並返回</button></div>
    <div id="stage"></div>`;
  document.getElementById("quitGame").onclick = () => { stopTimer(); go(back || "games"); };
  GAMEFN[id](document.getElementById("stage"), set);
  window.scrollTo({top:0});
}

/* ══════════════════════════════════════════════════════════
   6. 聽力聽打
   ══════════════════════════════════════════════════════════ */
function playDictate(stage, custom){
  const set = (custom && custom.length ? custom : dueFirst(exPool()).slice(0, 6));
  if(!set.length){ stage.innerHTML = `<section class="card"><p class="muted">這個程度找不到適合的例句，換個程度試試。</p></section>`; return; }
  let i = 0, sc = 0, sum = 0;

  stage.innerHTML = `
    ${TTS.ok ? "" : `<section class="card" style="margin-bottom:14px"><p class="muted" style="margin:0">
      這個瀏覽器沒有語音合成，聽打會直接顯示句子，只能當抄寫練習。建議用 Chrome 或 Edge。</p></section>`}
    <div class="hud">
      <span class="chip">第 <b id="di">1</b> / ${set.length} 句</span>
      <span class="chip">得分 <b id="dsc">0</b></span>
      <span class="chip" id="davg">平均 <b>—</b></span>
      <span class="pill">打完按 Enter 送出</span>
    </div>
    <section class="card" id="dcard"></section>`;

  function render(){
    const it = set[i];
    document.getElementById("di").textContent = i + 1;
    const card = document.getElementById("dcard");
    card.innerHTML = `
      <div class="between">
        <span class="pill on">聽寫</span>
        <span class="row" style="gap:9px">${speakBtns(it.en)}</span>
      </div>
      <p class="muted" style="margin:14px 0 4px;font-size:13.5px">
        聽完把整句打出來。標點和大小寫不計分，聽不出來就先跳過。</p>
      <input class="inp" id="dinp" type="text" autocomplete="off" autocapitalize="off"
             spellcheck="false" placeholder="在這裡打出你聽到的句子">
      <div class="row" style="margin-top:12px">
        <button class="btn" id="dgo">送出</button>
        <button class="btn line sm" id="dhint">提示：看中文</button>
        <button class="btn line sm" id="dskip">跳過看答案</button>
      </div>
      <div class="why hidden" id="dwhy"></div>`;

    const inp = document.getElementById("dinp");
    const why = document.getElementById("dwhy");
    let settled = false;
    if(TTS.ok) setTimeout(() => TTS.say(it.en), 260);
    else { why.innerHTML = `<b>句子：</b>${esc(it.en)}`; why.classList.remove("hidden"); }
    inp.focus();

    const done = skipped => {
      if(settled) return;
      settled = true;
      const d = diffWords(inp.value, it.en);
      const pct = skipped ? 0 : d.pct;
      const gain = Math.round(pct / 5);
      sc += gain; sum += pct;
      document.getElementById("dsc").textContent = sc;
      document.getElementById("davg").innerHTML = "平均 <b>" + Math.round(sum / (i + 1)) + "%</b>";
      score("listening", pct >= 80);
      if(it.w) srsAnswer(it.w, pct >= 80, "dictate");
      inp.disabled = true;
      document.getElementById("dgo").disabled = true;
      why.innerHTML = `
        <b>${skipped ? "跳過了。" : "逐詞比對 " + d.hit + " / " + d.total + "（" + pct + "%）＋" + gain + " 分"}</b>
        ${skipped ? "" : diffHtml(d)}
        <div class="ex" style="margin-top:10px">
          <div class="en">${esc(it.en)}${speakBtns(it.en, {small:1})}</div>
          ${it.ez ? `<div class="zh">${esc(it.ez)}</div>` : ""}
          ${it.w ? `<div class="note">目標字 ${esc(it.w)}</div>` : ""}
        </div>
        <p class="faint" style="font-size:12px;margin:8px 0 0">
          綠色＝對，橘色＝你多打的，虛線＝你漏掉的</p>`;
      why.classList.remove("hidden");
      const nb = document.createElement("button");
      nb.className = "btn"; nb.style.marginTop = "14px";
      nb.textContent = i === set.length - 1 ? "看成績 →" : "下一句 →";
      why.after(nb);
      nb.onclick = () => {
        i++;
        if(i >= set.length) finish(stage, "dictate", sc, set.length * 20,
          `平均聽出 ${Math.round(sum / set.length)}% 的字。逐詞比對用的是最長共同子序列，所以少打一個字不會讓整句歸零。`);
        else render();
      };
      nb.focus();
    };
    document.getElementById("dgo").onclick = () => done(false);
    document.getElementById("dskip").onclick = () => done(true);
    document.getElementById("dhint").onclick = e => {
      e.target.disabled = true;
      const h = document.createElement("p");
      h.className = "faint"; h.style.cssText = "font-size:13px;margin:10px 0 0";
      h.textContent = it.ez || "（這句沒有中譯）";
      e.target.closest(".row").after(h);
    };
    inp.onkeydown = e => { if(e.key === "Enter"){ e.preventDefault(); done(false); } };
  }
  render();
}

/* ══════════════════════════════════════════════════════════
   7. 克漏字
   ══════════════════════════════════════════════════════════ */
function playCloze(stage, custom){
  const set = (custom && custom.length ? custom : dueFirst(clozePool()).slice(0, 8));
  if(!set.length){ stage.innerHTML = `<section class="card"><p class="muted">這個程度可用的例句不足，換個程度試試。</p></section>`; return; }
  const bank = clozePool().concat(exPool());
  let i = 0, sc = 0, right = 0;

  stage.innerHTML = `
    <div class="hud">
      <span class="chip">第 <b id="ci">1</b> / ${set.length} 題</span>
      <span class="chip">得分 <b id="csc">0</b></span>
      <span class="pill">可以按 A–D 作答</span>
    </div>
    <section class="card" id="qcard"></section>`;

  function render(){
    const it = set[i];
    const tk = toks(it.en);
    const at = it.at != null ? it.at : clozeIdx(it);
    /* 目標字可能帶著標點（句尾的 sick.），選項只顯示字，標點留在空格外面 */
    const raw = tk[at] || it.w;
    const mm = String(raw).match(/^([^A-Za-z]*)([A-Za-z'’-]+)([^A-Za-z]*)$/);
    const pre = mm ? mm[1] : "", shown = mm ? mm[2] : String(raw), post = mm ? mm[3] : "";
    document.getElementById("ci").textContent = i + 1;

    const others = distractors(it, bank, 3);
    const opts = shuffle([{w:shown, ok:1, ref:it}].concat(
      others.map(o => ({w:matchForm(o.w, shown, o), ok:0, ref:o}))));

    const blanked = tk.map((t, n) => n === at
      ? esc(pre) + `<span class="gap">${"_".repeat(Math.max(4, shown.length))}</span>` + esc(post)
      : esc(t)).join(" ");

    document.getElementById("qcard").innerHTML = `
      <div class="between">
        <span class="pill on">選出空格裡的字</span>
        <span class="pill">${esc(it.c || "")}</span>
      </div>
      <div class="qtext" style="margin-top:12px">${blanked}</div>
      ${it.ez ? `<p class="faint" style="font-size:13px;margin:-4px 0 12px">${esc(it.ez)}</p>` : ""}
      <div class="opts" id="copts">${opts.map((o, n) =>
        `<button class="opt" data-n="${n}"><span class="key">${"ABCD"[n]}</span>${esc(o.w)}</button>`).join("")}</div>
      <div class="why hidden" id="cwhy"></div>`;

    const box = document.getElementById("copts");
    box.onclick = e => {
      const b = e.target.closest("button[data-n]");
      if(!b || b.disabled) return;
      const o = opts[+b.dataset.n];
      box.querySelectorAll("button").forEach((btn, n) => {
        btn.disabled = true;
        if(opts[n].ok) btn.classList.add("right");
      });
      if(!o.ok) b.classList.add("wrong");
      score("vocab", !!o.ok);
      srsAnswer(it.w, !!o.ok, "cloze");
      if(o.ok){ right++; sc += 10; document.getElementById("csc").textContent = sc; }
      const why = document.getElementById("cwhy");
      why.innerHTML = `
        <b>${o.ok ? "正確，＋10 分。" : "答案是 " + esc(shown) + "。"}</b>
        ${!o.ok && o.ref ? `你選的 <b>${esc(o.w)}</b> 是「${esc(o.ref.zh)}」。` : ""}
        <div class="ex" style="margin-top:10px">
          <div class="en">${esc(it.en)}${speakBtns(it.en, {small:1})}</div>
          ${it.ez ? `<div class="zh">${esc(it.ez)}</div>` : ""}
          <div class="note">${esc(it.w)} ${it.pos ? esc(it.pos) : ""} ${esc(it.zh || "")}</div>
        </div>`;
      why.classList.remove("hidden");
      const nb = document.createElement("button");
      nb.className = "btn"; nb.style.marginTop = "14px";
      nb.textContent = i === set.length - 1 ? "看成績 →" : "下一題 →";
      why.after(nb);
      nb.onclick = () => {
        i++;
        if(i >= set.length) finish(stage, "cloze", sc, set.length * 10,
          `答對 ${right} / ${set.length} 題。答錯的字已經進錯題本，明天會再出現。`);
        else render();
      };
      nb.focus();
    };
  }
  render();
}
/* 干擾選項從全庫挑同詞性、夠常見的字；本級題池只有幾百字，不夠用 */
function distractors(it, bank, n){
  const same = [];
  for(const x of wordIndex().values()){
    if(x.w === it.w || x.pos !== it.pos || x.zh === it.zh) continue;
    if(!/^[a-z]{3,12}$/.test(x.w) || (x.f || 9e5) > 14000) continue;
    same.push(x);
    if(same.length >= 500) break;
  }
  const out = distinctGloss(same, n);
  if(out.length < n){
    const seen = new Set(out.map(x => x.zh).concat([it.zh]));
    for(const x of shuffle(bank)){
      if(x.w === it.w || seen.has(x.zh)) continue;
      seen.add(x.zh); out.push(x);
      if(out.length === n) break;
    }
  }
  return out;
}
/* 干擾選項要跟正解同一個字形，否則答案從文法就能猜出來 */
function matchForm(base, shown, ref){
  const s = String(shown), b = String(base);
  const cap = /^[A-Z]/.test(s);
  let out = b;
  const bare = s.replace(/[^A-Za-z]/g, "");
  if(/ing$/.test(bare) && ref && ref.pos === "v.") out = b.replace(/e$/, "") + "ing";
  else if(/ed$/.test(bare) && ref && ref.pos === "v.") out = /e$/.test(b) ? b + "d" : b + "ed";
  else if(/s$/.test(bare) && !/ss$/.test(bare) && ref && (ref.pos === "n." || ref.pos === "v.")) out = b + "s";
  return cap ? out.charAt(0).toUpperCase() + out.slice(1) : out;
}

/* ══════════════════════════════════════════════════════════
   8. 中翻英
   ══════════════════════════════════════════════════════════ */
function playTrans(stage, custom){
  /* 看中文寫英文，題目要有中譯，而且必須是人翻的：
     機器翻譯拿來當提示可以，拿來當「參考答案」不行。 */
  const set = (custom && custom.length ? custom
    : dueFirst(exPool().filter(w => w.ez && w.es !== "m")).slice(0, 6));
  if(!set.length){ stage.innerHTML = `<section class="card"><p class="muted">這個程度找不到附中譯的例句，換個程度試試。</p></section>`; return; }
  let i = 0, sc = 0, sum = 0;

  stage.innerHTML = `
    <div class="hud">
      <span class="chip">第 <b id="ti">1</b> / ${set.length} 句</span>
      <span class="chip">得分 <b id="tsc">0</b></span>
      <span class="chip" id="tavg">平均 <b>—</b></span>
      <span class="pill">打完按 Enter 送出</span>
    </div>
    <section class="card" id="tcard"></section>`;

  function render(){
    const it = set[i];
    document.getElementById("ti").textContent = i + 1;
    const card = document.getElementById("tcard");
    card.innerHTML = `
      <div class="between">
        <span class="pill on">把中文寫成英文</span>
        ${it.w ? `<span class="pill">要用到 ${esc(it.w)}</span>` : ""}
      </div>
      <div class="qtext" style="margin-top:12px">${esc(it.ez)}</div>
      <p class="muted" style="margin:-4px 0 8px;font-size:13px">
        寫法不只一種，比對用的是參考句，意思對但用字不同是正常的。</p>
      <input class="inp" id="tinp" type="text" autocomplete="off" spellcheck="false"
             placeholder="用英文寫出這句話">
      <div class="row" style="margin-top:12px">
        <button class="btn" id="tgo">送出</button>
        <button class="btn line sm" id="thint">提示：給前兩個字</button>
        <button class="btn line sm" id="tskip">跳過看答案</button>
      </div>
      <div class="why hidden" id="twhy"></div>`;

    const inp = document.getElementById("tinp");
    const why = document.getElementById("twhy");
    let settled = false;
    inp.focus();

    const done = skipped => {
      if(settled) return;
      settled = true;
      const d = diffWords(inp.value, it.en);
      const pct = skipped ? 0 : d.pct;
      const gain = Math.round(pct / 5);
      sc += gain; sum += pct;
      document.getElementById("tsc").textContent = sc;
      document.getElementById("tavg").innerHTML = "平均 <b>" + Math.round(sum / (i + 1)) + "%</b>";
      score("grammar", pct >= 70);
      if(it.w) srsAnswer(it.w, pct >= 70, "trans");
      inp.disabled = true;
      document.getElementById("tgo").disabled = true;
      why.innerHTML = `
        <b>${skipped ? "跳過了。" : "和參考句重疊 " + d.hit + " / " + d.total + "（" + pct + "%）＋" + gain + " 分"}</b>
        ${skipped ? "" : diffHtml(d)}
        <div class="ex" style="margin-top:10px">
          <div class="en">${esc(it.en)}${speakBtns(it.en, {small:1})}</div>
          <div class="zh">${esc(it.ez)}</div>
        </div>
        <p class="faint" style="font-size:12px;margin:8px 0 0">
          分數低不代表你錯了，先看參考句差在哪；如果你的版本也通，記下來就好。</p>`;
      why.classList.remove("hidden");
      const nb = document.createElement("button");
      nb.className = "btn"; nb.style.marginTop = "14px";
      nb.textContent = i === set.length - 1 ? "看成績 →" : "下一句 →";
      why.after(nb);
      nb.onclick = () => {
        i++;
        if(i >= set.length) finish(stage, "trans", sc, set.length * 20,
          `平均和參考句重疊 ${Math.round(sum / set.length)}%。這個遊戲的重點是先寫出來，再跟參考句對照。`);
        else render();
      };
      nb.focus();
    };
    document.getElementById("tgo").onclick = () => done(false);
    document.getElementById("tskip").onclick = () => done(true);
    document.getElementById("thint").onclick = e => {
      e.target.disabled = true;
      inp.value = toks(it.en).slice(0, 2).join(" ") + " ";
      inp.focus();
    };
    inp.onkeydown = e => { if(e.key === "Enter"){ e.preventDefault(); done(false); } };
  }
  render();
}

/* ══════════════════════════════════════════════════════════
   查字浮窗：閱讀與每日一篇都用它
   ══════════════════════════════════════════════════════════ */
let popEl = null;
function closePop(){ if(popEl){ popEl.remove(); popEl = null; } }
function showPop(anchor, tok){
  closePop();
  const info = lookup(tok);
  const p = document.createElement("div");
  p.className = "pop";
  if(info){
    const k = S.level + ":" + info.w, e = S.srs[k];
    p.innerHTML = `
      <div class="between">
        <b>${esc(info.w)}</b>
        <span class="row" style="gap:6px">
          <span class="chip lvl">${esc(info.c || "")}</span>
          ${speakBtns(info.w, {small:1})}
        </span>
      </div>
      ${info.ipa ? `<div class="ipa">${esc(info.ipa)}</div>` : ""}
      <div class="pz">${esc(info.pos || "")} ${esc(info.zh || "")}</div>
      ${info.en ? `<div class="ex"><div class="en" style="font-size:14px">${esc(info.en)}</div>
        ${info.ez ? `<div class="zh">${esc(info.ez)}</div>` : ""}</div>` : ""}
      <div class="row" style="margin-top:10px">
        <button class="btn sm" data-add="${esc(info.w)}">${e ? "重設為明天複習" : "加入複習"}</button>
      </div>
      <p class="faint mono" style="font-size:10.5px;margin:8px 0 0">
        ${e ? "第 " + e.box + " 盒 · 下次 " + e.due : "還沒進複習清單"}${tok.toLowerCase() !== info.w.toLowerCase() ? " · 原形 " + esc(info.w) : ""}</p>`;
  }else{
    p.innerHTML = `<b>${esc(tok)}</b>
      <div class="pz">單字庫裡找不到這個字（可能是人名、地名或變化形）。</div>`;
  }
  document.body.appendChild(p);
  popEl = p;
  const r = anchor.getBoundingClientRect();
  const w = p.offsetWidth, h = p.offsetHeight;
  let left = r.left + r.width / 2 - w / 2;
  left = Math.max(10, Math.min(left, innerWidth - w - 10));
  let top = r.bottom + 8;
  if(top + h > innerHeight - 10) top = Math.max(10, r.top - h - 8);
  p.style.left = left + "px";
  p.style.top = top + "px";
  const add = p.querySelector("[data-add]");
  if(add) add.onclick = () => {
    const k = S.level + ":" + add.dataset.add;
    const e = S.srs[k] || {box:0, c:0, w:0};
    e.box = Math.min(e.box, 1); e.due = dstr(1);
    S.srs[k] = e; save();
    toast(add.dataset.add + " 已排進明天的複習");
    closePop();
  };
}
document.addEventListener("click", e => {
  const t = e.target.closest && e.target.closest(".wtok");
  if(t){ e.preventDefault(); showPop(t, t.dataset.t || t.textContent); return; }
  if(popEl && !e.target.closest(".pop")) closePop();
});
addEventListener("scroll", () => closePop(), {passive:true});

/* 把一段文字變成可點的字；不在單字庫的字標虛線 */
function markup(text, opts){
  const band = (opts && opts.band);
  return String(text).split(/([A-Za-z][A-Za-z'’]*)/g).map((piece, n) => {
    if(n % 2 === 0) return esc(piece);
    const info = lookup(piece);
    let cls = "wtok";
    if(!info) cls += " unk";
    else if(info.fn) cls += " fn";
    else if(band){
      const c = info.c || "";
      if(/^(A1|A2)$/.test(c)) cls += " b1";
      else if(/^(B1|B2)$/.test(c)) cls += " b2";
      else cls += " b3";
      if(S.known[S.level + ":" + info.w]) cls += " kn";
    }
    return `<span class="${cls}" data-t="${esc(piece)}">${esc(piece)}</span>`;
  }).join("");
}
/* 斷句：不用 lookbehind，舊瀏覽器也能跑；縮寫不當成句尾 */
const ABBR = /\b(mr|mrs|ms|dr|prof|st|vs|etc|no|fig|e\.g|i\.e|approx)\.$/i;
function splitSents(t){
  const out = []; let cur = "";
  String(t).replace(/\s+/g, " ").trim().split(" ").forEach(w => {
    if(!w) return;
    cur += (cur ? " " : "") + w;
    if(/[.!?][")'’”\]]?$/.test(w) && !ABBR.test(w) && toks(cur).length >= 3){ out.push(cur); cur = ""; }
  });
  if(cur.trim()) out.push(cur.trim());
  return out.filter(s => s.length > 1);
}

/* ══════════════════════════════════════════════════════════
   複習：到期字 + 錯題本
   ══════════════════════════════════════════════════════════ */
VIEWS.review = () => {
  const due = dueWords(), wrongs = wrongRows(), spread = boxSpread();
  const tracked = trackedCount(), maxb = Math.max(1, ...spread);
  const answered = SKILLKEYS.reduce((n,k) => n + S.skill[k].t, 0);

  main.innerHTML = header("Review", "今天該複習什麼",
    `答對就往後排，答錯就退回來。目前追蹤 <b>${tracked}</b> 個字，${lv().zh}（${lv().cefr}）。`, true) + `
    <div class="statrow">
      <div class="stat ${due.length ? "hot" : ""}"><div class="k">今天到期</div><div class="v">${due.length}</div></div>
      <div class="stat"><div class="k">錯題本</div><div class="v">${wrongs.length}</div></div>
      <div class="stat"><div class="k">已熟記</div><div class="v">${Object.keys(S.known).filter(k => k.startsWith(S.level + ":")).length}</div></div>
      <div class="stat"><div class="k">總作答</div><div class="v">${answered}</div></div>
    </div>

    <div class="twocol" style="margin-top:14px">
      <section class="card">
        <h2>開始今天的複習</h2>
        <p class="sub" style="font-size:13px">
          ${due.length ? `有 ${due.length} 個字到期了。到期的字在任何練習裡都會被排到前面，下面兩顆按鈕是只練到期字的版本。`
                       : "今天沒有到期的字。可以先去玩一般練習累積清單，或者直接複習錯題本。"}</p>
        <div class="row" style="margin-top:14px">
          <button class="btn" id="revCloze">克漏字複習</button>
          <button class="btn line" id="revDict">聽打複習</button>
          <button class="btn line" id="revTrans">中翻英複習</button>
        </div>
      </section>
      <section class="card">
        <h2>記憶盒分佈</h2>
        <p class="sub" style="font-size:13px">越右邊代表間隔越長。答錯會退兩盒。</p>
        <div class="boxbar">${spread.map((n, b) => `
          <div class="bx" title="第 ${b} 盒：${n} 個字">
            <i style="height:${Math.round(n / maxb * 100)}%"></i>
            <span class="mono">${n}</span>
            <em class="mono">${SRS_STEPS[b] === 0 ? "當天" : SRS_STEPS[b] + "天"}</em>
          </div>`).join("")}</div>
      </section>
    </div>

    <div class="twocol" style="margin-top:14px">
      <section class="card">
        <h2>能力正確率</h2>
        <div class="skills" style="margin-top:14px">
          ${SKILLKEYS.map(k => `<div class="skill">
            <div class="between"><span class="n">${SKILLNAME[k]}</span>
              <span class="mono faint">${S.skill[k].c} / ${S.skill[k].t} · ${accuracy(k)}%</span></div>
            <div class="bar"><i style="width:${accuracy(k)}%"></i></div></div>`).join("")}
        </div>
      </section>
      <section class="card">
        <h2>到期的字</h2>
        ${due.length ? `<div class="wlist" style="max-height:260px;margin-top:12px">` + due.slice(0, 60).map(w => `
          <div class="wrow"><div>
            <b>${esc(w.w)}</b> <span class="faint mono" style="font-size:11px">${esc(w.c || "")}</span>
            <div class="faint" style="font-size:12.5px">${esc(w.zh)}</div>
          </div>${speakBtns(w.w, {small:1})}</div>`).join("")
          + `</div>${due.length > 60 ? `<p class="faint mono" style="font-size:11px;margin-top:8px">只列前 60 個，共 ${due.length} 個</p>` : ""}`
        : `<p class="muted" style="margin-top:12px">目前沒有到期的字。</p>`}
      </section>
    </div>

    <h2 style="margin:26px 0 12px">錯題本</h2>
    ${wrongs.length ? `<div class="wlist">` + wrongs.map(r => `
      <div class="wrow">
        <div>
          <b>${esc(r.w)}</b>
          <span class="chip lvl" style="margin-left:6px">錯 ${r.n} 次</span>
          <span class="faint mono" style="font-size:11px">${esc(r.last)}${r.tag ? " · " + esc(r.tag) : ""}</span>
          <div class="faint" style="font-size:12.5px">${esc(r.info.zh)}${r.info.ipa ? " " + esc(r.info.ipa) : ""}</div>
        </div>
        <span class="row" style="gap:6px">
          ${speakBtns(r.w, {small:1})}
          <button class="btn line sm" data-clear="${esc(r.k)}">移除</button>
        </span>
      </div>`).join("") + `</div>`
    : `<p class="muted">錯題本是空的。答錯的字會自動進來，連續答對三次後畢業。</p>`}`;

  wireLevels();
  const start = (id, label) => {
    const set = reviewSet(id === "cloze" ? 8 : 6);
    if(!set.length){ toast("這個程度沒有可用的例句"); return; }
    openCustom(id, set, label, "review");
  };
  document.getElementById("revCloze").onclick = () => start("cloze", "只出到期與錯過的字");
  document.getElementById("revDict").onclick  = () => start("dictate", "聽寫到期字的例句");
  document.getElementById("revTrans").onclick = () => start("trans", "把到期字的例句寫回英文");
  main.querySelectorAll("[data-clear]").forEach(b => b.onclick = () => {
    delete S.wrongs[b.dataset.clear]; save(); go("review");
  });
};

/* ══════════════════════════════════════════════════════════
   閱讀：內建分級短文
   ══════════════════════════════════════════════════════════ */
const RLV = ["A2","B1","B2","C1"];
VIEWS.reading = () => {
  const doneN = READING.filter(a => S.read[a.id]).length;
  main.innerHTML = header("Reading", "分級閱讀",
    `${READING.length} 篇短文，A2 到 C1。每個字都可以點開查釋義，讀完有理解測驗。已讀 <b>${doneN}</b> 篇。`, false)
    + RLV.map(l => {
      const list = READING.filter(a => a.lv === l);
      if(!list.length) return "";
      return `<h2 style="margin:26px 0 12px">${l} <span class="faint mono" style="font-size:12px">${list.length} 篇</span></h2>
      <div class="artgrid">` + list.map(a => {
        const r = S.read[a.id];
        const n = a.body.reduce((x,p) => x + toks(p).length, 0);
        return `<button class="acard" data-art="${a.id}">
          <span class="row" style="gap:7px">
            <span class="chip lvl">${a.lv}</span>
            <span class="faint mono" style="font-size:10.5px">${n} words</span>
          </span>
          <b>${esc(a.title)}</b>
          <span class="zh">${esc(a.zh)}</span>
          <span class="best">${r ? "測驗 " + r.sc + " / " + r.tot + (r.sc === r.tot ? " · 全對" : "") : "還沒讀"}
            ${a.tags.map(t => "· " + esc(t)).join(" ")}</span>
        </button>`;
      }).join("") + `</div>`;
    }).join("");
  main.querySelectorAll("[data-art]").forEach(b => b.onclick = () => openArticle(b.dataset.art));
};

function openArticle(id){
  const a = READING.find(x => x.id === id);
  if(!a) return go("reading");
  const n = a.body.reduce((x,p) => x + toks(p).length, 0);
  main.innerHTML = `
    <div class="topbar"><div>
      <p class="eyebrow">${a.lv} · ${n} words · ${a.tags.join(" / ")}</p>
      <h1>${esc(a.title)}</h1>
      <p class="sub">${esc(a.zh)}　<span class="faint">點任何一個字可以查釋義；段落開頭的喇叭會朗讀整段。</span></p>
    </div><button class="btn line" id="backRead">← 回列表</button></div>

    <div class="deck" style="grid-template-columns:minmax(0,1fr) 260px">
      <div>
        <section class="card abody">
          ${a.body.map((p, i) => `<div class="para">
            <div class="prow">${speakBtns(p, {small:1})}<span class="faint mono">${i + 1}</span></div>
            <p>${markup(p)}</p>
          </div>`).join("")}
        </section>
        <section class="card" style="margin-top:14px" id="rquiz"></section>
      </div>
      <div style="display:grid;gap:14px;align-content:start">
        <section class="card">
          <h2 style="font-size:17px">生字</h2>
          <div class="glist">${a.gloss.map(g => `<div class="grow">
            <div><b>${esc(g.w)}</b><div class="faint" style="font-size:12.5px">${esc(g.zh)}</div></div>
            ${speakBtns(g.w, {small:1})}</div>`).join("")}</div>
        </section>
        <section class="card">
          <h2 style="font-size:17px">拿這篇去練</h2>
          <p class="sub" style="font-size:12.5px">用這篇文章自己的句子出題。</p>
          <div style="display:grid;gap:8px;margin-top:12px">
            <button class="btn sm" id="artDict">聽打這篇的句子</button>
            <button class="btn line sm" id="artCloze">克漏字（挖掉文章裡的字）</button>
          </div>
        </section>
      </div>
    </div>`;
  document.getElementById("backRead").onclick = () => go("reading");
  renderReadQuiz(a);

  const sents = a.body.flatMap(p => splitSents(p)).filter(s => {
    const n2 = toks(s).length; return n2 >= 5 && n2 <= 18;
  });
  document.getElementById("artDict").onclick = () => {
    if(!sents.length){ toast("這篇沒有長度合適的句子"); return; }
    openCustom("dictate", shuffle(sents).slice(0, 6).map(s => ({en:s, ez:"", w:null})),
      "題目來自《" + a.title + "》", "reading");
  };
  document.getElementById("artCloze").onclick = () => {
    const set = articleCloze(a, 8);
    if(set.length < 3){ toast("這篇能出的克漏字太少"); return; }
    openCustom("cloze", set, "題目來自《" + a.title + "》", "reading");
  };
  window.scrollTo({top:0});
}

/* 從文章句子生成克漏字：挑有釋義、且不是最常見功能詞的字 */
const STOP = new Set(("the a an and or but if of to in on at for with as by from that this these those " +
  "is are was were be been being do does did have has had will would can could should may might must " +
  "it its he she they them his her their you your we our i me my not no so than then there here " +
  "about into over under out up down when where which who whom what how all any some more most other").split(" "));
function articleCloze(a, want){
  const out = [];
  a.body.flatMap(p => splitSents(p)).forEach(s => {
    const tk = toks(s);
    if(tk.length < 6 || tk.length > 20) return;
    const cands = tk.map((t, n) => ({t, n})).filter(x => {
      const bare = x.t.replace(/[^A-Za-z]/g, "").toLowerCase();
      if(bare.length < 4 || STOP.has(bare)) return false;
      const info = lookup(bare);
      return !!(info && info.zh && !info.fn);
    });
    if(!cands.length) return;
    const pickOne = cands[Math.floor(Math.random() * cands.length)];
    const info = lookup(pickOne.t.replace(/[^A-Za-z]/g, "").toLowerCase());
    out.push(Object.assign({}, info, {en:s, ez:"", at:pickOne.n}));
  });
  return shuffle(out).slice(0, want);
}

function renderReadQuiz(a){
  const box = document.getElementById("rquiz");
  let i = 0, sc = 0;
  const step = () => {
    if(i >= a.quiz.length){
      S.read[a.id] = {sc, tot:a.quiz.length, at:today()}; save();
      addXp(sc * 5);
      box.innerHTML = `<p class="eyebrow">Comprehension</p>
        <h2>理解測驗：${sc} / ${a.quiz.length}</h2>
        <p class="muted" style="margin-top:6px">${sc === a.quiz.length
          ? "全對。這個程度對你來說是舒適區，可以往上一級試試。"
          : sc >= a.quiz.length - 1 ? "幾乎全對，程度剛好。"
          : "有幾題沒抓到，回頭把對應的段落再讀一次會比重讀全文有用。"}</p>
        <div class="row" style="margin-top:14px">
          <button class="btn line" id="rqAgain">再測一次</button>
          <button class="btn line" id="rqBack">回列表</button>
        </div>`;
      document.getElementById("rqAgain").onclick = () => { i = 0; sc = 0; step(); };
      document.getElementById("rqBack").onclick = () => go("reading");
      return;
    }
    const q = a.quiz[i];
    box.innerHTML = `<p class="eyebrow">Comprehension ${i + 1} / ${a.quiz.length}</p>
      <div class="qtext" style="margin-top:10px">${esc(q.q)}</div>
      <div class="opts" id="rqo">${q.opts.map((o, n) =>
        `<button class="opt" data-n="${n}"><span class="key">${"ABCD"[n]}</span>${esc(o)}</button>`).join("")}</div>
      <div class="why hidden" id="rqw"></div>`;
    const opts = document.getElementById("rqo");
    opts.onclick = e => {
      const b = e.target.closest("button[data-n]");
      if(!b || b.disabled) return;
      const okAns = +b.dataset.n === q.a;
      opts.querySelectorAll("button").forEach((btn, n) => {
        btn.disabled = true;
        if(n === q.a) btn.classList.add("right");
      });
      if(!okAns) b.classList.add("wrong");
      score("reading", okAns);
      if(okAns) sc++;
      const why = document.getElementById("rqw");
      why.innerHTML = `<b>${okAns ? "對了。" : "答案是 " + "ABCD"[q.a] + "。"}</b> ${esc(q.why)}`;
      why.classList.remove("hidden");
      const nb = document.createElement("button");
      nb.className = "btn"; nb.style.marginTop = "14px";
      nb.textContent = i === a.quiz.length - 1 ? "看結果 →" : "下一題 →";
      why.after(nb);
      nb.onclick = () => { i++; step(); };
      nb.focus();
    };
  };
  step();
}

/* ══════════════════════════════════════════════════════════
   每日一篇：貼上或抓取任何文章，拿自己的單字庫去分析它
   ══════════════════════════════════════════════════════════ */
const FEEDS = [
  {n:"News in Levels", u:"https://www.newsinlevels.com/", d:"同一則新聞三種難度，每天更新"},
  {n:"VOA Learning English", u:"https://learningenglish.voanews.com/", d:"慢速新聞，A2–B2"},
  {n:"Breaking News English", u:"https://breakingnewsenglish.com/", d:"七個難度，自己挑一篇"},
  {n:"ELLLO", u:"https://elllo.org/", d:"三千堂聽力課，都有逐字稿"},
  {n:"Simple English Wikipedia", u:"https://simple.wikipedia.org/wiki/Special:Random", d:"隨機一篇簡化維基"}
];
function htmlToText(html){
  try{
    const doc = new DOMParser().parseFromString(html, "text/html");
    doc.querySelectorAll("script,style,nav,header,footer,aside,form,noscript").forEach(n => n.remove());
    const root = doc.querySelector("article") || doc.querySelector("main") || doc.body;
    if(!root) return "";
    const ps = [...root.querySelectorAll("p")].map(p => p.textContent.trim()).filter(t => toks(t).length >= 8);
    return (ps.length ? ps.join("\n\n") : root.textContent).replace(/\n{3,}/g, "\n\n").trim();
  }catch(e){ return ""; }
}
function rssItems(xml){
  try{
    const doc = new DOMParser().parseFromString(xml, "text/xml");
    const nodes = [...doc.querySelectorAll("item, entry")].slice(0, 25);
    return nodes.map(it => ({
      title: (it.querySelector("title") || {}).textContent || "(no title)",
      link: ((it.querySelector("link") || {}).textContent || "").trim()
            || (it.querySelector("link") ? it.querySelector("link").getAttribute("href") : "") || ""
    })).filter(x => x.link);
  }catch(e){ return []; }
}
async function grab(url, useProxy){
  const tries = useProxy
    ? ["https://r.jina.ai/" + url, "https://api.allorigins.win/raw?url=" + encodeURIComponent(url)]
    : [url];
  let lastErr = "";
  for(const u of tries){
    try{
      const res = await fetch(u, {redirect:"follow"});
      if(!res.ok){ lastErr = "HTTP " + res.status; continue; }
      return {text: await res.text(), via: u === url ? "direct" : "proxy"};
    }catch(e){ lastErr = e.message || String(e); }
  }
  throw new Error(lastErr || "抓不到內容");
}

function analyse(text){
  const tk = String(text).match(/[A-Za-z][A-Za-z'’]*/g) || [];
  const uniq = new Map();
  tk.forEach(t => {
    const key = t.toLowerCase();
    uniq.set(key, (uniq.get(key) || 0) + 1);
  });
  let a = 0, b = 0, c = 0, unknownDict = 0;
  const news = [];
  uniq.forEach((cnt, key) => {
    const info = lookup(key);
    if(!info){ unknownDict++; return; }
    const band = info.c || "";
    if(info.fn || /^(A1|A2)$/.test(band)) a++;
    else if(/^(B1|B2)$/.test(band)) b++;
    else c++;
    /* 生字清單排除功能詞與全英文最常見的 500 字：讀 B2 文章的人不需要
       被提醒 people / think 這種字，那只會把真正該學的字淹掉。 */
    if(!info.fn && !S.known[S.level + ":" + info.w] && !STOP.has(key)
       && key.length > 3 && (info.f || 9e5) > 500)
      news.push({key, cnt, info});
  });
  news.sort((x, y) => y.cnt - x.cnt || (x.info.f || 9e5) - (y.info.f || 9e5));
  return {total:tk.length, uniq:uniq.size, a, b, c, unknownDict, news};
}

VIEWS.daily = () => {
  const t = today(), cached = S.feed[t];
  const isFile = location.protocol === "file:";
  main.innerHTML = header("Daily", "每日一篇",
    "把任何英文文章丟進來，用你自己的單字庫分析它：哪些字你已經熟記、哪些是生字，然後直接拿這篇文章出題。", false) + `

    <section class="card">
      <h2 style="font-size:18px">來源</h2>
      <p class="sub" style="font-size:13px">點開挑一篇，把文章網址貼回下面，或直接複製全文。</p>
      <div class="srcrow">${FEEDS.map(f => `<a class="srcpick" href="${f.u}" target="_blank" rel="noopener">
        <b>${esc(f.n)}</b><span>${esc(f.d)}</span></a>`).join("")}</div>
    </section>

    <div class="twocol" style="margin-top:14px">
      <section class="card">
        <h2 style="font-size:18px">貼上全文</h2>
        <p class="sub" style="font-size:13px">最穩的方式，不需要連外，貼進來就能用。</p>
        <textarea class="inp ta" id="dfText" rows="7" spellcheck="false"
          placeholder="把文章內容貼在這裡…"></textarea>
        <div class="row" style="margin-top:10px">
          <input class="inp" id="dfTitle" style="max-width:220px" placeholder="標題（可留空）">
          <button class="btn" id="dfGo">分析這篇</button>
        </div>
      </section>
      <section class="card">
        <h2 style="font-size:18px">從網址抓取</h2>
        <p class="sub" style="font-size:13px">
          支援文章頁與 RSS。${isFile
            ? `你現在是用 <code class="mono">file://</code> 開這個檔案，瀏覽器會因為 CORS 擋掉直接抓取，所以需要勾下面的代理。`
            : `先試直接抓取，失敗再考慮代理。`}</p>
        <input class="inp" id="dfUrl" placeholder="https://…">
        <label class="ckrow"><input type="checkbox" id="dfProxy"${isFile ? " checked" : ""}>
          <span>經由代理抓取（會把這個網址送給第三方服務 r.jina.ai 或 allorigins，它們才能繞過 CORS。不想讓別人知道你在讀什麼就別勾，改用左邊貼上全文。）</span></label>
        <div class="row" style="margin-top:10px">
          <button class="btn line" id="dfFetch">抓取</button>
          <span class="faint mono" id="dfStat" style="font-size:11.5px"></span>
        </div>
        <div id="dfList"></div>
      </section>
    </div>

    <div id="dfOut">${cached ? "" : `<p class="muted" style="margin-top:18px">
      今天還沒有分析過文章。分析結果會存在這台裝置上，明天自動換新。</p>`}</div>`;

  const out = document.getElementById("dfOut");
  const run = (title, text) => {
    if(toks(text).length < 40){ toast("文字太短，至少要 40 個字"); return; }
    S.feed[t] = {title: title || "未命名文章", text: String(text).slice(0, 24000), at:t};
    save();
    paintFeed();
  };
  function paintFeed(){
    const f = S.feed[t];
    if(!f){ out.innerHTML = ""; return; }
    const r = analyse(f.text);
    const inDict = r.uniq - r.unknownDict;
    const cov = r.uniq ? Math.round(inDict / r.uniq * 100) : 0;
    out.innerHTML = `
      <h2 style="margin:26px 0 12px">${esc(f.title)}</h2>
      <div class="statrow">
        <div class="stat"><div class="k">總詞數</div><div class="v">${r.total}</div></div>
        <div class="stat"><div class="k">不同的字</div><div class="v">${r.uniq}</div></div>
        <div class="stat"><div class="k">單字庫查得到</div><div class="v">${cov}<small>%</small></div></div>
        <div class="stat ${r.news.length > 40 ? "hot" : ""}"><div class="k">值得學的生字</div><div class="v">${r.news.length}</div></div>
      </div>
      <div class="deck" style="grid-template-columns:minmax(0,1fr) 280px;margin-top:14px">
        <div>
          <section class="card abody">
            <div class="between" style="margin-bottom:12px">
              <span class="row" style="gap:8px">
                <span class="lg"><i class="sw b1"></i>A1–A2</span>
                <span class="lg"><i class="sw b2"></i>B1–B2</span>
                <span class="lg"><i class="sw b3"></i>C1 以上</span>
                <span class="lg"><i class="sw unk"></i>查不到</span>
              </span>
              <span class="row">${speakBtns(splitSents(f.text)[0] || "", {small:1})}</span>
            </div>
            ${f.text.split(/\n{2,}/).filter(p => p.trim()).map((p, i) => `<div class="para">
              <div class="prow">${speakBtns(p.slice(0, 600), {small:1})}<span class="faint mono">${i + 1}</span></div>
              <p>${markup(p, {band:1})}</p></div>`).join("")}
          </section>
        </div>
        <div style="display:grid;gap:14px;align-content:start">
          <section class="card">
            <h2 style="font-size:17px">生字（依出現次數）</h2>
            <p class="sub" style="font-size:12.5px">還沒標記熟記的字，已排除功能詞與最常見的 500 字。</p>
            <div class="glist" style="max-height:340px;overflow-y:auto">${r.news.slice(0, 40).map(x => `
              <div class="grow">
                <div><b>${esc(x.info.w)}</b>
                  <span class="chip lvl" style="margin-left:5px">${esc(x.info.c || "")}</span>
                  <span class="faint mono" style="font-size:10.5px">×${x.cnt}</span>
                  <div class="faint" style="font-size:12.5px">${esc(x.info.zh || "")}</div></div>
                <span class="row" style="gap:5px">${speakBtns(x.info.w, {small:1})}
                  <button class="btn line sm" data-srs="${esc(x.info.w)}">加入複習</button></span>
              </div>`).join("")}</div>
            ${r.news.length ? `<button class="btn sm" id="dfAddAll" style="margin-top:12px">
              把前 20 個都加入複習</button>` : ""}
          </section>
          <section class="card">
            <h2 style="font-size:17px">拿這篇去練</h2>
            <div style="display:grid;gap:8px;margin-top:10px">
              <button class="btn sm" id="dfDict">聽打這篇的句子</button>
              <button class="btn line sm" id="dfCloze">克漏字</button>
              <button class="btn line sm" id="dfClear">清掉這篇</button>
            </div>
          </section>
        </div>
      </div>`;

    const addOne = w => {
      const k = S.level + ":" + w;
      const e = S.srs[k] || {box:0, c:0, w:0};
      e.box = Math.min(e.box, 1); e.due = dstr(1);
      S.srs[k] = e; save();
    };
    out.querySelectorAll("[data-srs]").forEach(b => b.onclick = () => {
      addOne(b.dataset.srs); b.textContent = "已排入"; b.disabled = true;
    });
    const all = document.getElementById("dfAddAll");
    if(all) all.onclick = () => {
      r.news.slice(0, 20).forEach(x => addOne(x.info.w));
      toast("已把 " + Math.min(20, r.news.length) + " 個字排進明天的複習");
      go("daily");
    };
    const sents = splitSents(f.text).filter(s => { const n = toks(s).length; return n >= 5 && n <= 18; });
    document.getElementById("dfDict").onclick = () => {
      if(!sents.length){ toast("找不到長度合適的句子"); return; }
      openCustom("dictate", shuffle(sents).slice(0, 6).map(s => ({en:s, ez:"", w:null})),
        "題目來自你今天的文章", "daily");
    };
    document.getElementById("dfCloze").onclick = () => {
      const set = articleCloze({body:[f.text]}, 8);
      if(set.length < 3){ toast("這篇能出的克漏字太少"); return; }
      openCustom("cloze", set, "題目來自你今天的文章", "daily");
    };
    document.getElementById("dfClear").onclick = () => { delete S.feed[t]; save(); go("daily"); };
  }

  document.getElementById("dfGo").onclick = () =>
    run(document.getElementById("dfTitle").value.trim(), document.getElementById("dfText").value);

  document.getElementById("dfFetch").onclick = async () => {
    const url = document.getElementById("dfUrl").value.trim();
    const stat = document.getElementById("dfStat");
    const list = document.getElementById("dfList");
    if(!/^https?:\/\//i.test(url)){ toast("請貼完整網址（含 https://）"); return; }
    const proxy = document.getElementById("dfProxy").checked;
    stat.textContent = "抓取中…"; list.innerHTML = "";
    try{
      const {text, via} = await grab(url, proxy);
      const items = /^\s*<\?xml|<rss|<feed/i.test(text) ? rssItems(text) : [];
      if(items.length){
        stat.textContent = "這是 RSS，共 " + items.length + " 篇（" + via + "）";
        list.innerHTML = `<div class="wlist" style="max-height:240px;margin-top:12px">` + items.map(it =>
          `<div class="wrow"><div style="font-size:13.5px">${esc(it.title)}</div>
           <button class="btn line sm" data-pick="${esc(it.link)}">抓這篇</button></div>`).join("") + `</div>`;
        list.querySelectorAll("[data-pick]").forEach(b => b.onclick = async () => {
          stat.textContent = "抓取文章中…";
          try{
            const r2 = await grab(b.dataset.pick, proxy);
            const body = /<html|<body|<p[ >]/i.test(r2.text) ? htmlToText(r2.text) : r2.text;
            if(toks(body).length < 40) throw new Error("抓到的內容太短");
            stat.textContent = "完成";
            run(b.previousElementSibling ? b.previousElementSibling.textContent : "抓取的文章", body);
          }catch(e2){ stat.textContent = "失敗：" + e2.message; }
        });
      }else{
        const body = /<html|<body|<p[ >]/i.test(text) ? htmlToText(text) : text;
        if(toks(body).length < 40) throw new Error("抓到的內容太短，可能被擋了");
        stat.textContent = "完成（" + via + "）";
        run(url.replace(/^https?:\/\//, "").slice(0, 60), body);
      }
    }catch(e){
      stat.textContent = "失敗：" + e.message;
      list.innerHTML = `<p class="muted" style="margin-top:10px;font-size:13px">
        ${proxy ? "代理也抓不到。有些網站會擋掉代理，這時候用左邊「貼上全文」最快。"
                : "直接抓取被擋了（file:// 或 CORS）。可以勾上代理再試，或用左邊「貼上全文」。"}</p>`;
    }
  };

  if(cached) paintFeed();
};

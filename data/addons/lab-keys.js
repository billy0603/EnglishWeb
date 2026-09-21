/* ══════════════════════════════════════════════════════════
   附加模組 v20：單字卡的鍵盤操作

   單字卡原本只有兩個鍵：← → 換卡、空白鍵翻面。其餘三件事 —— 發音、
   隨機跳一個字、標記熟記 —— 非得把手移到滑鼠上按一下不可。背單字是
   「一張接一張」的節奏，手離開鍵盤一次就斷一次，所以這裡把卡片上每
   一顆鈕都補上一個鍵：

       ← →     上一個 / 下一個        （原本就有）
       空白鍵   翻面                   （原本就有）
       S       唸這個字                按住 Shift 放慢
       E       唸例句                  按住 Shift 放慢
       R       隨機
       K       標記熟記 / 取消熟記
       ?       收起或展開畫面上那行提示

   ── 鍵盤與滑鼠是同一條路 ────────────────────────────────
   每一個鍵按下去做的事，就是去按畫面上那顆鈕（btn.click()），不是另外
   寫一份邏輯。這樣「熟記 +2 XP」「開著只看未熟記時整頁重畫」「發音鍵
   要攔住冒泡免得把卡片翻面」這些既有行為不必重寫一遍，也就沒有兩邊
   走針的機會 —— 鍵盤壞掉的唯一可能是那顆鈕本來就壞了。
   反過來也成立：鈕上用 ::after 標著對應的鍵，看得到才用得到。
   ::after 是 CSS 畫的，setCard() 改 textContent（標記熟記 ⇄ 取消熟記）
   不會把它洗掉，所以不必每次換卡都補一次。

   ── 順手修掉一個舊毛病 ──────────────────────────────────
   全域的鍵盤處理原本沒有看焦點在哪裡。在單字頁的搜尋框裡打一個空白，
   卡片會翻面，而且空白被 preventDefault 吃掉，根本打不出來；按 ← →
   是換卡而不是移動游標；在別頁的輸入框打 a–d、1–4 也會被當成作答和
   選遊戲。補上字母鍵之後這個毛病只會更明顯，所以這裡在捕獲階段先攔
   一手：焦點落在可以打字的地方時，把這些鍵擋在全域處理之前。

   擋的是傳遞（stopPropagation），不是預設行為 —— 字照樣打得出來。
   Enter 不擋，因為好幾個輸入框自己接 Enter 送出。選人畫面（v18）蓋著
   的時候同樣全擋：那時候畫面上根本不是單字卡，不該有鍵在動它。
   ══════════════════════════════════════════════════════════ */

/* 焦點在這些地方時，全域快捷鍵一律讓路 */
function kbdTyping(el){
  if(!el || !el.tagName) return false;
  if(el.isContentEditable) return true;
  return /^(input|textarea|select)$/i.test(el.tagName);
}

/* 全域處理會吃掉的鍵：字母、數字、← →、空白。Enter / Esc / Tab 不在裡面 */
const KBDSTEAL = /^([a-zA-Z0-9?]|ArrowLeft|ArrowRight| )$/;

/* 單字卡在不在畫面上（多頁版換頁之後就不在了） */
const kbdOn = () => !!(document.getElementById("flip") && document.getElementById("nextW"));

/* 去按畫面上那顆鈕。按不到就當沒這個鍵。 */
function kbdHit(id){
  const b = document.getElementById(id);
  if(!b || b.disabled) return false;
  b.click();
  return true;
}

/* 發音：按的是 speakBtns() 畫出來的鈕，一組兩顆（正常速度、慢速） */
function kbdSay(where, slow){
  const face = document.getElementById(where === "ex" ? "faceBack" : "faceFront");
  const btns = face ? face.querySelectorAll("[data-say]") : [];
  if(!btns.length){
    toast(!TTS.ok ? "這個瀏覽器沒有語音功能"
                  : where === "ex" ? "這個字沒有例句可以唸" : "這張卡沒有可以唸的字");
    return;
  }
  (slow ? (btns[1] || btns[0]) : btns[0]).click();
}

/* ── 畫面上的提示 ───────────────────────────────────────── */
const KBDHINT = [
  ["← →", "換卡"], ["space", "翻面"], ["S", "發音"],
  ["E", "唸例句"], ["R", "隨機"], ["K", "標記熟記"],
];
function kbdHintHTML(){
  if(!S.kbdHint) return `<kbd>?</kbd> 鍵盤操作`;
  return "鍵盤也行："
    + KBDHINT.map(([k, t]) => `<kbd>${k}</kbd>${t}`).join(" · ")
    + ` · 按住 <kbd>Shift</kbd> 放慢發音 · <kbd>?</kbd> 收起`;
}
/* 這一行自己也是二選一：按 ? 收得起來，用點的也收得起來 */
function kbdToggleHint(){
  S.kbdHint = S.kbdHint ? 0 : 1; save();
  const p = document.getElementById("kbdhint");
  if(p){
    p.innerHTML = kbdHintHTML();
    p.setAttribute("aria-expanded", String(!!S.kbdHint));
  }
}

function kbdDeck(){
  if(!kbdOn() || document.getElementById("kbdhint")) return;
  /* 鈕上標鍵：只標沒寫在標籤裡的。上一個 / 下一個的標籤本來就有 ← → */
  [["randW", "R"], ["knowW", "K"]].forEach(([id, key]) => {
    const b = document.getElementById(id);
    if(!b) return;
    b.classList.add("haskey");
    b.dataset.key = key;
  });
  const row = document.getElementById("nextW").closest(".between");
  if(!row) return;
  const p = document.createElement("p");
  p.id = "kbdhint";
  p.className = "kbdhint";
  p.setAttribute("role", "button");
  p.setAttribute("tabindex", "0");
  p.setAttribute("aria-expanded", String(!!S.kbdHint));
  p.innerHTML = kbdHintHTML();
  p.onclick = kbdToggleHint;
  p.onkeydown = e => { if(e.key === "Enter" || e.key === " "){ e.preventDefault(); kbdToggleHint(); } };
  row.after(p);
}

const _vocab20 = VIEWS.vocab;
VIEWS.vocab = () => { _vocab20(); kbdDeck(); };

/* ── 鍵盤 ───────────────────────────────────────────────
   捕獲階段：要排在基底那個 document 的 keydown 之前，才擋得住它。 */
document.addEventListener("keydown", e => {
  if(e.metaKey || e.ctrlKey || e.altKey) return;

  /* 在輸入框裡打字、或選人畫面蓋著的時候，全域快捷鍵一律讓路 */
  if(kbdTyping(e.target) || document.getElementById("ulock")){
    if(KBDSTEAL.test(e.key)) e.stopPropagation();
    return;
  }
  if(!kbdOn()) return;

  const take = () => { e.preventDefault(); e.stopPropagation(); };
  if(e.key === "?"){ take(); kbdToggleHint(); return; }

  switch(e.key.length === 1 ? e.key.toUpperCase() : e.key){
    case "S": take(); kbdSay("word", e.shiftKey); return;
    case "E": take(); kbdSay("ex", e.shiftKey); return;
    case "R": take(); kbdHit("randW"); return;
    case "K": take(); kbdHit("knowW"); return;
  }
}, true);

function migrate20(){
  if(S.kbdHint === undefined) S.kbdHint = 1;
  save();
}

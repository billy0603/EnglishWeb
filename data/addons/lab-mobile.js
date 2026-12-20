/* ── v21：手機與平板版面 ─────────────────────────────────
   只在 ≤ 760px 顯示（顯示與否全由 lab-mobile.css 決定，這裡只負責建元素與接線）：
     .mbar   上方品牌列，連續天數／XP 從側邊欄的 #railStreak、#railXp 鏡射過來
     .mtabs  下方五格分頁列：四個常用頁＋「全部」
     .mscrim 抽屜打開時的遮罩
   側邊欄 .rail 本身就是抽屜，所以使用者、配色、完整導覽都不必重做一份。
   分頁列的按鈕一律轉去按 #nav 裡同一個 data-view 的鈕 ——
   單檔版是原地換 view，多頁版是換頁，兩邊的路由都不用知道這裡的存在。
   ──────────────────────────────────────────────────────── */
const MTABS = [
  ["home",  "總覽", '<path d="M3 10.5 12 4l9 6.5V20a1 1 0 0 1-1 1h-5v-6H10v6H4a1 1 0 0 1-1-1z"/>'],
  ["vocab", "單字", '<rect x="3" y="6" width="14" height="13" rx="2"/><path d="M7 3h11a2 2 0 0 1 2 2v11M7 11h6M7 15h4"/>'],
  ["games", "練習", '<path d="M7 9v6M4 12h6M15.5 11h.01M18.5 14h.01"/><rect x="2" y="6" width="20" height="12" rx="5"/>'],
  ["review","複習", '<path d="M20.5 12a8.5 8.5 0 1 1-2.5-6"/><path d="M20.5 3.5v4.5H16"/><path d="M12 8v4l3 2"/>'],
];
const MQ_PHONE = window.matchMedia ? matchMedia("(max-width:760px)") : {matches:false, addListener(){}};

function mOpen(){
  document.documentElement.classList.add("mnav-open");
  const m = document.getElementById("mMore");
  if(m) m.setAttribute("aria-expanded", "true");
  /* 只捲抽屜自己，不用 scrollIntoView —— 抽屜還在滑進來的時候它會把整頁往旁邊捲 */
  const rail = document.querySelector(".rail");
  const cur = document.querySelector('#nav button[aria-current="page"]') || document.querySelector("#nav button");
  if(rail && cur){
    rail.scrollTop = Math.max(0, cur.offsetTop - rail.clientHeight / 2);
    setTimeout(() => { try{ cur.focus({preventScroll:true}); }catch(e){} }, 30);
  }
}
function mClose(refocus){
  if(!document.documentElement.classList.contains("mnav-open")) return;
  document.documentElement.classList.remove("mnav-open");
  const m = document.getElementById("mMore");
  if(m){ m.setAttribute("aria-expanded", "false"); if(refocus) m.focus(); }
}

function mSync(){
  const cur = document.querySelector('#nav button[aria-current="page"]');
  const view = cur ? cur.dataset.view : "";
  const inTabs = MTABS.some(t => t[0] === view);
  document.querySelectorAll("#mtabs button").forEach(b => {
    const on = b.dataset.view ? b.dataset.view === view : !inTabs;
    if(on) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
  });
}

function mStats(){
  const pairs = [["railStreak", "mStreak"], ["railXp", "mXp"]];
  for(const [from, to] of pairs){
    const a = document.getElementById(from), b = document.getElementById(to);
    if(a && b) b.textContent = a.textContent;
  }
}

function mobileBoot(){
  const rail = document.querySelector(".rail");
  const nav = document.getElementById("nav");
  if(!rail || !nav || document.getElementById("mtabs")) return;
  rail.id = rail.id || "rail";

  const ico = p => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;

  const bar = document.createElement("header");
  bar.className = "mbar";
  bar.innerHTML = `<b class="mbrand">英文練功房</b>
    <span class="mstat"><span>連續<b id="mStreak">0</b></span><span>XP<b id="mXp">0</b></span></span>`;
  document.body.insertBefore(bar, document.body.firstChild);

  const tabs = document.createElement("nav");
  tabs.id = "mtabs";
  tabs.className = "mtabs";
  tabs.setAttribute("aria-label", "常用頁面");
  tabs.innerHTML = MTABS.map(([v, label, p]) =>
      `<button type="button" data-view="${v}"><span class="tpill">${ico(p)}</span>${label}</button>`).join("")
    + `<button type="button" id="mMore" aria-controls="${rail.id}" aria-expanded="false">`
    + `<span class="tpill">${ico('<rect x="4" y="4" width="6" height="6" rx="1.5"/><rect x="14" y="4" width="6" height="6" rx="1.5"/><rect x="4" y="14" width="6" height="6" rx="1.5"/><rect x="14" y="14" width="6" height="6" rx="1.5"/>')}</span>全部</button>`;
  document.body.appendChild(tabs);

  const scrim = document.createElement("div");
  scrim.className = "mscrim";
  document.body.appendChild(scrim);

  tabs.addEventListener("click", e => {
    const b = e.target.closest("button");
    if(!b) return;
    if(b.id === "mMore"){
      document.documentElement.classList.contains("mnav-open") ? mClose(true) : mOpen();
      return;
    }
    mClose(false);
    const target = nav.querySelector('button[data-view="' + b.dataset.view + '"]');
    if(target) target.click();
  });
  scrim.addEventListener("click", () => mClose(true));
  /* 抽屜裡點了任何換頁的東西（導覽、目前使用者）就收起來；切換配色不收 */
  rail.addEventListener("click", e => {
    if(e.target.closest("button[data-view], #uChip")) mClose(false);
  });
  document.addEventListener("keydown", e => {
    if(e.key === "Escape" && document.documentElement.classList.contains("mnav-open")){
      e.stopPropagation(); mClose(true);
    }
  }, true);
  const onMq = () => { if(!MQ_PHONE.matches) mClose(false); };
  if(MQ_PHONE.addEventListener) MQ_PHONE.addEventListener("change", onMq); else MQ_PHONE.addListener(onMq);

  /* 目前頁與數字都跟著側邊欄走：go() 改 aria-current、paintRail() 改數字，這裡只看不碰 */
  if(window.MutationObserver){
    new MutationObserver(mSync).observe(nav, {subtree:true, attributes:true, attributeFilter:["aria-current"]});
    const foot = rail.querySelector(".railfoot");
    if(foot) new MutationObserver(mStats).observe(foot, {subtree:true, childList:true, characterData:true});
  }
  mSync();
  mStats();
}
mobileBoot();

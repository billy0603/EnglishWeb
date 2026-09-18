/* 用真實 VOCAB 資料跑 addon 的純邏輯，量每一段的時間，找出卡住的地方 */
const fs = require("fs");
const path = require("path");
const ROOT = path.join(__dirname, "..", "..");
const html = fs.readFileSync(path.join(ROOT, "english-lab.html"), "utf8");

function grab(name, endMark){
  const i = html.indexOf("const " + name + " = ");
  const j = html.indexOf(endMark, i);
  // const 在 eval 裡不會外洩，改成掛到 global
  return "global." + html.slice(i + 6, j).replace(/;\s*$/, "") + ";";
}
eval(grab("LEVELS", "const BANDS"));
eval(grab("BANDS", "const VOCAB"));
eval(grab("VOCAB", "const GRAMMAR"));
const LEVELS = global.LEVELS, BANDS = global.BANDS, VOCAB = global.VOCAB;

/* ── 最小 stub ─────────────────────────────────────────── */
global.window = {};
global.document = {addEventListener(){}, getElementById(){return null;}, body:{appendChild(){}}};
global.addEventListener = () => {};
global.innerWidth = 1200; global.innerHeight = 800;
global.DOMParser = function(){ this.parseFromString = () => ({querySelectorAll:()=>[], querySelector:()=>null, body:null}); };
global.location = {protocol:"http:"};
const VIEWS = {};
const GAMES = [];
const READING = JSON.parse(fs.readFileSync(path.join(__dirname, "reading-a2.json"), "utf8"))
  .concat(JSON.parse(fs.readFileSync(path.join(__dirname, "reading-b1.json"), "utf8")))
  .concat(JSON.parse(fs.readFileSync(path.join(__dirname, "reading-b2.json"), "utf8")))
  .concat(JSON.parse(fs.readFileSync(path.join(__dirname, "reading-c1.json"), "utf8")));
let S = {level:"L1", known:{}, srs:{}, wrongs:{}, read:{}, feed:{}, skill:{grammar:{c:0,t:0},vocab:{c:0,t:0}}, xp:0, playedGames:{}, best:{}};
const today = () => new Date().toISOString().slice(0,10);
const save = () => {};
const esc = s => String(s);
const shuffle = a => { const r = a.slice(); for(let i=r.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[r[i],r[j]]=[r[j],r[i]];} return r; };
const pick = (a,n) => shuffle(a).slice(0,n);
const words = () => VOCAB[S.level];
const distinctGloss = (list,n) => { const seen=new Set(), out=[]; for(const w of shuffle(list)){ if(seen.has(w.zh)) continue; seen.add(w.zh); out.push(w); if(out.length===n) break; } return out; };
const speakBtns = () => "";
const toast = () => {};
const accuracy = () => 0;
const header = () => "";
const levelTabs = () => ""; const wireLevels = () => {};
const stopTimer = () => {}; let spellHandler = null;
const main = {innerHTML:"", querySelectorAll:()=>[], querySelector:()=>null};
const finish = () => {};
const addXp = () => {};
const score = () => {};
function playMatch(){} function playQuiz(){} function playBuild(){} function playSpell(){} function playRush(){}
const TTS = {ok:false, say(){}};

/* ── 載入 addon ────────────────────────────────────────── */
let addon = fs.readFileSync(path.join(__dirname, "lab-addons.js"), "utf8");
eval(addon);

/* ── 計時 ──────────────────────────────────────────────── */
const t = (label, fn) => {
  const t0 = Date.now();
  let r;
  try{ r = fn(); }catch(e){ console.log(label.padEnd(22), "THREW", e.message); return; }
  const ms = Date.now() - t0;
  console.log(label.padEnd(22), String(ms).padStart(6) + "ms", "→", Array.isArray(r) ? r.length + " items" : JSON.stringify(r).slice(0,80));
};

migrate();
t("wordIndex", () => wordIndex().size);
t("lemmas x1000", () => { let n=0; for(let i=0;i<1000;i++) n += lemmas("stopped").length; return n; });
t("lookup x1000", () => { let n=0; for(let i=0;i<1000;i++) n += lookup("cooked") ? 1:0; return n; });
["L1","L2","L3"].forEach(l => {
  S.level = l;
  t(l + " exPool", () => exPool());
  t(l + " clozePool", () => clozePool());
  t(l + " dueFirst", () => dueFirst(exPool()));
  t(l + " reviewSet(8)", () => reviewSet(8));
});
S.level = "L1";
t("diffWords", () => diffWords("she often walk to work","She often walks to work.").pct);
t("splitSents", () => splitSents(READING[0].body.join(" ")));
t("articleCloze", () => articleCloze(READING[10], 8));
t("markup(para)", () => markup(READING[10].body[0]).length);
t("analyse(article)", () => { const r = analyse(READING[10].body.join("\n\n")); return {uniq:r.uniq, news:r.news.length}; });
console.log("\n字形還原檢查:");
["stalls","cooked","begins","children","better","running","cities","knives","xyzzy"].forEach(w => {
  const i = lookup(w); console.log("  ", w.padEnd(10), "→", i ? i.w + " / " + i.zh : "—");
});

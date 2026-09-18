const fs = require("fs");
const p = "../english-lab.html";
let html = fs.readFileSync(p, "utf8");

function replaceBetween(startMark, endMark, text, label){
  const a = html.indexOf(startMark), b = html.indexOf(endMark);
  if(a < 0 || b < 0 || b < a) throw new Error("錨點失敗: " + label + " (" + a + "," + b + ")");
  html = html.slice(0, a) + text + html.slice(b);
  console.log("已替換:", label);
}

// 1. TOPICS + VOCAB → 新的分級常數 + 8000 字單字庫
const vocab = fs.readFileSync("vocab-full.js", "utf8").trim();
replaceBetween("const TOPICS = [", "const GRAMMAR = {",
  'const BANDS = {L1:["A1","A2"], L2:["B1","B2"], L3:["C1","C2"]};\n\n' + vocab + "\n\n", "單字庫");

// 2. GRAMMAR + SENTENCES
const grammar = fs.readFileSync("grammar-full.js", "utf8").trim();
replaceBetween("const GRAMMAR = {", "const GAMES = [", grammar + "\n\n", "文法與重組句");

// 3. 單字頁
const view = fs.readFileSync("vocabview2.js", "utf8");
replaceBetween("VIEWS.vocab = () => {", "/* ── 遊戲清單", view, "單字頁");

fs.writeFileSync(p, html);
console.log("檔案大小:", Math.round(html.length / 1024), "KB");

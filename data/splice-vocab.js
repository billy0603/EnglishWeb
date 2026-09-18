/* 把 vocab-full.js 的 BANDS + VOCAB 併回 english-lab.html */
const fs = require("fs");
const p = "../english-lab.html";
let html = fs.readFileSync(p, "utf8");
const nv = fs.readFileSync("vocab-full.js", "utf8").trim();
const a = html.indexOf("const BANDS = {");
const b = html.indexOf("const GRAMMAR = {");
if(a < 0 || b < 0 || b < a){ console.error("找不到錨點", a, b); process.exit(1); }
html = html.slice(0, a) + nv + "\n\n" + html.slice(b);
fs.writeFileSync(p, html);
console.log("已更新網頁，大小:", Math.round(html.length/1024), "KB");
try{
  new Function(html.match(/<script>([\s\S]*)<\/script>/)[1]);
  console.log("JS 語法通過");
}catch(e){ console.error("語法錯誤:", e.message); process.exit(1); }

/* 把 Wiktionary 的主題分類抓下來快取。只抓一次，之後都讀快取。 */
import fs from "fs";
import path from "path";
const HERE = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
const UA = "english-lab/1.0 (personal offline vocabulary trainer)";
const API = "https://en.wiktionary.org/w/api.php";
const CACHE = path.join(HERE, "wiktionary-cats.json");

const CATS = process.argv.slice(2);
let store = {};
try { store = JSON.parse(fs.readFileSync(CACHE, "utf8")); } catch(e) {}

for(const cat of CATS){
  if(store[cat]){ console.log(cat, "（快取）", store[cat].length); continue; }
  const out = [];
  let cont = "", ok = true;
  for(let page = 0; page < 14; page++){
    const url = API + "?action=query&format=json&formatversion=2&origin=*&list=categorymembers"
      + "&cmtitle=" + encodeURIComponent("Category:" + cat)
      + "&cmlimit=500&cmnamespace=0" + (cont ? "&cmcontinue=" + encodeURIComponent(cont) : "");
    let r = null;
    for(let t = 0; t < 6; t++){
      r = await fetch(url, {headers:{"Api-User-Agent":UA}});
      if(r.ok) break;
      if(r.status !== 429){ ok = false; break; }
      await new Promise(x => setTimeout(x, 3000 * (t + 1)));
    }
    if(!r || !r.ok){ ok = false; break; }
    const j = await r.json();
    ((j.query && j.query.categorymembers) || []).forEach(x => out.push(x.title));
    cont = (j.continue && j.continue.cmcontinue) || "";
    if(!cont) break;
    await new Promise(x => setTimeout(x, 1400));
  }
  if(ok){ store[cat] = out; fs.writeFileSync(CACHE, JSON.stringify(store), "utf8"); }
  console.log(cat, ok ? out.length : "失敗");
  await new Promise(x => setTimeout(x, 1600));
}
console.log("快取共", Object.keys(store).length, "個分類");

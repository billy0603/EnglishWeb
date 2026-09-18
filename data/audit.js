const fs = require("fs");
const V = new Function(fs.readFileSync("vocab-full.js","utf8") + "; return VOCAB;")();
const all = Object.values(V).flat();

function loadDict(file){
  const m = new Map();
  for(const line of fs.readFileSync(file, "utf8").split("\n")){
    if(!line || line[0] === "#") continue;
    const parts = line.split("\t");
    if(parts[0] && parts[1]) m.set(parts[0], parts[1].trim().split(" ")[0]);
  }
  return m;
}
const stP = loadDict("STPhrases.txt"), stC = loadDict("STCharacters.txt");
const twP = loadDict("TWPhrases.txt"), twV = loadDict("TWVariants.txt");
function lm(t, ph, ch){
  let o = "", i = 0;
  while(i < t.length){
    let hit = null;
    for(let n = Math.min(8, t.length - i); n >= 2; n--){
      const seg = t.substr(i, n);
      if(ph.has(seg)){ hit = [seg, ph.get(seg)]; break; }
    }
    if(hit){ o += hit[1]; i += hit[0].length; continue; }
    const c = t[i];
    o += (ch && ch.has(c)) ? ch.get(c) : c;
    i++;
  }
  return o;
}
const s2twp = x => {
  let t = lm(x, stP, stC);
  t = lm(t, twP, null);
  return t.split("").map(c => twV.get(c) || c).join("");
};

// 已轉完 = s2twp 的不動點（再轉一次不會變）
const residue = all.filter(e => s2twp(e.zh) !== e.zh);
console.log("釋義未轉完（非不動點）:", residue.length);
residue.slice(0, 10).forEach(e => console.log("   ", e.w, "→", e.zh, "  應為", s2twp(e.zh)));

console.log();
console.log("空釋義:", all.filter(e => !e.zh.trim()).length);
console.log("釋義夾雜英文:", all.filter(e => /[a-zA-Z]{4,}/.test(e.zh)).length);
console.log("釋義含省略號:", all.filter(e => /\.\.\.|…/.test(e.zh)).length);
console.log("釋義最長:", Math.max(...all.map(e => e.zh.length)), "字");
console.log("無音標:", all.filter(e => !e.ipa).length, "/", all.length);
console.log("音標格式異常:", all.filter(e => e.ipa && !/^\/.+\/$/.test(e.ipa)).length);
console.log("拼字遊戲可用（純字母）:", all.filter(e => /^[a-z]+$/.test(e.w)).length);

let dupGroups = 0, dupWorst = [];
for(const lid of Object.keys(V)){
  const m = {};
  V[lid].forEach(e => (m[e.zh] = (m[e.zh] || 0) + 1));
  Object.entries(m).filter(([, v]) => v > 1).forEach(([k, v]) => { dupGroups++; dupWorst.push(lid + " " + k + " ×" + v); });
}
console.log("同級釋義撞號:", dupGroups, "組（配對遊戲需去重）");
dupWorst.slice(0, 5).forEach(d => console.log("   ", d));

const show = (label, list) => {
  console.log("\n--- " + label + " ---");
  list.forEach(e => console.log("   " + e.w.padEnd(16) + e.c + " " + (e.pos || "").padEnd(6) +
    (e.ipa || "").padEnd(19) + e.zh + (e.en ? "   例:" + e.en : "")));
};
const rnd = (l, n) => V[l].filter(e => !e.k).sort(() => Math.random() - .5).slice(0, n);
show("L1 隨機", rnd("L1", 12));
show("L2 隨機", rnd("L2", 12));
show("L3 隨機", rnd("L3", 12));

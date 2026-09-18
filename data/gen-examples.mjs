/* 用 Claude 為缺例句的單字產生英文例句與繁體中文翻譯。
 *
 * 需要憑證（三者其一）：
 *   把金鑰貼進 data/.anthropic-key（一行，不要提交到版本庫）← 不必打在指令列上
 *   export ANTHROPIC_API_KEY=...
 *   ant auth login          憑證存在 ~/.config/anthropic/，SDK 會自動讀取
 *
 * 安裝：  npm install @anthropic-ai/sdk
 *
 * 用法：
 *   node gen-examples.mjs --estimate            只估算費用，不呼叫 API
 *   node gen-examples.mjs --test 20             同步跑 20 個字，檢查品質
 *   node gen-examples.mjs --submit              用 Batch API 送出全部（省一半費用）
 *   node gen-examples.mjs --collect <batch_id>  取回結果，寫入 examples.jsonl
 *   node gen-examples.mjs --merge               把 examples.jsonl 併回 vocab-full.js
 *
 * 選項：
 *   --model <id>    預設 claude-opus-5
 *   --limit <n>     只處理前 n 個字（依詞頻排序，常用的優先）
 *   --per <n>       每個請求包幾個字，預設 25
 *   --words <file>  只處理檔案裡列出的字（一行一個）
 *
 * 產出 examples.jsonl 為逐行 JSON，可重複執行：已存在的字會自動跳過。
 */
import fs from "fs";

/* 動態載入 SDK：--estimate 與 --merge 不需要它，尚未 npm install 也能先看費用 */
let Anthropic = null;
async function loadSdk(){
  if(Anthropic) return Anthropic;
  try{
    Anthropic = (await import("@anthropic-ai/sdk")).default;
  }catch(e){
    console.error("找不到 @anthropic-ai/sdk，請先執行：npm install @anthropic-ai/sdk");
    process.exit(1);
  }
  return Anthropic;
}

const argv = process.argv.slice(2);
const flag = n => argv.includes(n);
const val = (n, d) => { const i = argv.indexOf(n); return i >= 0 && argv[i+1] ? argv[i+1] : d; };

const MODEL = val("--model", "claude-opus-5");
const PER   = parseInt(val("--per", "25"), 10);
const LIMIT = parseInt(val("--limit", "0"), 10);
const WORDS = val("--words", "");
const OUT   = "examples.jsonl";

/* ── 讀出還缺例句的字 ───────────────────────────────────── */
const VOCAB = new Function(fs.readFileSync("vocab-full.js", "utf8") + "; return VOCAB;")();
const done = new Set();
if(fs.existsSync(OUT)){
  for(const line of fs.readFileSync(OUT, "utf8").split("\n")){
    if(!line.trim()) continue;
    try{ done.add(JSON.parse(line).w); }catch(e){}
  }
}
let todo = [];
for(const lid of Object.keys(VOCAB))
  VOCAB[lid].forEach(e => { if(!e.en && !done.has(e.w)) todo.push({...e, lid}); });
// 常用字優先：有詞頻的排前面
/* --words 指定要處理哪些字（一行一個）。
   依詞頻取前 N 名和「練習範圍裡缺例句的字」不是同一批（差約 4%），
   要精準補某一批字就用這個。 */
if(WORDS){
  const want = new Set(fs.readFileSync(WORDS, "utf8").split(/\s+/).filter(Boolean));
  todo = todo.filter(e => want.has(e.w));
  console.log("--words", WORDS, "指定", want.size, "字，其中還缺例句的:", todo.length);
}
todo.sort((a,b) => (a.f || 999999) - (b.f || 999999));
if(LIMIT > 0) todo = todo.slice(0, LIMIT);

console.log("缺例句:", todo.length, "字（已完成", done.size + "）");
if(!todo.length){ console.log("沒有待處理的字。"); process.exit(0); }

/* ── 提示詞 ─────────────────────────────────────────────── */
const SYSTEM = `你為華語學習者的英文單字卡撰寫例句。

每個單字給你：英文單字、詞性、中文釋義、程度標記、英文定義（可能沒有）。
請依照中文釋義所指的那個語意造句 —— 一字多義時這點最重要。

每個單字輸出一行，用 TAB 分隔三欄：
單字<TAB>英文例句<TAB>繁體中文翻譯

規則：
- 例句 6 到 14 個英文單字，自然、日常，能讓人從上下文推出字義。
- 該單字必須真的出現在例句裡（可以是變化形，如過去式、複數）。
- 不要用人名、地名、品牌；主詞用 I / she / he / we / they / the + 普通名詞。
- 中文翻譯用台灣的繁體中文與用詞（軟體、網路、資訊、影片），不要簡體字。
- 中文翻譯要對應整句，不是只翻那個單字。句末加句號、問號或驚嘆號。
- 不要輸出編號、引號、解釋、空行，也不要重複輸入內容。每行就是三欄。`;

const lineFor = e => [e.w, e.pos || "?", e.zh, e.c, (e.d || "").slice(0, 90)].join(" | ");
function userMsg(batch){
  return "為以下 " + batch.length + " 個單字各造一句：\n\n"
    + batch.map(lineFor).join("\n");
}
const chunks = [];
for(let i = 0; i < todo.length; i += PER) chunks.push(todo.slice(i, i + PER));

/* ── 驗證 ───────────────────────────────────────────────── */
const SIMP = /[软网络信息这么后来时会说过还没对开关别间应给点儿实现电话题问语讲验证练习习题练]/;
function validate(word, en, zh){
  if(!en || !zh) return "缺欄位";
  const n = en.trim().split(/\s+/).length;
  if(n < 5 || n > 18) return "句長 " + n;
  // 該字或其前綴要出現在句中（容許變化形）
  const stem = word.length > 4 ? word.slice(0, word.length - 2) : word;
  if(!new RegExp(stem.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i").test(en)) return "例句未含該字";
  if(!/[一-鿿]/.test(zh)) return "中文翻譯沒有中文";
  if(zh.length < 3 || zh.length > 60) return "中文長度 " + zh.length;
  if(SIMP.test(zh)) return "含簡體字";
  if(/[一-鿿]/.test(en)) return "英文例句混入中文";
  return null;
}
function parseReply(text, batch){
  const want = new Map(batch.map(e => [e.w, e]));
  const rows = [], bad = [];
  for(const raw of String(text).split("\n")){
    const line = raw.trim();
    if(!line) continue;
    const parts = line.split("\t").map(s => s.trim());
    if(parts.length < 3) continue;
    const [w, en, zh] = parts;
    if(!want.has(w)){ bad.push(w + ": 不在本批"); continue; }
    const err = validate(w, en, zh);
    if(err){ bad.push(w + ": " + err); continue; }
    rows.push({w, en, ez:zh});
  }
  return {rows, bad};
}

/* ── 費用估算 ───────────────────────────────────────────── */
async function estimate(client){
  const sample = chunks[0];
  let inTok = 0;
  if(client){
    const r = await client.messages.countTokens({
      model: MODEL, system: SYSTEM,
      messages: [{role:"user", content: userMsg(sample)}]
    });
    inTok = r.input_tokens;
  } else {
    inTok = 400 + sample.length * 45;    // 沒憑證時的粗估
  }
  const outTok = sample.length * 55;
  const PRICE = {
    "claude-opus-5":   [5, 25], "claude-opus-4-8": [5, 25],
    "claude-sonnet-5": [3, 15], "claude-haiku-4-5": [1, 5]
  }[MODEL] || [5, 25];
  const totalIn = inTok * chunks.length, totalOut = outTok * chunks.length;
  const usd = totalIn / 1e6 * PRICE[0] + totalOut / 1e6 * PRICE[1];
  console.log("\n模型:", MODEL, "| 每請求", PER, "字 |", chunks.length, "個請求");
  console.log("估計 input:", Math.round(totalIn/1000) + "K tokens, output:", Math.round(totalOut/1000) + "K tokens");
  console.log("同步呼叫費用約: US$" + usd.toFixed(2));
  console.log("Batch API 費用約: US$" + (usd/2).toFixed(2), "（五折，多數 1 小時內完成）");
  return usd;
}

/* ── 主流程 ─────────────────────────────────────────────── */
function append(rows){
  if(!rows.length) return;
  fs.appendFileSync(OUT, rows.map(r => JSON.stringify(r)).join("\n") + "\n");
}

async function main(){
  if(flag("--estimate")){ await estimate(null); return; }

  if(flag("--merge")){
    const map = new Map();
    for(const line of fs.readFileSync(OUT, "utf8").split("\n")){
      if(!line.trim()) continue;
      const o = JSON.parse(line);
      map.set(o.w, o);
    }
    let n = 0;
    for(const lid of Object.keys(VOCAB))
      VOCAB[lid].forEach(e => {
        const o = map.get(e.w);
        if(o && !e.en){ e.en = o.en; e.ez = o.ez; e.es = "a"; n++; }   // es="a" 標記 AI 產生
      });
    const bands = new Function(fs.readFileSync("vocab-full.js","utf8") + "; return BANDS;")();
    fs.writeFileSync("vocab-full.js",
      "const BANDS = " + JSON.stringify(bands) + ";\n\n"
      + "const VOCAB = " + JSON.stringify(VOCAB).replace(/\},\{/g, "},\n{")
          .replace(/"(L[123])":\[/g, '\n"$1":[\n') + ";\n");
    console.log("已併入", n, "筆例句。接著執行 node addons/vocab-into-base.js 寫回基底檔，"
                + "再跑 splice.py 與 build-site.py。");
    return;
  }

  const SDK = await loadSdk();
  /* 金鑰來源，依序：環境變數 → data/.anthropic-key → SDK 自己的設定檔。
     用檔案是為了不必把金鑰打在指令列上（指令列會留在終端機紀錄裡）。
     這個檔不要提交到版本庫。 */
  if(!process.env.ANTHROPIC_API_KEY && fs.existsSync(".anthropic-key")){
    const k = fs.readFileSync(".anthropic-key", "utf8").trim();
    if(k) process.env.ANTHROPIC_API_KEY = k;
  }
  const client = new SDK();   // 自動讀取 ANTHROPIC_API_KEY 或 ant auth 設定檔

  if(flag("--collect")){
    const id = val("--collect", "");
    if(!id){ console.log("請提供 batch id"); return; }
    const batch = await client.messages.batches.retrieve(id);
    console.log("狀態:", batch.processing_status, JSON.stringify(batch.request_counts));
    if(batch.processing_status !== "ended"){ console.log("尚未完成，稍後再取。"); return; }
    let okCount = 0, badAll = [];
    for await (const res of await client.messages.batches.results(id)){
      if(res.result.type !== "succeeded"){ badAll.push(res.custom_id + ": " + res.result.type); continue; }
      const idx = parseInt(res.custom_id.replace("chunk-", ""), 10);
      const text = res.result.message.content.filter(b => b.type === "text").map(b => b.text).join("");
      const {rows, bad} = parseReply(text, chunks[idx] || []);
      append(rows); okCount += rows.length; badAll = badAll.concat(bad);
    }
    console.log("寫入", okCount, "筆；未通過驗證", badAll.length, "筆");
    if(badAll.length) console.log("  前 10 筆:", badAll.slice(0, 10).join(" / "));
    return;
  }

  if(flag("--submit")){
    await estimate(client);
    console.log("\n送出 Batch API…");
    const batch = await client.messages.batches.create({
      requests: chunks.map((c, i) => ({
        custom_id: "chunk-" + i,
        params: {
          model: MODEL, max_tokens: 8000,
          system: [{type:"text", text:SYSTEM, cache_control:{type:"ephemeral"}}],
          messages: [{role:"user", content: userMsg(c)}]
        }
      }))
    });
    console.log("Batch ID:", batch.id);
    console.log("完成後執行: node gen-examples.mjs --collect " + batch.id);
    return;
  }

  // 預設：同步小量測試
  const n = parseInt(val("--test", "20"), 10);
  const testChunks = chunks.slice(0, Math.max(1, Math.ceil(n / PER)));
  console.log("\n同步測試", testChunks.reduce((s,c) => s + c.length, 0), "個字…\n");
  for(const c of testChunks){
    let msg;
    try{
      msg = await client.messages.create({
        model: MODEL, max_tokens: 8000,
        system: [{type:"text", text:SYSTEM, cache_control:{type:"ephemeral"}}],
        messages: [{role:"user", content: userMsg(c)}]
      });
    }catch(err){
      if(err instanceof SDK.AuthenticationError) console.error("憑證無效：請執行 ant auth login，或設定 ANTHROPIC_API_KEY");
      else if(err instanceof SDK.RateLimitError)  console.error("觸發速率限制，稍後重試");
      else if(err instanceof SDK.APIError)        console.error("API 錯誤", err.status, err.message);
      else throw err;
      return;
    }
    if(msg.stop_reason === "refusal"){ console.error("模型拒絕回應，跳過此批"); continue; }
    const text = msg.content.filter(b => b.type === "text").map(b => b.text).join("");
    const {rows, bad} = parseReply(text, c);
    rows.forEach(r => console.log("  " + r.w.padEnd(16) + r.en + "\n" + " ".repeat(18) + r.ez));
    if(bad.length) console.log("  未通過:", bad.join(" / "));
    append(rows);
    console.log("  → 通過", rows.length, "/", c.length,
      "| tokens in", msg.usage.input_tokens, "out", msg.usage.output_tokens);
  }
  console.log("\n結果已寫入", OUT, "。滿意的話用 --submit 跑全部。");
}

main().catch(e => { console.error(e); process.exit(1); });

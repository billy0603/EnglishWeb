/* v18 自我檢查：本機多使用者

   這一版動到的是「進度存在哪裡」，一旦錯掉就是別人的紀錄被蓋掉，
   所以測的重點是三件事：
     1. 每個人的鍵真的分開，而且舊的單人進度是「複製」不是「搬走」
     2. 什麼時候要先問人（PIN／每次先問／同一個分頁不要重複問）
     3. 匯入不會把別人的紀錄弄不見（同名合併、沒見過的新增、超過上限略過）

   整支 lab-users.js 在假的 localStorage 上跑，不碰 DOM。 */
const fs = require("fs");
const path = require("path");
const HERE = __dirname;
const ROOT = path.join(HERE, "..", "..");

let pass = 0, bad = 0;
function ok(cond, name){
  if(cond){ pass++; console.log("  ok   " + name); }
  else { bad++; console.log("  FAIL " + name); }
}
function eq(got, want, name){
  ok(JSON.stringify(got) === JSON.stringify(want),
     name + (JSON.stringify(got) === JSON.stringify(want) ? "" :
             "\n       got  " + JSON.stringify(got) + "\n       want " + JSON.stringify(want)));
}

/* ── 假的瀏覽器 ─────────────────────────────────────────── */
function store(){
  const m = new Map();
  return {
    getItem: k => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: k => m.delete(k),
    keys: () => Array.from(m.keys()),
    _m: m
  };
}
const noop = () => {};
const nodeStub = () => ({
  style:{setProperty:noop}, classList:{toggle:noop, add:noop, remove:noop},
  querySelector:() => nodeStub(), querySelectorAll:() => [],
  appendChild:noop, remove:noop, insertBefore:noop, focus:noop,
  set innerHTML(v){}, get innerHTML(){ return ""; }, dataset:{}
});

/* ── 把 lab-backup.js 的純邏輯拿進來（bkStat / bkMerge / bkParse）── */
const bsrc = fs.readFileSync(path.join(HERE, "lab-backup.js"), "utf8");
const bcut = bsrc.indexOf("/* ── 套用");
if(bcut < 0) throw new Error("lab-backup.js 找不到切點");
const SKILLKEYS = ["grammar", "vocab", "listening", "reading"];
const BK = new Function("SKILLKEYS", "Blob", "URL", "document", "uCurName",
  bsrc.slice(0, bcut) + "\nreturn {bkStat, bkParse, bkMerge, bkStamp, BK_APP, BK_FMT};")(
  SKILLKEYS, null, null, null, () => "");

/* ── 載入 lab-users.js ──────────────────────────────────── */
const usrc = fs.readFileSync(path.join(HERE, "lab-users.js"), "utf8");
function boot(opts){
  opts = opts || {};
  const LS = opts.ls || store();
  const SS = opts.ss || store();
  const blank = () => ({level:"L1", view:"home", xp:0, known:{}, skill:{},
                        streakDays:0, lastDay:"", seenWords:{}, best:{},
                        playedGames:{}, cardIndex:{L1:0,L2:0,L3:0}});
  let SV = blank();
  const calls = {load:0, save:0};
  const api = new Function(
    "localStorage", "sessionStorage", "sessionStorageX", "document", "window",
    "today", "blank", "S", "KEY", "load", "save", "esc", "header", "main", "go",
    "paintRail", "toast", "VIEWS", "SKILLKEYS", "bkStat", "bkMerge", "bkParse",
    "bkApply", "bkStamp", "BKROW", "BK_APP", "BK_FMT", "Blob", "URL", "FileReader",
    usrc + "\nreturn {UKEY, ULEG, UMAX, uStateKey, uRead, uWrite, uBoot, uAdopt, uHash," +
           " uPinOk, uPinValid, uNameError, uCreate, uRename, uSetPin, uDelete, uStat," +
           " uPlanAll, uRunAll, uParseAll, uPutRaw, uRaw, uMigrateAll, uSessionUser," +
           " load, save," +
           " _key:() => KEY, _U:() => U, _locked:() => ULOCKED, _S:() => S," +
           " _setS:v => { S = v; }, _setLocked:v => { ULOCKED = v; }};"
  )(
    LS, SS, SS, {querySelector:() => null, getElementById:() => null,
                 createElement:() => nodeStub(), body:{appendChild:noop},
                 documentElement:{setAttribute:noop, removeAttribute:noop}},
    {PAGEVIEW:""},
    () => opts.today || "2026-09-18", blank, SV, "eng-lab-v1",
    /* 基底的 load()：讀得到才蓋上去，讀不到就不動 S —— 這正是要防的那件事 */
    function(){ calls.load++; },
    function(){ calls.save++; },
    s => String(s), () => "", null, noop, noop, noop, {},
    SKILLKEYS, BK.bkStat, BK.bkMerge, BK.bkParse, noop, BK.bkStamp, [],
    BK.BK_APP, BK.BK_FMT, null, null, null
  );
  api.LS = LS; api.SS = SS; api.calls = calls;
  return api;
}

/* ══ 1. 第一次開啟：舊的單人進度收成第一個使用者 ══════════ */
console.log("\n[1] 第一次開啟");
{
  const LS = store();
  LS.setItem("eng-lab-v1", JSON.stringify({xp:777, known:{"L1:cat":1}}));
  const a = boot({ls:LS});
  a.uBoot();
  const U = a._U();
  eq(U.users.length, 1, "生出一個使用者");
  eq(U.users[0].name, "我", "叫做「我」");
  ok(a._key() === "eng-lab-v1:" + U.cur, "KEY 指到這個人的鍵（" + a._key() + "）");
  eq(JSON.parse(LS.getItem("eng-lab-v1:" + U.cur)).xp, 777, "舊進度複製過去了");
  ok(LS.getItem("eng-lab-v1") !== null, "舊鍵留著不刪（等於一份不會被寫到的備份）");
  ok(!a._locked(), "只有一個人又沒 PIN，不必先問");

  /* 再開一次不能又生一個 */
  const b = boot({ls:LS});
  b.uBoot();
  eq(b._U().users.length, 1, "第二次開啟不會再生一個");
  eq(b._U().cur, U.cur, "還是同一個人");
}
{
  const a = boot({});
  a.uBoot();
  eq(a._U().users.length, 1, "全新的瀏覽器也生得出第一個使用者");
  ok(a.LS.getItem("eng-lab-v1:" + a._U().cur) === null, "沒有舊進度就不寫空的進度鍵");
}

/* ══ 2. 每個人的鍵真的分開 ═══════════════════════════════ */
console.log("\n[2] 鍵分開");
{
  const a = boot({});
  a.uBoot();
  const me = a._U().cur;
  const kid = a.uCreate("小明");
  a.uPutRaw(me,      {xp:100, known:{"L1:cat":1}, skill:{}});
  a.uPutRaw(kid.id,  {xp:5,   known:{},           skill:{}});
  eq(a.uRaw(me).xp, 100, "我的進度沒被動到");
  eq(a.uRaw(kid.id).xp, 5, "小明的是另一份");
  ok(a.uStateKey(me) !== a.uStateKey(kid.id), "兩個人的鍵不一樣");
  eq(a.LS.keys().filter(k => k.indexOf("eng-lab-v1:") === 0).length, 2, "localStorage 裡兩個鍵");
}

/* ══ 3. 什麼時候要先問人 ═════════════════════════════════ */
console.log("\n[3] 要不要先問");
{
  /* 有 PIN */
  const LS = store(), SS = store();
  let a = boot({ls:LS, ss:SS});
  a.uBoot();
  const me = a._U().cur;
  a.uSetPin(me, "1234");
  a = boot({ls:LS, ss:store()});          /* 換一個新分頁 */
  a.uBoot();
  ok(a._locked(), "設了 PIN 的人，開新分頁要先問");

  a = boot({ls:LS, ss:SS});               /* 同一個分頁（session 還在）*/
  a.uBoot();
  ok(!a._locked(), "同一個分頁不會一直問（多頁版換頁不必每頁輸入）");
}
{
  const LS = store();
  let a = boot({ls:LS});
  a.uBoot();
  a.uCreate("小明");
  const U = a._U(); U.ask = true; a.uWrite();
  a = boot({ls:LS});
  a.uBoot();
  ok(a._locked(), "開了「每次先問」而且不只一個人：要先問");

  const LS2 = store();
  let b = boot({ls:LS2});
  b.uBoot();
  const U2 = b._U(); U2.ask = true; b.uWrite();
  b = boot({ls:LS2});
  b.uBoot();
  ok(!b._locked(), "只有一個使用者時不問（問了也沒得選）");
}
{
  const a = boot({});
  a.uBoot();
  const me = a._U().cur;
  a.uSetPin(me, "4321");
  const u = a._U().users[0];
  ok(u.pin.indexOf("h1:") === 0, "PIN 存的是雜湊不是明碼（" + u.pin + "）");
  ok(u.pin.indexOf("4321") < 0, "雜湊裡看不到那四個數字");
  ok(a.uPinOk(u, "4321"), "對的 PIN 進得去");
  ok(!a.uPinOk(u, "4320"), "錯的 PIN 進不去");
  ok(a.uHash("1234", "A") !== a.uHash("1234", "B"), "不同的人同一組 PIN 雜湊不一樣（有加鹽）");
  ok(a.uHash("1234", "A") === a.uHash("1234", "A"), "同樣的輸入結果一樣");
  ok(a.uPinValid("0000") && !a.uPinValid("12") && !a.uPinValid("abcd"), "PIN 一定是四位數字");
  a.uSetPin(me, "");
  ok(!a._U().users[0].pin, "可以取消 PIN");
}

/* ══ 4. 名稱 ═════════════════════════════════════════════ */
console.log("\n[4] 名稱");
{
  const a = boot({});
  a.uBoot();
  a.uCreate("小明");
  ok(a.uNameError("") , "空名稱擋下");
  ok(a.uNameError("   "), "只有空白也擋下");
  ok(a.uNameError("小明"), "重名擋下");
  ok(a.uNameError("小明 "), "前後空白不算另一個人");
  ok(a.uNameError("abcdefghijklmnop"), "太長擋下");
  ok(!a.uNameError("小華"), "沒撞到的名字可以用");
  ok(!a.uNameError("小明", "小明"), "改名時自己的名字不算重複");
  ok(a.uCreate("小明") === null, "重名不會真的建出第二個");
  eq(a._U().users.length, 2, "還是兩個人");
}
{
  const a = boot({});
  a.uBoot();
  for(let i = 0; i < 30; i++) a.uCreate("n" + i);
  eq(a._U().users.length, a.UMAX, "最多 " + a.UMAX + " 個使用者");
}

/* ══ 5. 刪除 ═════════════════════════════════════════════ */
console.log("\n[5] 刪除");
{
  const a = boot({});
  a.uBoot();
  const me = a._U().cur;
  const kid = a.uCreate("小明");
  a.uPutRaw(kid.id, {xp:9, known:{}, skill:{}});
  ok(a.uDelete(kid.id), "刪得掉不是目前使用中的那個");
  ok(a.LS.getItem(a.uStateKey(kid.id)) === null, "他的進度也一起刪掉（不留孤兒資料）");
  eq(a._U().users.length, 1, "剩一個人");
  ok(!a.uDelete(me), "最後一個人刪不掉");
  ok(!a.uDelete("nobody"), "不存在的 id 不會出事");
}

/* ══ 5b. 換人時 S 一定要先清乾淨 ═════════════════════════ */
/* 基底的 load() 是「讀得到才蓋上去」：對原本的單人版沒問題（開機時 S 本來
   就是空的），但切到一個還沒練過的人會讀不到東西、S 原封不動 —— 那個人
   一進去就看到上一個人的 XP 與熟記，下一次 save() 還會把別人的紀錄寫進
   他的鍵裡。實際踩過這一個，所以測起來。 */
console.log("\n[5b] 換人時 S 先清乾淨");
{
  const a = boot({});
  a.uBoot();
  a._setS({xp:999, known:{"L1:cat":1}, skill:{}});
  a.load();
  eq(a._S().xp, 0, "切到還沒練過的人，XP 是 0 不是上一個人的 999");
  eq(Object.keys(a._S().known).length, 0, "熟記也不會跟著跑過去");
  eq(a.calls.load, 1, "沒鎖住時照樣去讀那個人的存檔");

  a._setLocked(true);
  a._setS({xp:5, known:{}, skill:{}});
  a.load();
  eq(a._S().xp, 0, "鎖住時畫面後面是空的 S");
  eq(a.calls.load, 1, "鎖住時不去讀任何人的存檔");
  a.save();
  eq(a.calls.save, 0, "鎖住時也不寫回去（不會把空的蓋掉誰）");
  a._setLocked(false);
  a.save();
  eq(a.calls.save, 1, "解鎖之後恢復正常存檔");
}

/* ══ 6. 比較表的數字 ═════════════════════════════════════ */
console.log("\n[6] 比較表");
{
  const a = boot({});
  a.uBoot();
  const kid = a.uCreate("小明");
  a.uPutRaw(kid.id, {
    xp:340, known:{"L1:cat":1, "L1:dog":1}, srs:{"L1:cat":{box:3}},
    wrongs:{"L1:dog":{n:2}}, streakDays:4, lastDay:"2026-09-17",
    skill:{grammar:{c:8,t:10}, vocab:{c:2,t:10}, listening:{c:0,t:0}, reading:{c:0,t:0}}
  });
  const s = a.uStat(kid.id);
  eq([s.xp, s.known, s.srs, s.wrongs, s.ans, s.acc, s.streak, s.last],
     [340, 2, 1, 1, 20, 50, 4, "2026-09-17"], "XP／熟記／複習／錯題／作答／正確率／連續／最後練習");
  eq(a.uStat(a._U().cur).xp, 0, "還沒練過的人是 0，不是別人的數字");
}

/* ══ 7. 全部使用者的備份：同名合併、沒見過的新增 ═════════ */
console.log("\n[7] 還原全部使用者");
{
  const a = boot({});
  a.uBoot();
  const me = a._U().cur;
  a.uRename(me, "小明");
  a.uPutRaw(me, {xp:100, known:{"L1:cat":1}, skill:{}, cardIndex:{}});

  const plan = a.uPlanAll([
    {name:"小明", state:{xp:250, known:{"L1:dog":1}, skill:{}}},
    {name:"小華", state:{xp:30,  known:{},           skill:{}}}
  ]);
  eq(plan.map(p => p.act), ["merge", "new"], "同名的合併、沒見過的新增");

  a._U().cur = "";                         /* 讓合併走 localStorage 那條路（不碰 S）*/
  const r = a.uRunAll(plan);
  eq([r.merged, r.added], [1, 1], "一個合併、一個新增");
  const m = a.uRaw(me);
  eq(m.xp, 250, "XP 取大的那個（不是相加）");
  eq(Object.keys(m.known).sort(), ["L1:cat", "L1:dog"], "熟記取聯集");
  const hua = a._U().users.find(u => u.name === "小華");
  ok(hua && a.uRaw(hua.id).xp === 30, "小華被新增進來，帶著自己的進度");
  eq(a._U().users.length, 2, "這台原有但檔案裡沒有的人不會被動到");

  /* 幂等：同一個檔再還原一次，數字不會膨脹 */
  a.uRunAll(a.uPlanAll([{name:"小明", state:{xp:250, known:{"L1:dog":1}, skill:{}}}]));
  eq(a.uRaw(me).xp, 250, "同一個檔還原兩次結果一樣");
}
{
  const a = boot({});
  a.uBoot();
  for(let i = 0; i < a.UMAX - 2; i++) a.uCreate("n" + i);   /* 連開機那一個共 UMAX-1，只剩一個位子 */
  const plan = a.uPlanAll([{name:"x1", state:{xp:1}}, {name:"x2", state:{xp:1}}]);
  eq(plan.map(p => p.act), ["new", "skip"], "超過上限的略過，不會擠掉既有的人");
}

/* ══ 8. 讀檔驗證 ═════════════════════════════════════════ */
console.log("\n[8] 讀檔");
{
  const a = boot({});
  a.uBoot();
  const good = JSON.stringify({app:"english-lab", users:[{name:"小明", state:{xp:1, known:{}}}]});
  eq(a.uParseAll(good).users[0].name, "小明", "正規的全部使用者備份讀得進來");
  ["", "不是 json", "{}", JSON.stringify({app:"other", users:[]}),
   JSON.stringify({app:"english-lab", state:{xp:1, known:{}}}),
   JSON.stringify({app:"english-lab", users:[]})].forEach((s, i) => {
    let threw = null;
    try{ a.uParseAll(s); }catch(e){ threw = e; }
    ok(typeof threw === "string", "壞檔 #" + (i + 1) + " 被擋下（" + threw + "）");
  });
  /* 反過來：單人的匯入不該吃下全部使用者的備份 */
  let threw = null;
  try{ BK.bkParse(good); }catch(e){ threw = e; }
  ok(typeof threw === "string" && threw.indexOf("全部使用者") >= 0,
     "單人的「從檔案還原」會把全部使用者的備份擋下並指路");
}

/* ══ 9. 名冊壞掉也要開得起來 ═════════════════════════════ */
console.log("\n[9] 壞掉的名冊");
["", "{", "[]", "null", '{"users":"nope"}', '{"users":[{"nope":1}]}'].forEach((junk, i) => {
  const LS = store();
  LS.setItem("eng-lab-users-v1", junk);
  const a = boot({ls:LS});
  let err = null;
  try{ a.uBoot(); }catch(e){ err = e; }
  ok(!err && a._U().users.length === 1, "壞名冊 #" + (i + 1) + " 不會開不起來，補一個使用者");
});

/* ══ 10. 接線：splice.py / build-site.py ═════════════════ */
console.log("\n[10] 接線");
{
  const sy = fs.readFileSync(path.join(HERE, "splice.py"), "utf8");
  [["讀 js", "lab-users.js"], ["讀 css", "lab-users.css"],
   ["KEY 改成 let", 'let KEY = "eng-lab-v1";'],
   ["開機先決定是誰", "uBoot();"], ["開機畫側邊欄", "uReady();"],
   ["導覽列", '("users", "使用者"']].forEach(([n, k]) => ok(sy.indexOf(k) >= 0, "splice.py 有「" + n + "」"));
  /* uBoot 一定要在 load() 之前，不然讀到的是上一個人的進度 */
  const boot_ = sy.slice(sy.indexOf("uBoot();"));
  ok(boot_.indexOf("uBoot();") < boot_.indexOf("\\nload();"), "uBoot() 排在 load() 前面");
  ok(sy.indexOf("uReady();") > sy.indexOf("migrate17();"), "uReady() 排在所有 migrate 後面");

  /* 切換使用者時補跑的 migrate 清單，要和開機時跑的那一串一致 —— */
  /* 少一個，別人的舊存檔切過去就會缺欄位。*/
  const bootLine = sy.split("\n").find(l => l.indexOf("uBoot();") >= 0 && l.indexOf("replace") >= 0) || "";
  const inSplice = (bootLine.match(/\\nmigrate\d*\(\);/g) || []).map(s => s.slice(2, -3));
  const inUsers  = (usrc.match(/typeof\s+(migrate\d*)\s*===\s*"function"\)\s*\1\(\);/g) || [])
                     .map(s => s.match(/typeof\s+(migrate\d*)/)[1]);
  eq(inUsers, inSplice, "uMigrateAll 的清單和 splice.py 開機時跑的一致");

  const bs = fs.readFileSync(path.join(HERE, "build-site.py"), "utf8");
  ok(bs.indexOf('("users",    "users"') >= 0, "build-site.py 有使用者頁");
}

/* ══ 11. 產出檔 ══════════════════════════════════════════ */
console.log("\n[11] 產出檔");
{
  const out = path.join(ROOT, "english-lab.html");
  if(fs.existsSync(out)){
    const html = fs.readFileSync(out, "utf8");
    ["function uBoot(", "VIEWS.users =", 'let KEY = "eng-lab-v1"', "uReady();",
     'data-view="users"', ".ulockbox"].forEach(k =>
      ok(html.indexOf(k) >= 0, "english-lab.html 裡有 " + k));
    ok(html.indexOf('const KEY = "eng-lab-v1"') < 0, "舊的 const KEY 已經不在了");
    const site = path.join(ROOT, "site", "users.html");
    ok(fs.existsSync(site), "site/users.html 建出來了");
  }else{
    console.log("  （還沒建置 english-lab.html，跳過）");
  }
}

console.log("\n" + (bad ? "FAILED " + bad + " / " : "全過 ") + (pass + bad) + " 項");
process.exit(bad ? 1 : 0);

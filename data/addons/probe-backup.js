/* 備份還原的自我檢查：只測純邏輯：bkStat / bkParse / bkMerge。切到「套用」前為止，不碰 DOM。 */
const fs = require("fs");
const src = fs.readFileSync(require("path").join(__dirname, "lab-backup.js"), "utf8");
const cut = src.indexOf("/* ── 套用");
if (cut < 0) throw new Error("找不到切點");

const SKILLKEYS = ["grammar", "vocab", "listening", "reading"];
const ctx = {};
const fn = new Function("SKILLKEYS", "Blob", "URL", "document",
  src.slice(0, cut) + "\nreturn {bkStat, bkParse, bkMerge, bkPickMap};");
const { bkStat, bkParse, bkMerge } = fn(SKILLKEYS, null, null, null);

let pass = 0, fail = 0;
function eq(got, want, name) {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  if (g === w) { pass++; console.log("  ok   " + name); }
  else { fail++; console.log("  FAIL " + name + "\n       got  " + g + "\n       want " + w); }
}

/* ── 兩台假存檔 ─────────────────────────────────────────── */
const A = {                                   // 這台（本機），比較舊
  level: "L2", theme: "dark", rate: 1.2, voice: "Alice",
  xp: 500, streakDays: 3, lastDay: "2026-08-20", bestStreak: 9, v: 2,
  known: { "L1:cat": 1, "L1:dog": 1 },
  seenWords: { "L1:cat": 1 },
  best: { "match:L1": { score: 80, perfect: false } },
  skill: { grammar: { c: 8, t: 10 }, vocab: { c: 5, t: 20 }, listening: { c: 0, t: 0 }, reading: { c: 1, t: 2 } },
  playedGames: { match: 1 },
  cardIndex: { L1: 40, L2: 5, L3: 0 },
  srs: { "L1:cat": { box: 5, due: "2026-09-01", c: 5, w: 0 },
         "L1:dog": { box: 2, due: "2026-08-22", c: 2, w: 1 } },
  wrongs: { "L1:dog": { n: 3, last: "2026-08-19", tag: "quiz" } },
  read: { r1: { sc: 3, tot: 4, at: "2026-08-18" } },
  exam: { toeic1: { sc: 30, tot: 40, at: "2026-08-10", mins: 45 } },
  dlg: { d1: { best: 60 } },
  feed: { "2026-08-20": { title: "A 的文章", text: "aaa", at: "2026-08-20" } }
};
const B = {                                   // 檔案裡（另一台），比較新
  level: "L1", theme: "light", rate: 0.9, voice: "Bob",
  xp: 1200, streakDays: 6, lastDay: "2026-08-27", bestStreak: 6, v: 2,
  known: { "L1:dog": 1, "L1:bird": 1 },
  seenWords: { "L1:bird": 1 },
  best: { "match:L1": { score: 60, perfect: true }, "spell:L1": { score: 90, perfect: false } },
  skill: { grammar: { c: 3, t: 4 }, vocab: { c: 40, t: 50 }, listening: { c: 2, t: 5 }, reading: { c: 0, t: 0 } },
  playedGames: { spell: 1 },
  cardIndex: { L1: 12, L2: 30, L3: 7 },
  srs: { "L1:dog": { box: 4, due: "2026-08-30", c: 4, w: 1 },
         "L1:bird": { box: 1, due: "2026-08-28", c: 1, w: 0 } },
  wrongs: { "L1:dog": { n: 1, last: "2026-08-26", tag: "cloze" } },
  read: { r1: { sc: 1, tot: 4, at: "2026-08-25" }, r2: { sc: 4, tot: 4, at: "2026-08-26" } },
  exam: { toeic1: { sc: 36, tot: 40, at: "2026-08-26", mins: 45 } },
  dlg: { d1: { best: 40 }, d2: { best: 100 } },
  feed: { "2026-08-20": { title: "B 的文章", text: "bbb", at: "2026-08-20" },
          "2026-08-27": { title: "B 新的", text: "ccc", at: "2026-08-27" } }
};

console.log("\n[1] 偏好設定留本機的");
const m = bkMerge(A, B);
eq([m.level, m.theme, m.rate, m.voice], ["L2", "dark", 1.2, "Alice"], "level/theme/rate/voice 不被覆蓋");

console.log("\n[2] 累計數字取大的");
eq(m.xp, 1200, "xp 取大");
eq(m.cardIndex, { L1: 40, L2: 30, L3: 7 }, "cardIndex 逐項取大");

console.log("\n[3] 連續天數看誰的 lastDay 新");
eq([m.lastDay, m.streakDays, m.bestStreak], ["2026-08-27", 6, 9], "接續新的那條鏈，最佳仍是 9");
const m2 = bkMerge(B, A);                      // 反過來：本機比較新
eq([m2.lastDay, m2.streakDays], ["2026-08-27", 6], "本機較新時不被舊檔改掉");

console.log("\n[4] 正確率整組挑作答多的那邊");
eq(m.skill.grammar, { c: 8, t: 10 }, "grammar 留 A（t 10 > 4）");
eq(m.skill.vocab, { c: 40, t: 50 }, "vocab 換 B（t 50 > 20）");
eq(m.skill.listening, { c: 2, t: 5 }, "listening 本機是 0，吃 B 的");
eq(m.skill.reading, { c: 1, t: 2 }, "reading 檔案是 0，留 A 的");

console.log("\n[5] 熟記 / 玩過的遊戲取聯集");
eq(Object.keys(m.known).sort(), ["L1:bird", "L1:cat", "L1:dog"], "known 聯集");
eq(Object.keys(m.playedGames).sort(), ["match", "spell"], "playedGames 聯集");

console.log("\n[6] SRS 盒子高的贏，同盒取早到期");
eq(m.srs["L1:cat"].box, 5, "只有 A 有的字保留");
eq(m.srs["L1:dog"], { box: 4, due: "2026-08-30", c: 4, w: 1 }, "dog 取 B 的第 4 盒");
eq(m.srs["L1:bird"].box, 1, "只有 B 有的字帶進來");
const tie = bkMerge({ srs: { x: { box: 3, due: "2026-09-05" } } }, { srs: { x: { box: 3, due: "2026-08-29" } } });
eq(tie.srs.x.due, "2026-08-29", "同盒取比較早到期的");

console.log("\n[7] 錯題本 / 成績");
eq(m.wrongs["L1:dog"], { n: 3, last: "2026-08-26", tag: "cloze" }, "次數取多、日期取新");
eq(m.read.r1.sc, 3, "文章留高分");
eq(m.read.r2.sc, 4, "另一台讀過的帶進來");
eq(m.exam.toeic1.sc, 36, "考卷留高分");
eq(m.dlg, { d1: { best: 60 }, d2: { best: 100 } }, "會話留高分");
eq(m.best["match:L1"], { score: 80, perfect: true }, "分數取高、滿分紀錄保留");
eq(m.best["spell:L1"].score, 90, "另一台的遊戲成績帶進來");

console.log("\n[8] 每日一篇同一天留本機的");
eq(m.feed["2026-08-20"].title, "A 的文章", "衝突留本機");
eq(m.feed["2026-08-27"].title, "B 新的", "新的一天帶進來");

console.log("\n[9] 幂等：同一個檔匯入兩次結果一樣");
eq(bkMerge(m, B), m, "merge(merge(A,B),B) === merge(A,B)");

console.log("\n[10] A→B→A 來回搬不會膨脹");
const roundTrip = bkMerge(bkMerge(B, m), m);
eq(roundTrip.xp, 1200, "xp 沒有被重複加總");
eq(roundTrip.skill.vocab, { c: 40, t: 50 }, "作答數沒有被重複加總");

console.log("\n[11] 不認得的欄位不會弄丟");
eq(bkMerge({ xp: 1, mystery: "keep" }, { xp: 2 }).mystery, "keep", "本機的未知欄位留著");
eq(bkMerge({ xp: 1 }, { xp: 2, future: "new" }).future, "new", "檔案的未知欄位帶進來");

console.log("\n[12] 讀檔驗證");
eq(bkParse(JSON.stringify({ app: "english-lab", fmt: 1, at: "2026-08-28T00:00:00Z", state: A })).state.xp, 500, "正規格式");
eq(bkParse(JSON.stringify(A)).state.xp, 500, "直接是 S 本身也收");
["", "不是 json", "{}", '{"app":"other-site","state":{"xp":1,"known":{}}}', '{"foo":1}']
  .forEach((bad, i) => {
    let threw = null;
    try { bkParse(bad); } catch (e) { threw = e; }
    eq(typeof threw, "string", "壞檔 #" + (i + 1) + " 被擋下（" + threw + "）");
  });

console.log("\n[13] bkStat 對空存檔不爆");
eq(bkStat({}).xp, 0, "空物件");
eq(bkStat(undefined).last, "—", "undefined");

console.log("\n" + (fail ? "FAILED " + fail + " / " : "全過 ") + (pass + fail) + " 項");
process.exit(fail ? 1 : 0);

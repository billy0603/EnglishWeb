# 英文練功房

兩種產出，內容完全一樣，來源也一樣：

| 產出 | 指令 | 用途 |
| --- | --- | --- |
| `english-lab.html`（單檔 6.9 MB） | `python data/addons/splice.py` | 離線隨身版，雙擊就開，一個檔案可以整個帶走 |
| `site/`（多頁，每頁 4 KB + 共用資產） | `python data/addons/build-site.py` | 用瀏覽器伺服時的快速版：單字庫抽成 `assets/vocab.js` 快取一次，換頁不必重新解析；寫作與發音頁根本不載單字庫 |

`build-site.py` 讀的是 `splice.py` 的產出，所以順序是先 `splice.py` 再 `build-site.py`。
兩版共用同一組 `localStorage` 鍵（`eng-lab-v1:<使用者 id>`），同一個網域下進度互通。

## 一台電腦，好幾個人

同一台電腦上不只一個人在練的話，到**使用者**頁新增一個人。每個人的熟記、複習盒子、錯題本、
XP、連續天數、遊戲成績、閱讀與考試紀錄、多益進度、配色與語音設定都各自一份，互不干擾；
比較表上一眼看得到誰練了多少。詳見下面「本機多使用者」。

## 換電腦怎麼辦

沒有帳號伺服器，進度就是 `localStorage`，而 `localStorage` 綁在「這台電腦 + 這個瀏覽器 + 這個來源」上，
換一台不是登不進去，是根本沒有雲端帳號這回事（使用者只是本機的分身，不會跟著網路走）。
單檔版用 `file://` 開更脆弱：Chrome 對 `file://` 的來源判定不保證穩定，
html 換個資料夾放就可能讀不到舊進度。

### 隨身進度檔：資料夾搬到哪，進度就跟到哪

**把整個資料夾複製到另一台電腦，打開就已經是你的進度** —— 不必再按一次「從檔案還原」。
做法是在 `進度\` 裡放一支固定檔名的 `english-lab-progress.js`，開站時自動讀入並合併。

```
F:\English\
  english-lab.html                    ← 雙擊開的單檔版
  site\                               ← 用瀏覽器伺服的多頁版
  進度\
    english-lab-progress.js           ← 這一支，開站時自動讀
```

**為什麼是 `.js` 而不是 `.json`。** 自動讀取的難處全在 `file://` 上：單檔版是雙擊開的，
而 Chrome 對 `file://` 頁面去 fetch 另一個 `file://` 檔案是直接擋掉的（來源是 opaque，過不了 CORS）。
子資源載入不受那條限制，實測：

| 在 `file://` 頁面裡 | 結果 |
| --- | --- |
| `<script src="進度/english-lab-progress.js">` | **載得到** |
| `fetch("進度/english-lab-progress.js")` | `TypeError`，擋下 |
| `indexedDB.open()` | **不回應** —— 既不 onsuccess 也不 onerror，就這樣掛著 |

所以隨身檔寫成一支只有一行賦值的 `.js`：

```js
window.ENGLAB_PROGRESS = { ...和匯出的 JSON 一模一樣... };
```

開機時注入一個 `<script>` 去載它。這樣單檔版（`file://`）和多頁版（`http://`）都成立，
而且新電腦上**一個鈕都不用按**。候選路徑兩種都試（單檔版找 `進度/`、多頁版在 `site\` 底下
要找 `../進度/`），哪個先試按目前網址決定。

第三條實測結論是 `indexedDB.open()` 在 `file://` 上會掛住，所以那邊一定要自己上逾時，
不然開機時那個 promise 永遠不會回來。`probe19.js` 守著這三條。

### 寫回分兩條路

| 方式 | 適用 | 行為 |
| --- | --- | --- |
| **綁定資料夾** | Chrome / Edge 的 `http` 版 | 用 File System Access 選一次資料夾，之後練習過程中**自動寫回**（合併等待 4 秒，不會每答一題就寫檔）。把手存在 IndexedDB，下次開站還記得 |
| **匯出隨身檔** | 到處都能用，含 `file://` 單檔版 | 下載一支固定檔名的 `.js`，自己丟進 `進度\` 蓋掉舊的 |

單檔版只能走第二條：`file://` 的來源是 opaque，`showDirectoryPicker` 雖然函式在、一叫就丟例外，
而且把手也存不起來（IndexedDB 開不了）。這件事偵測得出來，所以那顆鈕在單檔版上不會出現，
畫面上也會寫明原因。**自動讀取不受影響，單檔版照樣有效** —— 也就是「匯出還是要手動一次，
匯入完全不用」。

### 套用規則

隨身檔帶的是**全部使用者**那一包（換電腦的重點就是整包搬走）。套用時走 v18 的
`uPlanAll` / `uRunAll`：同名的合併，沒有的新增。

單人檔（v4 的「匯出進度檔」產出的那種）如果檔裡寫了名字，會被當成「只有一個人的全部使用者檔」
來套 —— 這樣 `billy` 的進度會進到 `billy`，找不到那個名字就新增一個人。
**不會直接倒進「目前這個人」**：自動讀入沒有人在旁邊確認，把別人的 1,543 XP 默默倒進「我」裡面，
之後誰也說不清那是誰練的。

合併規則一律取兩邊比較高的那個，不相加。這樣同一個檔匯入兩次結果不變，A→B→A 來回搬也不會把
同一批作答重複計算 —— 這也正是「每次開機都合併一次」能成立的原因。代價是兩台真的各自練了
一段時間時，較少的那邊會被蓋掉；正常用法是「一次只在一台練，帶著資料夾走」，取大的幾乎都是對的。

**代價講清楚**：既然每次開機都會合併，**清除進度之後只要隨身檔還在，下次開機又會被補回來**。
真的要從零開始，先把 `進度\english-lab-progress.js` 刪掉，或到進度頁把「開機自動讀入」關掉。

### 手動的那一套還在

**進度頁的「備份與還原」沒有變**：匯出一個 JSON 檔（幾十 KB）帶到另一台，按「從檔案還原」。
匯入前會先列出「目前這個人 / 檔案裡 / 合併後」的對照，確認過再選合併或覆蓋。
那裡匯出的是目前這個使用者；要一次帶走全部的人，到使用者頁按「匯出全部使用者」。
隨身進度檔是在這套之上少掉「匯入」那一步，不是取代它。

## 內容規模

| 模組 | 內容 |
| --- | --- |
| 單字 | 單字庫 26,034 字（三級），含音標、中譯、考試標籤；其中**練習範圍 13,121 字**（初級 2,227／中級 5,649／高級 5,245）會被遊戲、複習與進度條抽到，**12,989 個有例句** |
| 多益 7000 | **多益必考單字 7,000 字頭**，照 350／550／750／900 四個分數帶分組。名單是 TSL（多益語料）＋BSL（商用）＋NGSL（一般核心）三份公開字表的聯集，再從單字庫補足。可按分數帶練六種遊戲，也能一鍵把全站題目鎖進這 7000 字 |
| 主題單字包 | **69 包 1,610 字**：手寫 12 包 ＋ Wiktionary 切出來的 47 包 ＋ **職業別 8 包**（護理長照、餐飲、零售、飯店、倉儲物流、工廠產線、美容美髮、幼教托育）＋ **用英文介紹台灣 2 包**（夜市、健保、鬼月、發票對獎），可整包排進複習 |
| 字根字首 | **50 個字根、32 個字首、24 個字尾**（原 24／18／12），共 106 條、385 個例字，字根每個例字都附拆解說明 |
| 文法 | **80 課**（原 36 ＋ 14 ＋ 新增 30），初級 27／中級 27／高級 26，每課 3 條重點、3 個例句、3 題即時測驗，共 **240 題** |
| 片語庫 | 245 條：片語動詞 97、搭配詞 87、慣用語 61，含例句與用法提醒 |
| 分級閱讀 | 52 篇（原 24 ＋ 16 ＋ 新增 12），A2–C1，可點字查釋義、有理解測驗 |
| 每日新聞 | 按一次更新，從 BBC／CNN／NPR／Guardian／Sky 抓當天文章回來分析（難度、生字、句長），可直接出題 |
| 情境會話 | **60 場**（原 24 ＋ 新增 36：職場 12、社交 8、校園 8、旅行 8），每場 12 句對話、5 張句型卡、5 個生字，含角色扮演與整段朗讀 |
| 寫作教室 | 11 種段落／信件骨架、51 組中式英文對照、28 句造句練習 |
| 發音實驗室 | 32 個音的音標表、30 組最小對比、8 條連音弱讀規則、30 個重音範例 |
| 考試模擬 | 3 份計時卷（多益 ×2、學測 ×1），共 56 題，交卷後逐題檢討 |
| 單字圖示 | **1,473 個字有 emoji 圖示**（1,036 個直接配 ＋ 437 個向同源字借用），0 KB、完全離線。再加上**線上圖片**（預設開啟，可關）：沒有 emoji 的具體名詞會去維基百科與 Wikimedia Commons 找圖，三段式挑選、每個字留三張候選，卡片與清單都看得到 |
| 討論題目 | **16 題**，每題附背景、5 個引導問題、正反各 3 個論點、4 個表達立場的句型、6 個關鍵字彙，還有五分鐘計時器。練的是「講得出自己的看法」 |
| 練習遊戲 | 17 種（第 17 種需要 Chrome／Edge）：單字配對、文法快問、句子重組、拼字挑戰、詞義速選、聽力聽打、克漏字、中翻英、片語選填、角色扮演、病句診所、最小對比、主題速測、字根拆解、對話排序、看圖記憶、**開口說** |
| 複習 | Leitner 間隔複習（7 個盒子）＋ 錯題本，單字、片語與單字包共用 |

## 原始檔

```
english-lab.backup-20260824.html   基底（不要直接改產出檔，改這裡或 addons）
data/addons/
  lab-addons.js / .css     v2：SRS、聽打／克漏字／中翻英、閱讀、每日一篇
  lab-modules.js / .css    v3：片語、會話、寫作、發音、考試五個模組
  lab-backup.js / .css     v4：進度匯出／匯入（進度頁最下面的「備份與還原」）
  lab-packs.js / .css      v5：主題單字包、字根字首、三個新遊戲
  lab-news.js / .css       v6：每日新聞（抓 BBC / CNN 回來分析）
  lab-vocab.js             v7：練習範圍（題池從 663 字擴到 13,096 字）＋ 釋義去重
  lab-translate.js / .css  v8：內建翻譯（Chrome 本機模型，段落中譯、例句中譯）
  lab-toeic.js / .css      v9：多益必考單字 7000（分數帶、篩選、六種練習、全站鎖定）
  toeic7000.json           多益 7000 名單（字、分數帶、來源、級別）
  lab-pics.js / .css       v10：單字圖示（1,036 個 emoji ＋ 437 個同源字借用）＋ 看圖記憶遊戲
  wordpics.json            單字→emoji 對照表（含同源字借用表）
  lab-webpic.js / .css     v12：線上圖片（維基百科 → Wikidata P373 → Commons 三段式，預設開啟）
  lab-discuss.js / .css    v15：討論題目（含五分鐘計時器）
  discuss-life.json        討論題目：生活與職場 8 題
  discuss-society.json     討論題目：社會與教育 8 題
  lab-speak.js / .css      v17：開口練習（瀏覽器內建語音辨識，預設不收音）
  lab-users.js / .css      v18：本機多使用者（一人一份紀錄、選人畫面、PIN、比較表）
  lab-portable.js          v19：隨身進度檔（進度\ 裡的固定檔名 .js，開站自動讀入）
  lab-keys.js / .css       v20：單字卡的鍵盤操作（卡片上每一顆鈕都有一個鍵）
  tw-terms.json            OpenCC 的台灣用詞表（822 條），給翻譯輸出做後處理
  ph-verb / ph-colloc / ph-idiom.json      片語庫
  dialogues.json           情境會話（原 12 場）
  dialogues-more.json      新增 12 場
  dialogues-work.json      v11 職場 12 場（報到超重、報帳、電話留言、簡報問答、催貨、催款…）
  dialogues-social.json    v11 社交 8 場（茶水間閒聊、聚餐、邀約、婉拒、道歉…）
  dialogues-campus.json    v11 校園 8 場（office hour、加退選、小組分工、找指導教授…）
  dialogues-travel.json    v11 旅行 8 場（海關、租車、火車誤點、行李遺失、國外急診…）
  wordpacks.json           主題單字包（手寫 12 包 144 字，每個字附用法提醒）
  wordpacks-more.json      v14 新增 47 包 1,326 字（由 data/build-packs.mjs 產出）
  wordpacks-jobs.json      v16 職業別 8 包 112 字（手寫，每個字附例句與用法提醒）
  wordpacks-taiwan.json    v16 用英文介紹台灣 2 包 28 字
  roots.json               字根 / 字首 / 字尾
  writing.json             骨架 / 病句 / 造句
  pron.json                音標 / 最小對比 / 連音 / 重音
  exam.json                模擬卷
  grammar-extra.json       新增 14 課文法
  grammar-more.json        v13 再新增 30 課（初級 10／中級 10／高級 10）
  roots-more.json          v13 新增 26 個字根、14 個字首、12 個字尾
  reading-a2/b1/b2/c1.json 原 24 篇
  reading-more1/2.json     新增 16 篇
  reading-more3.json       再新增 12 篇
  splice.py                併成單檔
  build-site.py            拆成多頁站
  probe3.js                v3 資料自我檢查（答案索引、題池大小、空格編號對齊）
  probe5.js                v5/v6 自我檢查（單字包能否出題、字根干擾項、新聞文字清理與網址樣式）
  probe7.js                v7 自我檢查（練習範圍大小、字形、音標、三處替換還在不在）
  probe9.js                v9 自我檢查（名單乾淨、字都在單字庫裡、標籤對得起來、四處替換還在）
  probe11.js               v10/v11/v12 自我檢查（圖示字型畫得出來、不撞圖；對話的生字真的出現在對話裡；線上圖片只有一個 fetch、評分擋得掉已知的壞圖、清單縮圖不會自己連外）
  probe13.js               v13 自我檢查（合併後 80 課不撞題、106 條詞綴不撞字根、字根拆解湊得出乾淨的干擾項）
  probe14.js               v14 自我檢查（包裡的字都在單字庫、同包中譯不重複、沒收通用字、都帶了級別）
  probe15.js               v15 自我檢查（討論題目的六層結構、正反不重複、字彙查得到單字庫）
  probe17.js               v16/v17 自我檢查（手寫包的七個欄位都在、例句用得到那個字；語音辨識不支援時不會壞）
  probe18.js               v18 自我檢查（90 項：鍵真的分開、換人時 S 先清乾淨、要不要先問人、還原不會弄丟誰）
  probe19.js               v19 自我檢查（不允許出現 fetch、IndexedDB 有逾時、兩種相對路徑、單人檔照名字歸戶）
  probe20.js               v20 自我檢查（按鍵真的去點那顆鈕、提示行和接起來的鍵一致、不撞 A–D／1–4、輸入框裡讓路）
  vocab-into-base.js       把 data/vocab-full.js 寫回基底檔（寫入前檢查字數與既有例句）
  probe-backup.js          合併規則自我檢查（38 項：取大、幂等、來回搬不膨脹、壞檔擋下）
```

```
data/
  build-packs.mjs          用 Wiktionary 主題分類切出 47 個主題單字包
  pack-src/                Wiktionary 分類快取與抓取腳本
  build-toeic.mjs          從三份公開字表組出多益 7000（見下面「多益必考單字 7000」）
  build-emoji.mjs          從 CLDR 的 emoji 名稱＋手挑表組出單字圖示
  pic-src/                 CLDR annotations.json 與 emoji-test.txt
  toeic-src/               字表來源（TSL / BSL / NGSL 的 csv，加 ECDICT）
  mine-examples.mjs        從 Tatoeba 完整匯出檔挑例句（免費，不呼叫 API）
  gen-examples.mjs         用 Claude Batch API 產生例句（要錢，備用）
  pool-missing.txt         練習範圍裡缺例句的字（由 POOLMAX 算出）
  examples-tatoeba.jsonl   挑出來的 8,036 句
  tatoeba/*.tsv.bz2        Tatoeba 匯出檔（用 bzip2 -dk 解開才能跑 miner）
  examples-mt.jsonl        內建翻譯補出來的 5,600 筆中譯
  mt-serve.py              批次翻譯用的小伺服器（只在跑 tools/translate-examples.html 時用）
tools/
  translate-examples.html  用瀏覽器內建模型批次補中譯
```

改完資料後跑一次檢查再建置：

```
for p in 3 5 7 9 11 13 14 15 17; do node data/addons/probe$p.js || break; done \n  && node data/addons/probe-backup.js \n  && python data/addons/splice.py && python data/addons/build-site.py \n  && node data/addons/probe18.js && node data/addons/probe19.js && node data/addons/probe20.js
```

`probe18.js`、`probe19.js` 與 `probe20.js` 會順便檢查產出檔裡的接線（`let KEY`、`uBoot()` 的位置、
使用者頁建出來了沒、`migrate19()` 接上了沒），所以它們排在建置後面，其他的排在前面。

## 單字卡：鍵盤和滑鼠二選一

背單字是「一張接一張」的節奏，手離開鍵盤去按一次滑鼠就斷一次。原本卡片上只有兩個鍵
（← → 換卡、空白鍵翻面），發音、隨機、標記熟記非得用滑鼠點不可，所以每一顆鈕都補上一個鍵：

| 鍵 | 做的事 | 畫面上對應的鈕 |
| --- | --- | --- |
| `←` `→` | 上一個 / 下一個 | 卡片下面那兩顆 |
| `space` | 翻面 | 點卡片 |
| `S` | 唸這個字（按住 `Shift` 放慢） | 單字旁邊的喇叭 |
| `E` | 唸例句（按住 `Shift` 放慢） | 背面例句旁邊的喇叭 |
| `R` | 隨機跳一個字 | 「隨機」 |
| `K` | 標記熟記 / 取消熟記 | 「標記熟記」 |
| `?` | 收起或展開卡片下面那行提示 | 點那行字 |

**鍵按下去做的事，就是去按畫面上那顆鈕**（`btn.click()`），不是另外寫一份邏輯。所以
「熟記 +2 XP」「開著只看未熟記時整頁重畫」「發音鍵要攔住冒泡免得把卡片翻面」這些既有行為
不必重寫一遍，也就沒有兩邊走針的機會。鈕上的鍵是用 `::after` 畫的 —— `setCard()` 會改
「標記熟記 ⇄ 取消熟記」的 `textContent`，用 CSS 畫才不會每換一張卡就被洗掉一次。

順帶修掉一個舊毛病：全域的鍵盤處理原本沒有看焦點在哪裡，在單字頁的搜尋框裡打一個空白，
卡片會翻面，而且那個空白被 `preventDefault` 吃掉，**根本打不出來**；`←` `→` 是換卡而不是
移動游標；在別頁的輸入框打 a–d、1–4 也會被當成作答與選遊戲。補上字母鍵之後這件事只會更
明顯，所以 v20 在捕獲階段先攔一手：焦點落在可以打字的地方（含 `contenteditable`）時，這些
鍵一律讓路。擋的是傳遞不是預設行為，字照樣打得出來；`Enter` 不擋，因為好幾個輸入框自己
接它送出。選人畫面蓋著的時候同樣全擋 —— 那時候畫面上根本不是單字卡。

手機上沒有鍵盤，提示行與鈕上的鍵標記都不會出現。

## 練習範圍：為什麼不是整個單字庫

單字庫 26,034 字全部查得到、翻得到，但**會被隨機抽出來考你**的只有「練習範圍」。
原本這個範圍是「精選字 63 個 ＋ 該級最高頻 600 字」，一級只有 663 字，兩萬多字等於是擺著看的。
現在改用詞頻門檻而不是固定筆數：

| 級別 | 門檻 | 練習範圍 | 單字庫 |
| --- | --- | --- | --- |
| 初級 L1 | 詞頻 25,000 名內 | 2,227 | 2,266 |
| 中級 L2 | 詞頻 15,000 名內 | 5,649 | 6,226 |
| 高級 L3 | 詞頻 15,000 名內 | 5,245 | 17,542 |

門檻不是保守，是必要的：L3 單字庫有一萬七千字，其中一萬兩千字排名在一萬五千名以後，
全開之後遊戲會變成在猜 `zygote` 這種字，而不是練習。門檻寫在 `lab-vocab.js` 的 `POOLMAX`，
想更激進就把數字調大，跑 `probe7.js` 會告訴你結果。

單字頁多了一個「練習範圍」篩選鈕，進度條與「熟記率」也改用這個範圍當分母
（原本的分母是 189 個精選字，永遠是滿的）。

## 多益必考單字 7000

「多益必考單字 7000」是書名，沒有一份公開的字表可以照抄。這裡不抄書，改用三份
研究者做出來、授權開放的字表當骨架 —— 都是 Browne, Culligan & Phillips 的成果，
CC BY-SA 4.0：

| 字表 | 字數 | 是什麼 |
| --- | --- | --- |
| **TSL** TOEIC Service List | 1,246 | 直接從多益語料庫做出來的字表 |
| **BSL** Business Service List | 1,744 | 商用英文：書信、報告、財務 |
| **NGSL** New General Service List | 2,859 | 一般英文最高頻的核心（含星期月份等 52 個補充字） |

TSL 加 NGSL 對多益語料的覆蓋率約 99%，BSL 補的是 Part 6/7 才會出現的商務用語。
三份的聯集是 5,272 個字，扣掉 `the` / `of` / `to` 這種沒有人會拿來背的功能詞、
以及 `pre-` `multi-` 這類詞素之後剩 5,101 個。差額 1,899 個從本站單字庫補：
有 CEFR 分級或考試標籤、詞頻夠前面、字形乾淨，而且**不是聯集裡任何一個字的變化形**。

所以 7,000 是 7,000 個**字頭**，不是把 work / works / worked / working 算成四個
（坊間書的計數方式各不相同，這裡把規則寫出來，數字才有意義）。

### 分數帶是照難度排的，不是照字表名次

BSL 名次第 8 的 `amortization`（攤銷）在商用語料裡確實高頻，但它的難度顯然不屬於
「350 分帶」。照名次排會排出一份沒辦法照著念的名單，所以排序鍵是這樣算的：

```
底：一般詞頻排名（單字庫的 f，沒有就查 ECDICT，再沒有算 40000）
×：TSL 的字打 0.55 折、NGSL 0.70、BSL 0.80   ← 在多益語料裡高頻就該早點學
＋：有 CEFR 分級的再和該級的錨點取平均        ← 把明顯偏掉的拉回來
```

| 分數帶 | 字數 | 內容 |
| --- | --- | --- |
| 350 | 1,500 | 日常與辦公室最基本的字 |
| 550 | 1,700 | 多益的分水嶺，Part 5 選項的主要難度 |
| 750 | 1,900 | Part 7 長篇閱讀的主力，商務書信與公告 |
| 900 | 1,900 | 財報、合約、法規裡的字 |

品質：7,000 個字裡 6,781 個有音標、6,586 個有例句（且都有中譯）、6,577 個落在
現有的練習範圍內。剩下的是 `by-law`、`o'clock`、`ma'am` 這種帶符號的字，
查得到、練得到，只是不會被拼字挑戰之類的關卡抽到。

### 這一頁不是另外一套單字

7,000 個字全部都在 `VOCAB` 裡（其中 70 個是這次為了多益補進單字庫的，像
`coworker`、`attendee`、`reschedule`、`flextime`、`videoconference`），
音標、中譯、例句、熟記狀態與 Leitner 盒子都和單字頁共用 —— 在多益頁標熟記，
單字頁那邊也是熟記。單字卡上會多一個「多益」標籤，單字頁多一個「多益 7000」篩選鈕。

多益頁上：

- 四張分數帶卡片，各自有進度條
- 六個練習按鈕（詞義速選、單字配對、拼字挑戰、克漏字、聽力聽打、中翻英），
  出題範圍就是目前篩選出來的那一批
- **「全站只練多益 7000」**：按下去之後單字頁與所有單字類遊戲的題池都只剩多益的字

### 重建名單

```
mkdir -p data/toeic-src && cd data/toeic-src
for f in TSL_12_stats TSL_12_lemmatized_for_teaching BSL_120_stats BSL_120_lemmatized_for_teaching NGSL_12_stats SUP_lemmatized
do curl -O "https://www.newgeneralservicelist.com/s/$f.csv"; done
curl -L -o ecdict.csv https://raw.githubusercontent.com/skywind3000/ECDICT/master/ecdict.csv
cd ../..
node data/build-toeic.mjs --check     # 只印統計，順便把名單預覽寫到 toeic-src/preview.json
node data/build-toeic.mjs             # 寫 addons/toeic7000.json，並補字、打標籤到 vocab-full.js
node data/addons/vocab-into-base.js   # 寫回基底檔
node data/addons/probe9.js
python data/addons/splice.py && python data/addons/build-site.py
```

`build-toeic.mjs` 可重複執行：補過的字不會再補一次，標籤也不會重複加。
`ecdict.csv` 有 65 MB，只有補字時需要（要拿它的釋義與音標，也用它認出
`London` / `Smith` 這種正規形式是大寫的專有名詞好排除掉）。

字表版權：The New General Service List / TOEIC Service List / Business Service List
by Browne, C., Culligan, B., & Phillips, J. — CC BY-SA 4.0，多益頁最下面有標示。

## 單字圖示：905 個字，0 KB

具體的字配一張圖比配一段中文有用，但這個專案有兩個硬條件：單檔版要能離線
雙擊就開，而且不連外。打包圖片會讓 6.7 MB 變成幾十 MB；連外抓圖會讓第三方
知道你查了哪個字 —— 那正是「每日新聞」要特別警告的事。

所以用 emoji。它是 0 KB、系統本來就有、任何瀏覽器都畫得出來。

| 來源 | 筆數 | 說明 |
| --- | --- | --- |
| CLDR 的 emoji 官方名稱 | 472 | 🏥 的名稱就是 `hospital`、🪟 是 `window`，自動對得上 |
| 手挑的對照表 | 932 | 分兩批：第一批是器物與場所，第二批補上整批漏掉的**顏色、表情、手勢、職業、運動、服飾**（🔴 red、😞 disappointed、👏 applaud、👷 worker、🎳 bowling、🩳 shorts） |
| **合併後對得回單字庫的** | **1,036** | L1 586／L2 327／L3 123 |
| ＋ 同源字借用 | **437** | `photographer` 借 `photograph` 的 📷，卡片上標明借自哪個字 |

**刻意不做的**：用 CLDR 的關鍵字寬鬆比對。那樣能配到兩千五百多個字，但會出現
🍳 `easy`（來自 over easy）、🟰 `answer`、😥 `time` 這種硬湊的。錯的圖示比沒有圖示更糟，
所以抽象字一律留白 —— `efficiency`、`comply`、`allocate` 本來就畫不出來。

同樣的理由，還擋掉了三類：

- **會誤導的**：♭ `flat`（那是降記號）、♋ `cancer`（那是星座）、⛏ `pick`（那是十字鎬）
- **太新的**：只收 Unicode **E14.0** 以前的 emoji。🫍 🪉 🛘 在 Windows 10 上會變成空白方框，
  比沒有圖更糟。版本從 `emoji-test.txt` 每一行的 `E15.1` 這種標記讀出來
- **一個圖對太多字的**：⚖️ 原本同時給 law / court / justice / judge / scale…，砍到只剩四個

圖示出現在單字卡正面（大字上方）、單字清單、多益 7000 的列表；單字頁多一個
「有圖」篩選鈕。**看圖記憶**是第十六個遊戲：給一張圖選出對應的英文字，
干擾項的規則和別關不一樣 —— 不只中譯要不同，**圖也要不同**，
否則 📦 同時是 box / cargo / package / parcel / shipment，四個選項都是 📦 那題就沒有答案。

### 同源字借用：多補 437 個字

`photograph` 有 📷，`photographer` / `photography` 卻沒有 —— 但那張圖一樣幫得上忙，
它們是同一個概念的不同詞性。難的是擋掉**假親戚**：`carry←car`、`story←store`、
`corner←corn`、`panic←pan`、`belly←bell` 在拼字上都像加了字尾，意思卻毫無關係。

純靠構詞規則分不出來，所以加一道閘門：**兩邊的中文釋義要有共同的字**。
`reader`「讀者」和 `read`「讀」共用「讀」，過；`carry`「攜帶」和 `car`「汽車」
沒有共用字，擋下。這樣 437 個通過、170 個被擋。

代價是 `writer`、`sadly`、`drawing` 這些正確的推導也會被擋掉（中文剛好沒共用字）。
寧可少幾個，也不要在卡片上放一張錯的圖。

借來的圖在清單上會淡一點，在單字卡下面直接寫「**圖示借自同源字 photograph**」。
**看圖記憶只用直接對照的圖出題** —— 📷 的正解到底是 photograph 還是 photographer，
拿借來的圖當答案不公平。

### 涵蓋率：為什麼還是很多字沒有圖

| 範圍 | 有圖 | 比例 |
| --- | --- | --- |
| 初級 L1 單字頁 | 636 / 2,266 | 28% |
| 中級 L2 | 449 / 6,226 | 7% |
| 高級 L3 | 389 / 17,542 | 2% |
| 練習範圍（三級合計） | 1,225 / 13,121 | 9.3% |
| 多益 7000 | 971 / 7,000 | 350 帶 31%／550 帶 13%／750 帶 9%／900 帶 6% |

這是天花板，不是偷懶：**可用的 emoji 一共只有 1,397 個**（扣掉 E14 之後字型畫不出來的），
就算一個圖配兩三個字，也到不了兩千。而且越往上，需要配圖的字越畫不出來 ——
900 分帶滿滿是 `amortization`、`discretionary`、`proprietorship`，那些字沒有圖可以配。

要真的突破，只有兩條路：打包真實圖片（單檔會從 6.8 MB 變成幾十 MB），
或去網路上找。走了後者，見「線上圖片」那一節。

### 重建對照表

```
mkdir -p data/pic-src && cd data/pic-src
curl -O https://raw.githubusercontent.com/unicode-org/cldr-json/main/cldr-json/cldr-annotations-full/annotations/en/annotations.json
curl -O https://unicode.org/Public/emoji/latest/emoji-test.txt
cd ../..
node data/build-emoji.mjs --check     # 只印統計，順便列出「一個圖用在四個以上的字」
node data/build-emoji.mjs             # 寫 addons/wordpics.json
node data/addons/probe11.js
python data/addons/splice.py && python data/addons/build-site.py
```

手挑的表就在 `build-emoji.mjs` 裡（`const PIC`），照主題分段，要增刪直接改那裡。
收錄的判準寫在檔頭：**這個 emoji 要畫得出這個字的主要意思**，畫得出次要意思的不收
（`bank` 收 🏦 銀行，不因為有「河岸」的意思就換掉），看得懂但要轉兩層的不收
（`meeting` 配 🤝 是握手，不是開會）。

## 主題單字包：12 包 → 69 包

原本 12 包都是手寫的，好處是每個字有用法提醒，壞處是一包只有十二個字。
要再擴充，手寫不是辦法 —— 「哪些字屬於哪個主題」本來就是別人已經做過的事。

用的是英文 **Wiktionary 的主題分類**（`Category:en:Banking` 這種，CC BY-SA），
抓下來和我們自己的練習範圍取交集，所以每個字都已經有音標、中譯、例句，
不必再去別的地方湊。新增 **47 包 1,326 字**，每包最多 30 字。

### 難的不是抓，是把雜訊擋掉

Wiktionary 的分類**只要任一個字義沾到主題就會歸類**，直接拿來用會是這樣：

| 包 | 直接用分類的結果 |
| --- | --- |
| 航空 | `guard dry thin fruit nose kiss butter cricket ski wise garage` |
| 工具 | `priest tommy paddy hardy gill ripple poker beetle` |
| 天文 | `boat ring kiss pan cow lion roof` |
| 法律 | `resident reply reporter average cross visitor strange twelve gentleman` |

`kiss` 在 `en:Aviation` 底下、`priest` 在 `en:Tools` 底下（那是一種敲昏魚的棒子）、
`cow` 在 `en:Astronomy` 底下。詞頻門檻擋不掉這些 —— 它們本來就是常用字。

最後用了三道閘門，**分工是：Wiktionary 負責召回，我們自己的資料負責精確度**：

1. **中文釋義的關鍵詞**（抽象與專業主題，37 包）。我們的中譯寫的是這個字**最常用**的意思：
   `kiss` 是「吻」、`cow` 是「母牛」，和主題無關就不收；`airline` 是「航線」、
   `runway` 是「跑道」，收。關鍵詞一定要**兩個字以上** —— 一開始用單字元踩了滿地雷：
   `法` 配到「加法」、`星` 配到「星期」、`馬` 配到「馬達」、`帳` 配到「帳篷」、`磨` 配到「折磨」。
2. **英文定義的領域詞**（純名詞主題，10 包）。動物、蔬果、人體這類主題寫不出中文關鍵詞
   （馬、牛、熊各是一個字），但它們的英文定義騙不了人：`table` 的定義在講家具，
   `heart` 的定義在講 hollow muscular organ。**注意要在字尾也加邊界** ——
   少了它，`fur` 會配到 furniture、`ache` 會配到 teaching。
3. **純名詞的包還要 Wiktionary 也背書**。只用其中一關都不夠：只看分類，`en:Anatomy`
   底下有 `table`（顱骨的板）與 `plane`（解剖切面）；只看定義，`milk` 的定義提到 mammals、
   `net` 的定義提到 fish，但它們都不是動物。

代價是包會變小 —— 疾病 13 字、飲料 15 字、動物 23 字。**寧可小，也不要為了湊滿 30
把假陽性塞進去**：這件事試過，尾巴會冒出 `cholesterol`、`page`、`ratio`。

### 順帶修掉的一個舊問題：複習盒子跨不過級別

一包 30 個字常常橫跨三級（新包裡 47 包**每一包**都跨級）。但 `srsKey` 原本綁的是
「目前選的程度」，所以在初級打開一個多半是中級字的包，熟記數會永遠是 0。

`srsKey` / `srsAnswer` / `srsOf` 加了一個選用的級別參數（不傳就照舊，既有呼叫全不受影響），
包裡的每個字帶自己的 `l`。實測：在 L1 對 `joint`（L2 的字）按排複習，寫進去的是 `L2:joint`。

另外 59 包會有 39 種標籤，一整排篩選鈕看不完，所以只把「至少三包共用」的 15 個大類
做成鈕，細標籤仍然顯示在卡片上。

### 重建

```
node data/pack-src/fetch-cats.mjs en:Banking en:Finance …   # 抓分類，會快取
node data/build-packs.mjs --check     # 只印統計，預覽寫到 pack-src/preview.json
node data/build-packs.mjs             # 寫 addons/wordpacks-more.json
node data/addons/probe14.js
python data/addons/splice.py && python data/addons/build-site.py
```

包的定義（中文名、說明、對應分類、關鍵詞、定義規則）全都在 `build-packs.mjs` 裡，
要加一包就加一筆。分類名可以用 `list=allcategories` 查 —— `en:Food`、`en:Trade`、
`en:Environment` 都不存在，正確的是 `en:Foods`、`en:Trading`、`en:Ecology`。

分類資料版權：English Wiktionary，CC BY-SA 4.0。

## 文法 80 課、字根字首 106 條

### 文法：50 → 80 課

原本 50 課的缺口很集中：初級缺的是**每天都會用到但沒人教過的小東西**，
中高級缺的是**寫得出通順段落所需要的結構**。補的 30 課照這兩條線走：

| 級別 | 新增 10 課 |
| --- | --- |
| 初級 | 所有格 's 與 of、some/any/no、副詞的形成與位置、this/that/these/those、五個基本連接詞、感官動詞接形容詞、how much/how many、must/have to/should、附加問句、日期時刻的說法 |
| 中級 | 現在完成進行式、未來完成與未來進行、三個 used to、關係副詞 where/when/why、-ing 與 -ed 形容詞、複合名詞、名詞子句、So do I / Neither do I、動詞型態 V+O+to V、連接副詞 |
| 高級 | 條件句倒裝、虛主詞 it 與 there、同位語 that、省略與替代、分號冒號破折號、冠詞高階用法、比較的邏輯錯誤、名詞子句當主詞、資訊結構（end weight）、語域 |

格式和原本完全一樣：3 條重點、3 個例句、3 題即時測驗。重點寫的是**台灣人實際會錯的地方**，
不是文法書的定義 —— 例如 `-ing / -ed` 那一課直接點名「說 I am boring 是在說你這個人很無聊」，
複合名詞那一課點名 `a two-hours meeting`，連接詞那一課點名「因為…所以…只能留一個」。

### 字根字首：54 → 106 條

新增 26 個字根（`graph/gram`、`log/logue`、`chron`、`bio`、`geo`、`meter/metr`、`gen`、
`man/manu`、`ped/pod`、`corp`、`terr`、`aqua/hydro`、`lum/luc`、`flu/flux`、`rupt`、
`junct`、`sect`、`clud/clus`、`tend/tens`、`spir`、`sens/sent`、`voc/vok`、`nom/nym`、
`fid`、`jur/jus`、`ann/enn`）、14 個字首（`de-`、`non-`、`il-/ir-`、`en-/em-`、`fore-`、
`out-`、`uni-/mono-`、`bi-/du-`、`semi-`、`micro-/macro-`、`circum-/peri-`、`tele-`、
`syn-/sym-`、`counter-/contra-`）與 12 個字尾（`-ance/-ence`、`-ness`、`-ist`、`-ism`、
`-ate`、`-en`、`-al`、`-ic`、`-ary/-ory`、`-ee`、`-wise/-ward`、`-proof/-worthy`）。

### 擴充之後才會冒出來的問題：兩個正解

字根一多，「字根拆解」那一關就會出現**兩個選項都對**。兩種情況：

1. **同一個例字掛在兩個字根底下**。`manuscript` 本來就在 `scrib/script`，我又把它放進 `manu`。
   這是資料問題，換掉一個（改成 `manifest`）。`probe13.js` 現在會擋下這種重複。
2. **字根互相包含**。`geography` 裡有 `geo` 也有 `graph`，`jurisdiction` 裡有 `jur` 也有 `dict`，
   `biology` 裡有 `bio` 也有 `log`。這不是資料錯 —— 那些字真的同時含兩個字根，
   所以改的是**出題邏輯**：問「這個字裡的字根是什麼意思」時，排除字首也出現在題目字裡的干擾字根；
   問「哪個字用到這個字根」時，排除本身就含有正解字根的干擾字。全站有 11 個例字會觸發這條規則。

另外把新的 `cap / capit`（頭）整條換成 `ann / enn`（年）—— 既有的 `cap / cept`（拿、抓）
開頭一模一樣，連人看了都會混淆，那就不該收。

`probe13.js` 驗的是**合併之後**的結果：80 課不撞標題、答案索引都在範圍內、選項不重複、
106 條詞綴不重複、沒有例字掛兩個字根，而且照 `playRoot` 的實際邏輯跑一次，
確認每一題都湊得出三個乾淨的干擾項。

## 參考別人的課程架構補的四塊

看了 NativeCamp 的教材列表（51 種課程）之後，對照出四個真正的缺口。
**只參考「課程分成哪些類型」這種結構資訊，所有題目、對話、例句都是重寫的** ——
他們的教材內容有版權。

### 一、討論題目（16 題）

他們有三種課程都在做這件事（Five min Discussion、Daily Topics、Topic Talk），
而我們一個都沒有。這是最大的缺口：現有的模組都在練「聽得懂、看得懂、寫得出來」，
唯獨沒有練**講得出自己的看法**。題目一出來腦子空白，多半不是單字不夠，是沒想過。

所以每題給的不只是題目：

| 給什麼 | 為什麼 |
| --- | --- |
| 背景三句話 | 先有事實才有立場 |
| 五個引導問題 | 從自身經驗問起，不是一開始就要你下結論 —— 那是英語討論的順序 |
| 正反各三個論點 | 不是要你照抄，是讓你知道爭點在哪 |
| 四個表達立場的句型 | 英語討論的禮貌是**先接住再反駁**；直接說 That's wrong 不是直率，是失禮 |
| 六個關鍵字彙 | 可以直接排進複習，盒子用字自己的級別 |

還有一個**五分鐘計時器**。不是為了考你，是因為「講滿五分鐘」這個限制本身會逼出話來；
時間到只提示一次，不打斷。

### 二、職業別英語（8 包 112 字）

他們的 Occupational English 對應的那一塊。我們的職場對話一直是通用的，
沒有分行業：護理長照、餐飲、零售、飯店、倉儲物流、工廠產線、美容美髮、幼教托育。

**這幾包是手寫的，不走自動選字。** 試過用關鍵詞從單字庫切，結果是災難 ——
棧板、揀貨、交班、瀏海這種字通用單字庫裡本來就沒有，關鍵詞只會撈到近義詞
（「安全」撈到 refuge、「不良」撈到 delinquent、「發展」撈到 evolution）。
所以每個字連音標、例句、中譯與用法提醒一起寫，格式和原本手寫的那 12 包一樣。

裡面刻意收了教科書不教但現場天天講的字：廚房的 `fire table six`（六桌開始做）
與 `86`（賣完）、飯店的 `walk the guest`（超賣時轉到別家）、工廠的 `lockout`
（停機上鎖）與 `rework`（重工，和報廢差很多）、幼教的 `separation anxiety`。

### 三、用英文介紹台灣（2 包 28 字）

他們有 World Tour 與 47 Prefectures（介紹自己的地方），反過來做就是我們該有的角度。
重點不是單字，是**一句話解釋得清楚**，所以用法提醒寫的就是那一句：

- 夜市別只說 It's a market at night，要補 food stalls 與 opens after dark
- 臭豆腐先說 fermented 再說氣味，對方才不會被嚇到
- 戶籍沒有對應的西方制度，只能用「它決定了什麼」來解釋
- 健保先講覆蓋率、再給一個具體金額，對方立刻有感

### 四、開口練習（第 17 個遊戲）

十六個遊戲裡最接近口說的是「中翻英」，但它是用打字的 —— 打字時你有時間想、
可以改、可以回頭，開口沒有這些。用瀏覽器內建的 **Web Speech API**
（`SpeechRecognition`），和唸單字用的 `speechSynthesis` 是同一個路數。

三個設計上的決定：

1. **按了才收音，而且一次只聽一句**（`continuous = false`）。連續辨識會一直開著麥克風，
   那不是一個學習工具該做的事。
2. **隱私寫在畫面上，不是只寫在註解裡**：Chrome 的辨識會把音訊送到 Google 的伺服器，
   這一句就印在遊戲畫面下方。
3. **評分不用逐字相等**，那太嚴苛（辨識本來就會錯字）。改成「參考句的關鍵詞你講出了幾個」，
   而且忽略冠詞、介系詞、be 動詞這種聽不清楚也不影響意思的字。講到六成就算過。
   候選結果也不是一律取第一個，而是挑和參考句關鍵詞重疊最多的那一個。

不支援的瀏覽器（Firefox、Safari）**不會壞，也不會看到點不動的關卡** ——
整段註冊包在 `if(SPEAKOK)` 裡，`probe17.js` 會靜態檢查這件事。
情境會話頁也多一顆「開口說這一場」，把你那一方的台詞拿來練。

## 本機多使用者：一人一份學習紀錄

一台電腦兩個人輪流練，在 v18 之前練的是同一份紀錄 —— 熟記、複習盒子、連續天數、錯題本
全部混在一起，兩個人的進度都看不準。現在導覽列最下面多一個**使用者**頁，可以新增最多 12 個人。

### 做法：只改一行，其他模組全部不用動

進度原本存在一個 `localStorage` 鍵，現在拆成一人一個：

| 鍵 | 內容 |
| --- | --- |
| `eng-lab-users-v1` | 名冊：誰、PIN 雜湊、上次是誰、要不要每次先問 |
| `eng-lab-v1:<id>` | 那個人的整包進度（結構和原本的一模一樣） |
| `eng-lab-v1` | 舊的單人進度。第一次開啟時**複製**成第一個使用者（叫「我」），原鍵留著不動 |

關鍵是基底檔的 `KEY` 從 `const` 改成 `let`（`splice.py` 裡的一行替換），
**切換使用者就是「換 `KEY` 再 `load()` 一次」**。讀寫進度的程式一行都不必改，
所以複習、多益、單字包、新聞、討論這些既有模組自動就跟著分開了。

舊進度是複製不是搬走：萬一這一版有什麼沒想到的，`eng-lab-v1` 還原封不動在那裡。

### 踩到的那一個坑：換人時 `S` 要先清乾淨

基底的 `load()` 是「讀得到才蓋上去」：

```js
const raw = localStorage.getItem(KEY);
if(raw) S = Object.assign(blank(), JSON.parse(raw));
```

對原本的單人版沒問題（開機時 `S` 本來就是空的），但切到一個**還沒練過**的人會讀不到東西、
`S` 原封不動 —— 新使用者一進去就看到上一個人的 XP 與熟記，而且下一次 `save()`
會把別人的紀錄寫進他的鍵裡。所以覆寫的 `load()` 第一件事是 `S = blank()`。
`probe18.js` 有一項專門測這個。

### 什麼有分、什麼沒分

**分開的**：整包 `S` —— 熟記、複習盒子、錯題本、XP、連續天數、遊戲成績、閱讀與考試紀錄、
多益進度、每日一篇、配色與語音設定。

**共用的**：每日新聞、翻譯與線上圖片的三個快取。那是內容快取不是學習紀錄，
分開只會讓每個人各抓一次。

### PIN 擋得住什麼

每個人可以設一組四位數 PIN，**擋的是「別按到別人的」，不是資料保護**：
進度就明擺在同一台電腦的 `localStorage` 裡，沒有加密，四位數也只有一萬種。
存的是雜湊（加了 id 當鹽）只是不讓它一眼被看見。

所以刻意讓**匯出不需要 PIN** —— 一個只防誤按的東西沒有理由把資料鎖死到救不回來。
畫面上就是這樣寫的，不會讓人以為它是密碼。

### 什麼時候會先問「今天是誰在練」

- 目前這個人設了 PIN，而且這個分頁還沒解鎖過
- 或者不只一個使用者，而且開了使用者頁最下面的「每個分頁第一次開啟時先問」

解鎖的狀態記在 `sessionStorage`（綁分頁，關掉就沒了）。多頁版換一頁等於重開一次程式，
不這樣做的話每換一頁都要再輸入一次 PIN。選人畫面蓋著的時候**不讀也不寫**進度，
所以後面那一份 `S` 是空的：既不會露出上一個人的紀錄，也不會被空的蓋掉。

### 匯出與匯入

| 在哪裡 | 做什麼 |
| --- | --- |
| 進度頁「備份與還原」 | 目前這個人的進度，檔名帶名字 |
| 使用者頁 · 每個人的「匯出」／「匯入」 | 對**任何一個人**做，不必先切過去；匯入前一樣先列出「他現在 / 檔案裡 / 合併後」 |
| 使用者頁 ·「匯出全部使用者」／「還原全部使用者」 | 一包帶走全部。還原時**同名的合併、沒見過的新增**，這台有而檔案裡沒有的人不會被動到 |

合併走的是 v4 那一套規則（各取比較高的那個，不相加），所以同一個檔還原兩次結果一樣。
全部使用者的備份不帶 PIN —— 雜湊是用 id 加鹽的，換一台也對不起來。
兩種檔認得出彼此：把「全部使用者」的檔丟進單人的還原會被擋下並指路，反過來也是。

## 線上圖片：找「最相關」的那一張（預設開啟）

emoji 的天花板是 1,397 個圖，所以有一大半的字永遠不會有圖。要突破只能連外。
**v12.1 起預設開啟**（第一次進站會跳一次說明），進度頁最下面可以關掉；
關掉之後完全不連外，連已經抓到的網址也不再用。

第一版的做法是「抓英文維基那篇文章的首圖」，毛病很明顯：

| 字 | 首圖是什麼 |
| --- | --- |
| `blanket` | 羅特列克 1893 年的油畫《在床上》 |
| `stapler` | 一張叫 `2017 Zszywacz biurowy.jpg` 的圖（其實是對的，但無從判斷） |
| `program` `corner` `text` `web` | 維基頁是消歧義頁，一律空白 |

取樣 50 個多益名詞，首圖這條路只成立 11 個。所以改成三段式，
**每一段都比上一段貴，只有前一段交不出東西才往下走**：

| 段 | 做什麼 | 成本 |
| --- | --- | --- |
| **A** | 維基百科批次，不只拿首圖，拿**整篇文章用到的每一張圖**再逐一評分。`Stapler` 那篇有 `McGill Stapler.jpg`、`Black Stapler 2024.jpg`，評分後選出來的比首圖可靠得多 | 一次 25 個字（`prop=images` 一次只回 500 張圖，25 個字才不會被截斷），再加一次把檔名換成縮圖網址 |
| **B** | Wikidata 批次取 **P373**（那個概念在 Commons 的分類名）：`blanket→Blankets`、`invoice→Invoices`、`forklift→Forklifts`。這一步是**閘門** —— 分類名必須對得回這個字，對不回就代表這個概念在 Commons 上沒有自己的一區 | 一次 50 個 qid，順手把快取裡還沒查過類別的字一起帶上 |
| **C** | Commons 類別內搜尋 `incategory:"Blankets" blanket`，搜出來再評分。這一段把 `blanket`、`invoice`、`paycheck`、`curtain`、`bath` 補回來 | 一個字一次請求，**只有你正在看的那張卡片會排進來**，兩次之間至少隔 1.5 秒 |

### 評分：檔名看得出這張圖在拍這個字嗎

`wpScore` 是整個模組唯一的判斷力，判準就一句話。

| 條件 | 分 | 為什麼 |
| --- | --- | --- |
| 檔名沒提到這個字 | −30 | `Lautrec in bed 1893` 就是這樣被擋下的 |
| 提到，而且在開頭 | +50 | `Stapler.jpg` |
| 英文釋義裡的詞也出現（最多兩個） | +7 each | |
| `Blanket, Texas` 這種地名格式 | −34 | 德州真的有一個叫 Blanket 的小鎮 |
| 檔名帶年份 | −26 | 老文件、老畫作、歷史照片 |
| 館藏編號（`NARA - 514322`） | −20 | |
| `logo` `map` `portrait` `painting` `postcard` 等 60 個雜訊詞 | −15 each | 徽章、地圖、紀念碑、維基自己的介面圖示 |
| 多餘的專有名詞 | −10 each（最多 −30） | `Treasury Casino Brisbane` 的 Casino 與 Brisbane |
| 照片（jpeg）／圖解（png）／svg | +8／+2／−10 | svg 多半是圖示或地圖 |

門檻 20 分。兩個踩過的坑寫進 `probe11.js` 當回歸測試：
`ReceiptSwiss.jpg` 不拆駝峰會變成一個誰也對不上的 `receiptswiss`；
`PostcardMondayMorningInNewYorkCity1907.jpg` 的 `1907` 前面沒有單字邊界，
不把字母與數字拆開，年份那一條扣分根本不會觸發。

### 真正難的不是抓圖，是「這個字畫得出來嗎」

只擋非名詞還不夠。抽象名詞照樣會抓回**分數很高但完全沒用**的圖：

| 字 | 抓回來的 |
| --- | --- |
| `start` | 新加坡唐人街的起點 |
| `son` | 「我兒子的名字寫在培養皿上」 |
| `news` | 某份地方報紙的報頭 |
| `message` | 維基的一個介面圖示 |
| `honest` | 一枚叫 Honest John 的飛彈 |
| `deadline` | 一座叫 Deadline Falls 的瀑布 |

評分看的是檔名像不像那個字，這些檔名都像 —— 分不出來的是概念本身。
所以加一道**概念閘門**：看英文釋義有沒有點到一個實體類別。
單字庫的釋義是 WordNet 體例的，兩邊分得很開：

```
blanket  bedding that keeps a person warm in bed        → bedding   過
drawer   a boxlike container in a piece of furniture    → container 過
bedroom  a room used primarily for sleeping             → room      過
start    the beginning of anything                      → 沒有      擋
news     information about recent and important events  → 沒有      擋
habit    an established custom                          → 沒有      擋
```

實體類別的表就寫在 `lab-webpic.js` 的 `WPREAL`，照器物／容器／交通／家具／衣物／
場所／生物／食物／材料／身體／文書分段，要增刪直接改那裡。收錄判準是
**這個詞指得出一個拍得到的東西**，所以收 `room` 不收 `school`（school 的釋義滿地都是，
連 `homework` 都會沾到）、收 `house` 不收 `home`、收 `rung` 不收 `step`
（step 會把 `plan` 的 "a series of steps" 放進來）。

代價是誠實的：`ladder` 靠 rung 過關，`donkey` 因為單字庫給的釋義是「民主黨的象徵」
而過不了，`warranty`「a written assurance」也過不了。**寧可少幾個字沒圖，
也不要在卡片上放一張會記錯的圖** —— 和 emoji 表一開始就定下的取捨同一條。

### 排序是機器排的，最後一關給人

每個字留**三張候選**。卡片下面兩顆鈕：**「換一張」**走到下一個候選，
**✕** 永久隱藏（之後也不會再去抓）。走到最後一張時「換一張」會消失，
只留 ✕ —— 否則那顆鈕按下去其實是把圖清掉，等於在騙人。

### 這一版的數字

| | |
| --- | --- |
| 單字庫名詞 | 15,855 |
| 通過概念閘門（畫得出來） | 4,552（29%） |
| 其中沒有 emoji、要去網路上找的 | **4,031** |
| 初級 L1 實際會去找圖的字 | 216 / 2,266 |
| A 段命中率（取樣 150 個 L1 的字） | **77 個有圖（51%）**，其餘留下 qid 等你翻到那張卡片再深挖 |

`street→Tverskaya Street2`、`bedroom→Bedroom Mitcham`、`button→Shank buttons`、
`couch→Couch MET`、`cloth→Cloth 800`、`tower→Galata tower`、`machine→Bonsack machine`；
`blanket` 現在拿到的是 `Blanket 1.jpg`，一張真的格紋毛毯。

### 其他設計

| 設計 | 為什麼 |
| --- | --- |
| 清單也有縮圖 | 單字清單、多益 7000、單字包的列表都帶一張小圖，位置與寬度和 emoji 圖示一致，所以同一份清單對得整整齊齊 |
| 清單用 IntersectionObserver | 一頁 120 列，全部載入就是 120 次下載。捲到看得見的那幾列才載 |
| 清單**不會**觸發抓取 | 只用已經查到的結果。否則捲一下就是上百次請求（`probe11.js` 會檢查 `wpThumbs` 裡沒有 `wpQueue`） |
| 有圖時整張卡加高到 434px | 卡片本來寫死 290px，而 `.face` 是 flex column，圖片直接塞進去會被壓成六十幾 px，底下那條出處與按鈕整條被裁掉 |
| 查過就不再查 | 結果存在 `eng-lab-pic-v2`，**包含「查過但沒有合適的圖」**。存的是網址不是圖檔 |
| 快取寫不進去會先砍備選 | 候選網址不短，存滿一千個字大約半 MB。超出配額時每個字只留一張，再不行才整個倒掉 —— 「查過沒有圖」那些記錄最省空間也最值得留 |
| 抓失敗冷卻 30 秒 | 離線或被限流時，沒有冷卻的話每翻一張卡就會再打一次 |
| 三段共用一個 `fetch` | 所以「整個檔案裡只有一個 `fetch`、而且被開關擋著」這條檢查還是成立 |
| 看圖記憶不用線上圖片 | 那一關要能離線玩，而且拿一張還沒載完的圖當題目沒有意義 |
| 有 emoji 就不連外 | 線上圖片是拿來補洞的，不是拿來取代的 |

**代價講清楚**：開著的時候維基媒體會知道你查了哪個字、從哪個 IP 查。這一句就寫在開關旁邊，
第一次進站也會跳一次。圖片版權屬各自的作者，卡片下方有一條指回 Wikimedia Commons
檔案頁的「授權與出處」連結。

圖片快取用自己的 localStorage 鍵，**不會被進度備份檔帶著跑** ——
`probe11.js` 會檢查這一點，也會檢查整個檔案裡只有一個 `fetch`、而且被開關擋著。

## 情境會話：60 場

原本 24 場集中在生活與求職，多益的職場情境、社交閒聊與校園幾乎沒有。補了 36 場：

| 方向 | 場數 | 內容 |
| --- | --- | --- |
| 職場 | 12 | 報到超重、出差報帳、接電話留言、簡報後的提問、催延誤的貨、催逾期的款、報修設備、當面試官、協調上線、接待客戶、改期、請假交接 |
| 社交 | 8 | 茶水間閒聊、部門聚餐、開口約人、婉拒邀約、為疏失道歉、週一聊週末、送禮道謝、活動上認識新朋友 |
| 校園 | 8 | 教授 office hour、加簽與退選、小組分工、圖書館借還、找指導教授、研討會提問、申請延期、交換學生手續 |
| 旅行 | 8 | 入境海關、租車與保險、火車誤點改票、民宿溝通、行李遺失申報、國外掛急診、報名一日遊、買網卡換匯 |

格式和原本完全一樣：每場 12 句對話、5 張句型卡、5 個生字，三級分佈是 A2 11／B1 16／B2 9。
可以整段朗讀、遮住你那一方做角色扮演、把對話打散做排序題。

**句型卡不是文法規則，是「這句話什麼時候用」。** 例如簡報答不出來時的
`I do not want to guess. Let me check and come back to you.`，附註寫的是
「硬掰一次，之後你講什麼都會被打折」；催貨時的
`Is that a firm date or an estimate?`，附註寫的是「不追這一句，兩週後會再重來一次」。

`probe11.js` 會檢查**每個生字都真的出現在那場對話裡**（比對詞形，
`hold up` 對得到 `held everything up`），不然那張生字卡是憑空冒出來的。

## 例句：從 Tatoeba 完整匯出檔補進來的 8,036 句

原本有例句的字只有 4,953 個（189 手寫 ＋ 4,764 句取自 `data/cmn.txt`，那是 manythings 整理的
三萬兩千組英中對照）。缺口是靠 **Tatoeba 官方完整匯出檔**補的，不花錢，也沒有呼叫任何 API：

| 檔案 | 內容 |
| --- | --- |
| `eng_sentences.tsv` | 203 萬句英文 |
| `cmn_sentences.tsv` | 8.9 萬句中文 |
| `eng-cmn_links.tsv` | 7.3 萬組英中對照（是舊檔的 2.3 倍） |

```
mkdir -p data/tatoeba && cd data/tatoeba
for f in eng/eng_sentences cmn/cmn_sentences eng/eng-cmn_links; do
  curl -O "https://downloads.tatoeba.org/exports/per_language/$f.tsv.bz2"; done
bzip2 -dk *.bz2
cd .. && node mine-examples.mjs           # 挑句子 → examples-tatoeba.jsonl
node mine-examples.mjs --merge            # 併進 vocab-full.js（標記 es="t"）
node addons/vocab-into-base.js            # 寫回基底檔（會先備份成 .bak）
cd .. && python data/addons/splice.py && python data/addons/build-site.py
```

**挑句子不是隨便抓第一句。** Tatoeba 是使用者投稿的，長短難易都很雜，一句「例句」
如果比目標字還難就沒有教學價值。`mine-examples.mjs` 用一組分數挑：有中譯 +50、
長度九個字上下最好、句中每出現一個非常用字 −4、每個句中大寫的專有名詞 −6，
低於 −15 的直接不要（這樣剔掉了 146 筆，例如 `Let f be the canonical map.`）。
中文一律經 OpenCC 轉成台灣繁體，用的是 `build2.js` 同一套字典。

結果：

| | 之前 | 之後 |
| --- | --- | --- |
| 練習範圍有例句 | 4,624 | **12,660** / 13,096 |
| 其中附中譯 | 4,624 | 7,060 |
| 聽打・克漏字題池（L1／L2／L3） | 863／863／656 | 1,676／5,413／5,034 |
| 中翻英題池（L1／L2／L3） | 863／863／656 | 1,585／3,492／1,446 |

剩下 436 個字在 Tatoeba 裡找不到合格句子，多半是 `oct`、`nov`、`spokeswoman` 這類縮寫或罕用詞。
只有英文、沒有中譯的 5,600 句後來用內建翻譯補齊了（見下一節）。

例句版權屬 Tatoeba 貢獻者，CC-BY 2.0 FR，卡片上有標示來源。

## 內建翻譯（Chrome 的本機模型）

Chrome 138 起把翻譯模型做進瀏覽器（Translator API）。模型下載到本機之後**完全離線**：
不連外、不用金鑰、不花錢，你讀了什麼也不會送給任何人 —— 和這個專案用 Web Speech API
唸單字是同一個路數。第一次要下載模型（幾十 MB），瀏覽器規定必須由使用者點擊觸發，
所以進度頁最下面有一顆「啟用內建翻譯」，不會自己偷偷下載。

啟用之後：

- 分級閱讀、每日新聞、每日一篇的**每一段旁邊有「中譯」**，上方有「整篇中譯」
- 單字卡上沒有中譯的例句可以**當場翻**，翻過的存在 `eng-lab-mt-v1` 這個 localStorage 鍵，不進進度檔
- 模型輸出的是通用繁體，會再過一次 OpenCC 的台灣用詞表（`data/addons/tw-terms.json`，822 條），
  把「軟件、網絡、視頻、鼠標」換成「軟體、網路、影片、滑鼠」

沒有這個 API 的瀏覽器（Firefox、Safari、舊版 Chrome）不會壞，只是不顯示那些按鈕。

### 用它一次補完 5,600 句中譯

同一個模型也能批次跑。`tools/translate-examples.html` 讀 `examples-tatoeba.jsonl`，
把只有英文的句子全部翻一遍，再 POST 回 `data/examples-mt.jsonl`：

```
python data/mt-serve.py          # 開一個能收 POST 的小伺服器（只聽 127.0.0.1）
# 瀏覽器打開 http://localhost:8766/tools/translate-examples.html，按「開始」
cd data
node mine-examples.mjs --merge-mt examples-mt.jsonl   # 補中譯，標記 es="m"
node addons/vocab-into-base.js
cd .. && python data/addons/splice.py && python data/addons/build-site.py
```

實測 5,600 句約 50 秒（124 句/秒），全數通過驗證（要有中文、不能太長、不能原樣吐回）。
結果：**練習範圍裡 12,660 個有例句的字，現在每一個都有中譯**。

例句來源分三種，卡片上都標得出來：

| `es` | 數量 | 意思 |
| --- | --- | --- |
| （無） | 189 | 逐字手寫的釋義與例句 |
| `t` | 7,200 | 句子與中譯都來自 Tatoeba（人寫） |
| `m` | 5,600 | 句子來自 Tatoeba（人寫），中譯是瀏覽器內建模型翻的 |

**機器翻譯只當提示用。**「中翻英」那一關是看中文寫英文，參考答案必須是人寫的，
所以它只從 `es !== "m"` 的題目裡抽（L1 1,585／L2 3,492／L3 1,446 題）。
聽打與克漏字不受限，三級分別有 1,676／5,413／5,034 題。

### 還是想用 AI 產生的話

`data/gen-examples.mjs` 仍然可用（`--words pool-missing.txt` 可精準指定要補的字）。
以 Haiku 4.5 走 Batch API，八千字約 US$1.42。它的好處是例句會照「我們釋義裡的那個語意」
造，Tatoeba 只能保證句子裡有那個字。金鑰放 `data/.anthropic-key`（一行，不要提交）
或用 `ANTHROPIC_API_KEY`。

## 每日新聞怎麼運作

這是一個純前端頁面，瀏覽器不會讓它直接讀別人網站的內容（CORS），所以抓取一律經過
`r.jina.ai`，抓不到再退到 `allorigins` 與 `codetabs`。**代理服務會知道你抓了哪個網址**，
不想讓第三方知道就別按更新，改用「每日一篇」自己貼文章。

CNN 的 RSS 自 2023 年起就停止更新，所以 CNN 那三個來源是直接從版面頁撈當天的文章網址
（`edition.cnn.com/2026/08/28/...` 這種帶日期的網址），影音與圖輯頁會被濾掉。
BBC、NPR、Guardian、Sky 走正常 RSS。

抓回來的文章存在另一個 localStorage 鍵 `eng-lab-news-v1`，只留最近 5 天，
**不會**被進度備份檔帶著跑（進度檔只存你的作答與複習狀態）。

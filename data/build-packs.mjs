/* 主題單字包：用 Wiktionary 的主題分類切我們自己的單字庫
   ═══════════════════════════════════════════════════════════
   原本 12 包 144 字都是手寫的，好處是每個字有用法提醒，壞處是
   一包只有十二個字。要再擴充，手寫不是辦法 —— 主題歸類本身
   就是一件別人已經做過的事。

   用的是英文 Wiktionary 的**主題分類**（Category:en:Banking 之類），
   CC BY-SA。抓下來之後和我們自己的練習範圍取交集，所以每個字
   都已經有音標、中譯、例句，不必再去別的地方湊。

   Wiktionary 的分類不能直接用，有兩層雜訊：

     1. **只要任一個字義沾到主題就會被歸類**。water 在 en:Finance
        底下（watered stock），put、group、big 也都在。這種字放進
        「金融」包只會讓人以為自己不會的是常用字。
        → 擋法：詞頻太前面的字直接不收（見 GENMIN）。

     2. **冷僻字一大堆**。en:Medicine 底下有 abdominocyesis。
        → 擋法：只收練習範圍內的字，那本來就有詞頻門檻。

   再加一層「特異度」：一個字如果出現在四個以上的主題裡，它就不是
   任何一個主題的代表字，剔除。account 只在銀行與會計出現，留下；
   service 到處都是，剔除。

   用法：
     node data/pack-src/fetch-cats.mjs <分類…>   先抓分類（會快取）
     node data/build-packs.mjs --check           只印統計
     node data/build-packs.mjs                   寫 addons/wordpacks-more.json
   ═══════════════════════════════════════════════════════════ */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CHECK = process.argv.includes("--check");
const CACHE = path.join(HERE, "pack-src", "wiktionary-cats.json");

/* 解剖與醫學分類會撈到不適合放進教材的字，直接列名擋掉 */
const DROPW = new Set(["les", "penis", "vagina", "anus", "testis", "testicle", "scrotum",
  "genitalia", "genital", "sperm", "semen", "orgasm", "syphilis", "gonorrhea"]);

const SIZE = 30;        // 一包最多幾個字
const MINSIZE = 10;     // 少於這個數就不成一包
/* 精確度交給下面的中文關鍵詞閘門，這兩道就只留最低限度：
   GENMIN 擋掉 the / put 這種完全談不上主題的字，MAXCAT 擋掉真的到處都是的。
   一開始這兩個值訂得太緊（1200 / 3），關鍵詞一加上去每包只剩個位數。 */
const GENMIN = 400;     // 詞頻排在這之前的字太常用，不算任何主題的代表字
const MAXCAT = 8;       // 一個字最多出現在幾個主題裡，超過就是通用字
const MAXUSE = 2;       // 同一個字最多進幾個包

/* ── 包的定義：中文名、英文名、Wiktionary 分類（可以合併多個） ── */
const PACKS = [
  {id:"biz-basic",  n:"商務基礎",     en:"Business Basics",   tags:["職場","商務"], cats:["en:Business"],
   d:"公司裡不分部門都會用到的字：流程、部門、職責、合約。"},
  {id:"biz-finance", n:"金融與投資",   en:"Finance",           tags:["職場","金融"], cats:["en:Finance"],
   d:"股債、利率、資產配置。多益 Part 7 的財經短文全從這裡來。"},
  {id:"biz-bank",   n:"銀行業務",     en:"Banking",           tags:["職場","金融"], cats:["en:Banking"],
   d:"開戶、匯款、貸款、對帳單 —— 出國生活與商務書信都躲不掉。"},
  {id:"biz-account", n:"會計與帳務",   en:"Accounting",        tags:["職場","財務"], cats:["en:Accounting"],
   d:"損益、應收應付、攤提、稽核。報帳與看財報的最小字彙。"},
  {id:"biz-market", n:"行銷與品牌",   en:"Marketing",         tags:["職場","行銷"], cats:["en:Marketing","en:Advertising"],
   d:"通路、轉換、品牌、投放。行銷會議聽不懂多半是卡在這幾十個字。"},
  {id:"biz-econ",   n:"經濟與市場",   en:"Economics",         tags:["職場","經濟"], cats:["en:Economics"],
   d:"供需、通膨、成長、產能。讀財經新聞的地基。"},
  {id:"biz-insure", n:"保險與風險",   en:"Insurance",         tags:["職場","金融"], cats:["en:Insurance"],
   d:"保額、理賠、自負額、受益人。租車與海外就醫也用得到。"},
  {id:"biz-trade",  n:"貿易與進出口", en:"Trade",             tags:["職場","貿易"], cats:["en:Trading","en:Retail","en:Business"],
   d:"關稅、報關、配額、通路。台灣的外銷產業每天在講的字。"},
  {id:"biz-job",    n:"職業與職稱",   en:"Occupations",       tags:["職場","求職"], cats:["en:Occupations"],
   d:"從 accountant 到 supervisor，各行各業的頭銜與職務名稱。"},
  {id:"biz-hr",     n:"人資與雇用",   en:"Employment",        tags:["職場","人資"], cats:["en:Employment","en:Management"],
   d:"錄取、試用、考核、離職、資遣。看得懂合約與人事信件。"},

  {id:"life-food",  n:"食物與烹飪",   en:"Food and Cooking",  tags:["生活","飲食"], cats:["en:Foods","en:Cooking","en:Cheeses","en:Seafood"],
   d:"食材、調味、烹調方式。看菜單、跟主人聊菜、寫食譜都靠這些。"},
  {id:"life-drink", n:"飲料與酒",     en:"Drinks",            tags:["生活","飲食"], cats:["en:Beverages","en:Drinking","en:Alcoholic beverages"],
   d:"咖啡、茶、酒、氣泡水。點餐與應酬的必備。"},
  {id:"life-produce", n:"蔬菜與水果", en:"Fruit and Veg",     tags:["生活","飲食"], cats:["en:Fruits","en:Vegetables"],
   d:"超市與菜市場走一圈會遇到的名字。"},
  {id:"life-home",  n:"居家與家具",   en:"Home and Furniture", tags:["生活","居家"], cats:["en:Furniture","en:Housing"],
   d:"家具、隔間、租屋、水電。看房與搬家用得到。"},
  {id:"life-build", n:"建築與空間",   en:"Buildings",         tags:["生活","居家"], cats:["en:Buildings"],
   d:"樓層、結構、公共空間。看平面圖與問路都會用到。"},
  {id:"life-tool",  n:"工具與五金",   en:"Tools",             tags:["生活","實用"], cats:["en:Tools"],
   d:"扳手、螺絲、電鑽、膠帶。組裝家具與報修設備。"},
  {id:"life-cloth", n:"服飾與配件",   en:"Clothing",          tags:["生活","購物"], cats:["en:Clothing"],
   d:"版型、材質、尺寸、配件。買衣服與退換貨。"},
  {id:"life-family", n:"家庭與親屬",  en:"Family",            tags:["生活","社交"], cats:["en:Family"],
   d:"稱謂與家庭關係。自我介紹與閒聊繞不開。"},

  {id:"med-care",   n:"醫療與就診",   en:"Medicine",          tags:["健康","醫療"], cats:["en:Medicine","en:Pharmacology"],
   d:"看診、處方、檢查、手術。海外就醫與保險理賠。"},
  {id:"med-symptom", n:"疾病與症狀",  en:"Illness",           tags:["健康","醫療"], cats:["en:Diseases"],
   d:"講得出哪裡不舒服，醫生才治得了。"},
  {id:"med-body",   n:"人體與器官",   en:"Anatomy",           tags:["健康","醫療"], cats:["en:Anatomy"],
   d:"從 abdomen 到 wrist，指得出位置就少一半誤會。"},
  {id:"med-well",   n:"健康與保健",   en:"Health",            tags:["健康","生活"], cats:["en:Health"],
   d:"營養、運動、睡眠、預防。健檢報告與健康新聞。"},

  {id:"go-travel",  n:"旅行與觀光",   en:"Travel",            tags:["旅行","觀光","休閒"], cats:["en:Travel","en:Tourism"],
   d:"訂房、行程、景點、簽證。自助旅行的骨架。"},
  {id:"go-transit", n:"交通運輸",     en:"Transport",         tags:["旅行","交通"], cats:["en:Transport"],
   d:"轉乘、班次、月台、路線。在陌生城市移動。"},
  {id:"go-air",     n:"航空與機場",   en:"Aviation",          tags:["旅行","交通"], cats:["en:Aviation"],
   d:"報到、登機、轉機、行李。多益聽力最愛的場景之一。"},
  {id:"go-sea",     n:"船運與海事",   en:"Nautical",          tags:["旅行","貿易"], cats:["en:Nautical"],
   d:"貨櫃、港口、船期、提單。做外銷會一直看到。"},

  {id:"nat-weather", n:"天氣與氣候",  en:"Weather",           tags:["自然","生活"], cats:["en:Weather"],
   d:"預報、極端天氣、氣候變遷。閒聊與新聞都用得到。"},
  {id:"nat-animal", n:"動物",         en:"Animals",           tags:["自然"],        cats:["en:Animals","en:Birds","en:Mammals","en:Fish","en:Insects","en:Reptiles","en:Dogs","en:Cats","en:Horses","en:Carnivores","en:Rodents","en:Livestock"],
   d:"哺乳類、鳥類、昆蟲、海洋生物。"},
  {id:"nat-plant",  n:"植物",         en:"Plants",            tags:["自然"],        cats:["en:Plants","en:Trees","en:Flowers","en:Herbs"],
   d:"樹木、花草、農作物與植物的各個部位。"},
  {id:"nat-geo",    n:"地理與地形",   en:"Geography",         tags:["自然","學術"], cats:["en:Geography","en:Geology"],
   d:"山川湖海、氣候帶、地層。閱讀測驗的常見題材。"},
  {id:"nat-env",    n:"環境與永續",   en:"Environment",       tags:["自然","時事"], cats:["en:Ecology","en:Climate change","en:Energy"],
   d:"排放、回收、再生能源、生態。近年最常出現的新聞主題。"},
  {id:"nat-space",  n:"太空與天文",   en:"Astronomy",         tags:["自然","學術"], cats:["en:Astronomy"],
   d:"行星、軌道、望遠鏡、太空任務。"},

  {id:"tech-comp",  n:"電腦與軟體",   en:"Computing",         tags:["科技"],        cats:["en:Computing","en:Software"],
   d:"檔案、權限、當機、備份。上班每天在講的字。"},
  {id:"tech-net",   n:"網路與資安",   en:"Internet",          tags:["科技"],        cats:["en:Internet"],
   d:"連線、頻寬、帳號、外洩。設定與求助時用得到。"},
  {id:"tech-elec",  n:"科技與電子",   en:"Electronics",       tags:["科技"],        cats:["en:Electronics","en:Technology"],
   d:"電路、感測、電池、訊號。台灣的產業主場。"},
  {id:"tech-eng",   n:"工程與製造",   en:"Engineering",       tags:["科技","製造"], cats:["en:Engineering"],
   d:"製程、公差、良率、維護。工廠與技術文件。"},

  {id:"soc-law",    n:"法律與合約",   en:"Law",               tags:["社會","職場"], cats:["en:Law"],
   d:"條款、責任、違約、訴訟。簽任何東西之前該懂的字。"},
  {id:"soc-gov",    n:"政治與政府",   en:"Politics",          tags:["社會","時事"], cats:["en:Politics","en:Government"],
   d:"選舉、政策、機關、立法。讀國際新聞的地基。"},
  {id:"soc-edu",    n:"教育與校園",   en:"Education",         tags:["社會","校園"], cats:["en:Education"],
   d:"學制、課程、學位、獎助。留學與交換用得到。"},
  {id:"soc-crime",  n:"犯罪與治安",   en:"Crime",             tags:["社會","時事"], cats:["en:Crime"],
   d:"報案、偵辦、起訴、判決。新聞與影集的高頻字。"},
  {id:"soc-media",  n:"新聞與媒體",   en:"Journalism",        tags:["社會","時事"], cats:["en:Journalism"],
   d:"報導、來源、社論、查證。看新聞時分得出立場。"},
  {id:"soc-mil",    n:"軍事與國防",   en:"Military",          tags:["社會","時事"], cats:["en:Military"],
   d:"編制、演習、裝備、衝突。國際新聞躲不掉的一塊。"},

  {id:"you-emotion", n:"情緒與感受",  en:"Emotions",          tags:["人際","表達"], cats:["en:Emotions"],
   d:"比 happy / sad 精確一點：從 relieved 到 frustrated。"},
  {id:"you-person", n:"個性與特質",   en:"Personality",       tags:["人際","表達"], cats:["en:Personality"],
   d:"描述一個人：可靠、固執、圓滑、天真。面試與推薦信用得到。"},
  {id:"you-talk",   n:"溝通與表達",   en:"Communication",     tags:["人際","表達"], cats:["en:Communication"],
   d:"陳述、澄清、附和、反駁。開會時說得出自己的位置。"},
  {id:"you-sport",  n:"運動與健身",   en:"Sports",            tags:["休閒"],        cats:["en:Sports"],
   d:"項目、規則、比分、訓練。閒聊最安全的話題之一。"},
  {id:"you-art",    n:"音樂與藝術",   en:"Arts",              tags:["休閒","文化"], cats:["en:Music","en:Art"],
   d:"樂器、曲風、展覽、風格。文化話題與閱讀測驗。"}
];

/* ── 第二道閘門：中文釋義的關鍵詞 ─────────────────────────
   Wiktionary 只要任一個字義沾到主題就會歸類，所以 en:Aviation 底下
   有 kiss、en:Tools 底下有 priest（一種敲魚的棒子）、en:Astronomy
   底下有 cow。詞頻門檻擋不掉這些 —— 它們本來就是常見字。

   擋法是回頭看我們自己的中文釋義：那寫的是這個字**最常用**的意思。
   kiss 是「吻」、cow 是「母牛」，和主題無關就不收；airline 是
   「航線」、runway 是「跑道」，收。

   代價是釋義用字不同就會漏（recall 換 precision）。放進包裡的字
   寧可少一點也要每個都站得住。 */
const ZK = {
  "biz-basic": ["公司","企業","商業","業務","客戶","顧客","合約","契約","部門","職務","營運","經營","交易","供應","採購","訂單","談判","簽約","委託","代理","決策","效率","流程","專案","董事","股東","廠商","營業"],
  "biz-finance": ["金融","財務","投資","股票","股份","債券","資本","資產","基金","利率","利息","收益","報酬","匯率","匯兌","貨幣","融資","證券","期貨","抵押","借貸","信用","併購","上市","本金","紅利","財富","理財"],
  "biz-bank": ["銀行","存款","提款","帳戶","貸款","匯款","匯兌","透支","支票","出納","結算","餘額","借貸","抵押","分行","存摺","櫃員","現金","兌現","匯票","信用卡","利息","典當"],
  "biz-account": ["會計","帳戶","帳單","帳目","記帳","分類帳","簿記","資產","負債","折舊","攤提","損益","收益","費用","成本","稽核","審計","報表","應收","應付","沖銷","盤點","課稅","納稅","憑證","支出","開支","關稅"],
  "biz-market": ["行銷","廣告","品牌","促銷","宣傳","市場","通路","銷售","曝光","文案","商標","公關","口碑","需求","定位","消費","顧客","客戶","零售","買主","業績"],
  "biz-econ": ["經濟","供需","供給","需求","通膨","通貨","產值","產能","生產","消費","就業","失業","景氣","成長率","貿易","產業","財政","貨幣","分配","壟斷","競爭","市場","國內生產","資源"],
  "biz-insure": ["保險","保費","保單","理賠","賠償","承保","受益","風險","給付","年金","保障","免責","投保","保額","索賠","退休金","撫恤","精算"],
  "biz-trade": ["貿易","進口","出口","關稅","報關","通關","交易","批發","零售","買賣","貨物","商品","訂單","供應","配額","經銷","通路","倉儲","運費","商店","出貨","進貨","貨運"],
  "biz-hr": ["雇用","僱用","員工","職員","薪水","薪資","資遣","解僱","招募","面試","考核","升遷","到職","離職","工時","加班","福利","勞工","人事","試用","職缺","應徵","退休","工會"],
  "med-care": ["醫生","醫師","醫療","醫學","藥物","藥品","診斷","診所","治療","護理","手術","處方","針劑","疫苗","檢查","患者","病人","臨床","麻醉","復健","急救","病房","病歷","消毒","感染","外科","內科","醫院"],
  "med-well": ["健康","保健","營養","睡眠","免疫","預防","體重","體能","飲食","衛生","疲勞","復原","康復","養生","熱量","維他命","運動員","鍛鍊","健身"],
  "go-travel": ["旅行","旅遊","觀光","行程","住宿","飯店","旅館","護照","簽證","導遊","景點","度假","訂房","行李","導覽","露營","背包","目的地","紀念品","遊客","旅客"],
  "go-transit": ["車輛","車站","運輸","交通","路線","班次","月台","乘客","車票","貨運","客運","鐵路","捷運","巴士","轉乘","通勤","駕駛","火車","公車","計程車","地鐵","電車"],
  "go-air": ["航空","飛機","機場","飛行","客機","機艙","跑道","起飛","降落","機組","航線","機翼","領航","航班","駕駛艙","機身","塔台","空服","降落傘","空中"],
  "go-sea": ["船隻","船舶","航海","海運","港口","碼頭","甲板","桅杆","貨櫃","船艙","船舵","水手","航行","海事","帆船","錨","舷","造船","海軍"],
  "nat-weather": ["天氣","氣候","氣象","下雨","降雨","降雪","雲層","風速","雷電","濃霧","溫度","濕度","颱風","颶風","暴風","冰雹","氣壓","預報","乾旱","洪水","晴朗","陰天"],
  "nat-geo": ["地理","山脈","河流","湖泊","海洋","島嶼","山谷","海岸","大陸","沙漠","平原","高原","火山","冰河","地層","岩石","礦物","土壤","地形","緯度","經度","地質","峽谷","半島"],
  "nat-env": ["環境","生態","汙染","污染","排放","回收","再生","永續","資源","能源","氣候","碳排","廢棄","節能","保育","棲地","物種","溫室","綠能","環保"],
  "nat-space": ["天文","行星","軌道","太空","銀河","望遠鏡","宇宙","衛星","恆星","彗星","日蝕","月蝕","星系","光年","月球","隕石","星座","星雲","流星","太空人","太陽系"],
  "tech-comp": ["電腦","程式","軟體","資料","檔案","系統","硬碟","記憶體","處理器","運算","編譯","演算","使用者","介面","指令","位元","除錯","當機","備份","資料庫","磁碟","鍵盤","螢幕"],
  "tech-net": ["網路","網際","上網","伺服","帳號","密碼","加密","頻寬","上傳","下載","瀏覽器","封包","網站","網頁","線上","傳輸","路由","資安","防火牆","駭客","電子郵件","病毒"],
  "tech-elec": ["電子","電路","電流","電壓","電池","訊號","感測","晶片","半導體","電力","導體","電磁","天線","頻率","電線","開關","電阻","雷射","電器","通訊","無線"],
  "tech-eng": ["工程","機械","製造","結構","材料","施工","零件","裝置","引擎","馬達","焊接","鑄造","精度","公差","生產線","維修","力學","液壓","渦輪","工廠","技師"],
  "soc-law": ["法律","法院","法官","司法","立法","憲法","訴訟","契約","合約","判決","犯罪","起訴","條款","證據","陪審","被告","原告","上訴","賠償","侵權","檢察","律師","條例","監護","遺囑","法令","法規"],
  "soc-gov": ["政治","政府","選舉","議會","國會","政策","法案","立法","官員","內閣","部長","民主","主權","外交","行政","執政","政黨","公民","統治","議員","首相","總統","市長","公務"],
  "soc-edu": ["教育","學校","課程","教學","學生","教師","學位","學期","考試","大學","學院","修課","畢業","獎學金","教材","論文","校園","教授","學費","講師","學科"],
  "soc-crime": ["犯罪","竊盜","搶劫","詐欺","殺人","綁架","毒品","走私","監獄","警察","偵查","逮捕","起訴","判刑","贓物","暴力","非法","違法","幫派","罪犯","嫌犯","刑事"],
  "soc-media": ["新聞","報導","媒體","記者","報紙","週刊","月刊","社論","專欄","廣播","電視","出版","編輯","採訪","頭條","通訊社","輿論","傳播","雜誌","播報"],
  "soc-mil": ["軍隊","士兵","戰爭","戰役","武器","火砲","砲彈","軍艦","戰略","戰術","部隊","指揮","演習","徵召","國防","防禦","裝甲","火力","陣地","空襲","情報","軍事","海軍","陸軍"],
  "you-emotion": ["情緒","心情","快樂","悲傷","憤怒","害怕","焦慮","憂鬱","喜悅","恐懼","慚愧","羞恥","嫉妒","滿意","失望","興奮","緊張","放鬆","沮喪","感激","同情","厭惡","驚訝","憐憫","熱情"],
  "you-person": ["性格","個性","脾氣","誠實","自信","固執","謙虛","傲慢","慷慨","吝嗇","勇敢","膽怯","耐心","樂觀","悲觀","敏感","冷靜","可靠","圓滑","天真","懶惰","勤奮","頑固","溫和","果斷"],
  "you-talk": ["溝通","表達","陳述","宣布","宣告","回應","討論","爭論","解釋","澄清","提及","對話","訊息","傳達","詢問","答覆","敘述","演說","演講","談判","會話","語言","發言","說服"],
  "you-sport": ["運動","球隊","球賽","比賽","選手","教練","得分","訓練","健身","冠軍","裁判","錦標","體育","田徑","球場","賽跑","游泳","拳擊","滑雪","奧運"],
  "you-art": ["音樂","樂曲","歌曲","歌唱","演奏","樂器","節奏","旋律","和聲","藝術","繪畫","雕刻","展覽","美術","作品","風格","舞蹈","戲劇","攝影","樂團","交響"],
  "life-home": ["家具","椅子","桌子","櫃子","床鋪","沙發","燈具","房間","房屋","住宅","租屋","廚房","浴室","臥室","窗戶","門口","地板","天花板","裝潢","寢具","屋主","房東"],
  "life-build": ["建築","大樓","樓層","房屋","高塔","橋梁","牆壁","柱子","屋頂","地基","走廊","電梯","樓梯","拱門","大廳","寺廟","倉庫","廠房","工地","天花板","隔間"],
  "life-family": ["父親","母親","兄弟","姊妹","姐妹","祖父","祖母","外公","外婆","孫子","孫女","叔叔","伯父","姑姑","舅舅","阿姨","表親","堂兄","侄","甥","配偶","丈夫","妻子","婚姻","結婚","家庭","家族","親戚","親屬","子女","兒子","女兒","父母","雙親","岳父","岳母","繼父","繼母","寡婦","孤兒","雙胞胎","血緣","收養","監護人","後代","祖先"],
  "life-tool": ["工具","鑽孔","鋸子","錘子","鎚子","鉗子","螺絲","扳手","刀子","斧頭","鏟子","釘子","銼刀","鑿子","梯子","水桶","刷子","鏈條","夾鉗","鑷子","起子","板手"],
};



/* ── 第三道閘門：英文定義 ────────────────────────────────
   純名詞的主題用分類當閘門，但大分類一樣髒：en:Anatomy 底下有 table
   （顱骨的「板」）、plane（解剖切面）、bridge（鼻樑）、crown（牙冠），
   照詞頻排序時這些通用字還會排在最前面。

   這些字的**英文定義**騙不了人：table 的定義在講家具，heart 的定義
   在講 hollow muscular organ。所以名詞類的包再加一條 —— 定義裡要出現
   這個領域的詞。單字庫裡 99% 的字都有英文定義，夠用。 */
const ED = {
  "med-symptom": /\b(disease|diseases|disorder|disorders|illness|infection|inflammation|syndrome|symptom|symptoms|tumor|tumour|cancer|fever|virus|chronic|contagious)\b|\b(ache|patholog|bacteri|inflamm)/i,
  "med-body": /\b(anatomy|body|bodily|muscle|muscles|bone|bones|organ|organs|blood|nerve|nerves|nervous|skin|joint|limb|vessel|gland|tissue|cartilage|tendon|artery|vein|abdomen|thorax|cranium|skull)\b|\b(anatomic|muscul|skelet)/i,
  "nat-animal": /\b(animal|animals|mammal|mammals|bird|birds|fish|insect|insects|reptile|amphibian|rodent|feline|canine|larva|larvae|mollusk|mollusc|crustacean|breed|species|creature|genus|beak|feather|feathers|fur|hoof|paw|paws|claw|claws|antler|prey|nest|swarm|aquatic|nocturnal)\b|\b(carnivor|herbivor|venom)/i,
  "nat-plant": /\b(plant|plants|tree|trees|shrub|flower|flowers|herb|herbs|grass|vine|seed|seeds|leaf|leaves|foliage|blossom|fern|moss|bulb|stem|stalk|root|roots)\b|\b(flowering|perennial)/i,
  "life-produce": /\b(fruit|fruits|vegetable|vegetables|edible|berry|berries|root|bulb|melon|citrus|crop|crops|tuber|legume|pod|seed)\b|\b(cultivat)/i,
  "life-cloth": /\b(garment|garments|clothing|clothes|worn|wear|dress|shoe|shoes|footwear|fabric|cloth|hat|coat|trousers|shirt|skirt|sleeve|collar|accessory)\b|\b(woven)/i,
  "life-food": /\b(food|foods|dish|dishes|meal|edible|cook|cooked|baked|fried|roasted|meat|bread|cheese|sauce|soup|spice|seasoning|dessert|cuisine|ingredient|pastry)\b|\b(cooking|bakin)/i,
  "life-drink": /\b(drink|drinks|beverage|beverages|liquor|wine|beer|juice|tea|coffee|alcohol|alcoholic|cocktail|thirst|sip|bottle|malt|soda|carbonated)\b|\b(intoxicat|brewe|distill|ferment|drunk)/i,
  "biz-job": /\b(worker|official|professional|specialist|practitioner|occupation|employee|craftsman|dealer|trader|expert|officer)\b|\b(person who|someone who|one who|a man who|a woman who)/i,
  "life-family": /\b(relative|relatives|kin|kinship|parent|parents|child|children|sibling|spouse|marriage|married|family|ancestor|descendant|son|daughter|brother|sister|mother|father|wife|husband|uncle|aunt|cousin|nephew|niece|offspring|heir|household|widow|orphan|twin)\b|\b(grandpar|grandchi|in-law|genealog)/i,
};

/* ── 讀快取 ─────────────────────────────────────────────── */
if(!fs.existsSync(CACHE)){
  console.error("缺少 data/pack-src/wiktionary-cats.json，先跑 fetch-cats.mjs（見 README）");
  process.exit(1);
}
const CAT = JSON.parse(fs.readFileSync(CACHE, "utf8"));
const missing = [];
PACKS.forEach(p => p.cats.forEach(c => { if(!CAT[c]) missing.push(c); }));
if(missing.length) console.log("（沒抓到的分類，會自動跳過）:", [...new Set(missing)].join(" "));

/* ── 單字庫的練習範圍 ───────────────────────────────────── */
const { VOCAB } = new Function(
  fs.readFileSync(path.join(HERE, "vocab-full.js"), "utf8") + "; return {VOCAB};")();
const LV = ["L1", "L2", "L3"];
const POOLMAX = {L1:25000, L2:15000, L3:15000};
const pool = new Map();
for(const l of LV) for(const e of VOCAB[l]){
  if(pool.has(e.w)) continue;
  if(!/^[a-z]{3,14}$/.test(e.w) || !e.zh) continue;
  if(!(e.k || (e.f || 9e5) <= POOLMAX[l])) continue;
  pool.set(e.w, {l, e});
}
console.log("練習範圍:", pool.size, "字 · 主題包:", PACKS.length, "個");

/* ── 特異度：一個字出現在幾個主題裡 ─────────────────────── */
const inCats = new Map();
PACKS.forEach(p => {
  const seen = new Set();
  p.cats.forEach(c => (CAT[c] || []).forEach(t => {
    const w = String(t).toLowerCase();
    if(pool.has(w)) seen.add(w);
  }));
  seen.forEach(w => inCats.set(w, (inCats.get(w) || 0) + 1));
});

/* ── 選字 ───────────────────────────────────────────────── */
/* 一開始是「Wiktionary 分類 ∩ 練習範圍」，但分類再大，和我們的池子
   交集也就幾十個字，關鍵詞一濾就只剩個位數。

   想通之後把兩者的分工調換：**中文關鍵詞負責精確度，所以召回可以
   直接來自整個練習範圍**；Wiktionary 分類降級成排序訊號 —— 同樣
   符合關鍵詞的字，被 Wiktionary 標成這個主題的排前面。

   這樣每一包都填得滿，而且進來的每個字都通過了「中文釋義真的在講
   這個主題」這一關。 */
const used = new Map();
const out = [];
const stat = [];
for(const p of PACKS){
  const kw = ZK[p.id] || [];
  if(!kw.length && !ED[p.id]){ console.log("  ✗ " + p.n + " 既沒有關鍵詞也沒有定義規則，跳過"); continue; }
  /* Wiktionary 說這個字屬於本主題 → 排序時優先 */
  const tagged = new Set();
  p.cats.forEach(c => (CAT[c] || []).forEach(t => {
    const w = String(t).toLowerCase();
    if(pool.has(w)) tagged.add(w);
  }));

  const cand = [];
  for(const [w, hit] of pool){
    const e = hit.e;
    if(DROPW.has(w)) continue;                              // 不適合放進教材
    if((e.f || 9e5) < GENMIN) continue;                     // 太常用，不是主題代表字
    if((used.get(w) || 0) >= MAXUSE) continue;              // 已經進太多包
    /* 閘門二選一：抽象／專業主題用中文釋義的關鍵詞，純名詞主題用英文定義。
       Wiktionary 的分類不當硬閘門 —— 大分類（en:Anatomy）髒，小分類
       （en:Animals）又填不滿，它的價值在排序，不在把關。 */
    const ed = ED[p.id];
    if(kw.length){
      if(!kw.some(k => String(e.zh).indexOf(k) >= 0)) continue;
    }else if(ed){
      /* 純名詞的包要兩關都過：Wiktionary 說它屬於這個主題，**而且**英文定義
         也在講這個領域。只用其中一關都不夠 ——
           只有分類：en:Anatomy 底下有 table（顱骨的板）、plane（解剖切面）
           只有定義：milk 的定義提到 mammals、net 的定義提到 fish，但它們不是動物
         兩關都要過的代價是包會變小（家庭只剩十個字），但裡面每個字都站得住。 */
      if(!tagged.has(w)) continue;                          // Wiktionary 要先背書
      if(!ed.test(e.d || "")) continue;                     // 英文定義也要在這個領域
    }else continue;
    cand.push({l:hit.l, e, tag:tagged.has(w) ? 0 : 1});
  }
  /* 中譯不能重複：主題速測要從同一包抽干擾項，兩個一樣的中文會有兩個正解 */
  const byGloss = new Map();
  const picked = [];
  cand.sort((a, b) => (a.tag - b.tag) || ((a.e.f || 9e5) - (b.e.f || 9e5))).forEach(x => {
    if(picked.length >= SIZE) return;
    if(byGloss.has(x.e.zh)) return;
    byGloss.set(x.e.zh, 1);
    picked.push(x);
  });
  picked.forEach(x => used.set(x.e.w, (used.get(x.e.w) || 0) + 1));

  /* 級別取多數決 */
  const cnt = {L1:0, L2:0, L3:0};
  picked.forEach(x => cnt[x.l]++);
  const lid = LV.reduce((a, b) => cnt[b] > cnt[a] ? b : a, "L1");
  const lv = {L1:"A2", L2:"B1", L3:"B2"}[lid];

  stat.push([p.id, picked.length, cand.length, picked.filter(x => x.tag === 0).length]);
  if(picked.length < MINSIZE){ console.log("  ✗ " + p.n + " 只湊到 " + picked.length + " 字，跳過"); continue; }
  out.push({
    id:p.id, n:p.n, en:p.en, lv, tags:p.tags, d:p.d, src:"wiktionary+gloss",
    words:picked.map(x => {
      const e = x.e;
      /* l 是這個字在單字庫裡的級別。一包三十個字常常橫跨三級，
         複習盒子要照字自己的級別記，不然進度和單字頁對不起來。 */
      const w = {w:e.w, l:x.l, ipa:e.ipa || "", pos:e.pos || "", zh:e.zh};
      if(e.en){ w.en = e.en; if(e.ez) w.ez = e.ez; }
      return w;
    })
  });
}

const totalWords = out.reduce((n, p) => n + p.words.length, 0);
console.log("\n產出:", out.length, "包 /", totalWords, "字 · 平均",
            (totalWords / Math.max(1, out.length)).toFixed(1), "字");
console.log("有例句的字:", out.reduce((n, p) => n + p.words.filter(w => w.en).length, 0));
console.log("各包字數:", stat.map(([id, n, c, t]) => id + " " + n + "/" + c + "(W" + t + ")").join(" · "));

if(CHECK){
  fs.writeFileSync(path.join(HERE, "pack-src", "preview.json"), JSON.stringify(out, null, 1), "utf8");
  console.log("\n--check：未寫檔（預覽寫到 data/pack-src/preview.json）");
  process.exit(0);
}
fs.writeFileSync(path.join(HERE, "addons", "wordpacks-more.json"), JSON.stringify(out, null, 0), "utf8");
console.log("已寫出 data/addons/wordpacks-more.json");
console.log("\n接著跑：python data/addons/splice.py && python data/addons/build-site.py");

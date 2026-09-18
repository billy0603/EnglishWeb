/* 單字圖示：把具體的字配上一個 emoji
   ═══════════════════════════════════════════════════════════
   為什麼是 emoji 而不是圖片：這個專案的單檔版要能離線雙擊就開，
   打包圖片會讓 6.7 MB 變成幾十 MB，連外抓圖又會讓別人知道你查了
   哪個字。emoji 是 0 KB、系統本來就有、任何瀏覽器都畫得出來。

   代價是只有**具體**的字有圖。efficiency、comply、allocate 這種
   本來就畫不出來，硬配一個圖示只會誤導，所以寧可留白。

   兩個來源：
     1. CLDR 的 emoji 官方名稱（annotations.json）剛好就是那個字
        —— 🏥 的名稱是 "hospital"、🪟 是 "window"，自動對得上。
     2. 下面那張手挑的表 —— 多益的辦公室字彙幾乎都要靠這張表，
        因為 📦 的官方名稱是 "package" 沒錯，但 🧾 叫 "receipt"、
        🛗 叫 "elevator"、📧 叫 "e-mail"（帶連字號，自動比對會漏）。

   刻意不做的：用 CLDR 的關鍵字（default 欄位）寬鬆比對。那樣能配到
   兩千多個字，但會出現 🍳easy（來自 over easy）、🟰answer、😥time
   這種硬湊的 —— 錯的圖示比沒有圖示更糟。

   用法：
     node data/build-emoji.mjs           產出 addons/wordpics.json
     node data/build-emoji.mjs --check   只印統計，不寫檔
   ═══════════════════════════════════════════════════════════ */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CHECK = process.argv.includes("--check");
const ANN = path.join(HERE, "pic-src", "annotations.json");

/* ── 手挑的對照表 ────────────────────────────────────────
   規則：這個 emoji 要畫得出這個字的**主要**意思。
   畫得出次要意思的不收（bank 收 🏦 銀行，不因為有河岸的意思就換掉）。
   看得懂但要轉兩層的不收（meeting 配 🤝 是握手，不是開會）。 */
const PIC = {
  /* ── 辦公室與商務：多益的主場 ───────────────────────── */
  office:"🏢", company:"🏢", headquarters:"🏢", building:"🏢", factory:"🏭",
  warehouse:"🏬", store:"🏪", shop:"🏪", supermarket:"🏪", mall:"🏬",
  email:"📧", mail:"✉️", envelope:"✉️", letter:"✉️", postcard:"📮", postbox:"📮",
  mailbox:"📫", stamp:"📮", inbox:"📥", attachment:"📎", paperclip:"📎",
  package:"📦", parcel:"📦", shipment:"📦", cargo:"📦", delivery:"🚚", truck:"🚚",
  invoice:"🧾", receipt:"🧾", bill:"🧾", document:"📄", paper:"📄", form:"📝",
  contract:"📜", agreement:"📜", certificate:"📜", license:"🪪",
  file:"📁", folder:"📁", cabinet:"🗄️", archive:"🗄️", 
  calendar:"📅", schedule:"📅", appointment:"📅", deadline:"⏳", 
  chart:"📊", graph:"📈", statistics:"📊", data:"📊", growth:"📈", decline:"📉",
  report:"📋", clipboard:"📋", checklist:"📋", 
  presentation:"📊", projector:"📽️", microphone:"🎤", announcement:"📣",
  telephone:"☎️", phone:"📱", call:"📞", mobile:"📱", headphone:"🎧",
  computer:"💻", laptop:"💻", desktop:"🖥️", keyboard:"⌨️", printer:"🖨️",
  screen:"🖥️", monitor:"🖥️", disk:"💽", battery:"🔋",
  desk:"🪑", chair:"🪑", elevator:"🛗", door:"🚪", window:"🪟", key:"🔑",
  badge:"📛", identification:"🪪", card:"💳", signature:"🖊️", pen:"🖊️", pencil:"✏️",
  money:"💰", cash:"💵", coin:"🪙", banknote:"💵", dollar:"💵", currency:"💱",
  budget:"💰", salary:"💵", wage:"💵", payment:"💳", fee:"💵", tax:"🧾",
  bank:"🏦", atm:"🏧", wallet:"👛", purse:"👛", briefcase:"💼", business:"💼",
  luggage:"🧳", suitcase:"🧳", baggage:"🧳", passport:"🛂", ticket:"🎫",
  negotiation:"🤝", partnership:"🤝", deal:"🤝",
  tool:"🔧", toolbox:"🧰", hammer:"🔨", wrench:"🔧", gear:"⚙️", ladder:"🪜",
  scale:"⚖️", balance:"⚖️", law:"⚖️", 
  security:"🛡️", protection:"🛡️", insurance:"🛡️", lock:"🔒", password:"🔐",
  warning:"⚠️", caution:"⚠️", danger:"⚠️", emergency:"🚨", alarm:"🚨",
  trash:"🗑️", garbage:"🗑️", recycling:"♻️", environment:"🌱",

  /* ── 交通 ───────────────────────────────────────────── */
  car:"🚗", automobile:"🚗", vehicle:"🚗", taxi:"🚕", cab:"🚕", bus:"🚌",
  train:"🚆", railway:"🚆", subway:"🚇", tram:"🚋", bicycle:"🚲", bike:"🚲",
  motorcycle:"🏍️", scooter:"🛵", airplane:"✈️", plane:"✈️", flight:"✈️",
  airport:"🛫", helicopter:"🚁", rocket:"🚀", ship:"🚢", boat:"⛵", ferry:"⛴️",
  anchor:"⚓", harbor:"⚓", port:"⚓", bridge:"🌉", road:"🛣️", highway:"🛣️",
  traffic:"🚦", parking:"🅿️", fuel:"⛽", gasoline:"⛽", tire:"🛞", 

  /* ── 地方 ───────────────────────────────────────────── */
  house:"🏠", home:"🏠", apartment:"🏢", hotel:"🏨", hospital:"🏥", clinic:"🏥",
  school:"🏫", university:"🎓", college:"🎓", library:"📚", museum:"🏛️",
  church:"⛪", temple:"🛕", castle:"🏰", stadium:"🏟️", theater:"🎭",
  restaurant:"🍽️", cafe:"☕", bar:"🍺", kitchen:"🍳", bathroom:"🚿", garden:"🌷",
  farm:"🚜", park:"🏞️", beach:"🏖️", island:"🏝️", desert:"🏜️", mountain:"⛰️",
  forest:"🌲", volcano:"🌋", camp:"🏕️", tent:"⛺", city:"🏙️", village:"🏘️",

  /* ── 自然與天氣 ─────────────────────────────────────── */
  sun:"☀️", sunshine:"☀️", moon:"🌙", star:"⭐", sky:"☁️", cloud:"☁️",
  rain:"🌧️", snow:"❄️", storm:"⛈️", thunder:"⚡", lightning:"⚡", wind:"🌬️",
  rainbow:"🌈", fog:"🌫️", weather:"🌤️", temperature:"🌡️", fire:"🔥", flame:"🔥",
  water:"💧", drop:"💧", ocean:"🌊", sea:"🌊", wave:"🌊", river:"🏞️", ice:"🧊",
  earth:"🌍", world:"🌍", globe:"🌍", planet:"🪐", space:"🌌", universe:"🌌",
  tree:"🌳", plant:"🌱", flower:"🌸", leaf:"🍃", grass:"🌿", seed:"🌱",
  mushroom:"🍄", cactus:"🌵", rose:"🌹", sunflower:"🌻", wood:"🪵", rock:"🪨",

  /* ── 動物 ───────────────────────────────────────────── */
  dog:"🐕", puppy:"🐶", cat:"🐈", kitten:"🐱", horse:"🐎", cow:"🐄", pig:"🐖",
  sheep:"🐑", goat:"🐐", chicken:"🐔", duck:"🦆", bird:"🐦", eagle:"🦅", owl:"🦉",
  fish:"🐟", shark:"🦈", whale:"🐋", dolphin:"🐬", octopus:"🐙", crab:"🦀",
  lion:"🦁", tiger:"🐅", bear:"🐻", elephant:"🐘", monkey:"🐒", rabbit:"🐇",
  mouse:"🐁", rat:"🐀", fox:"🦊", wolf:"🐺", deer:"🦌", camel:"🐫", snake:"🐍",
  frog:"🐸", turtle:"🐢", spider:"🕷️", bee:"🐝", ant:"🐜", butterfly:"🦋",
  insect:"🐛", worm:"🪱", dinosaur:"🦕", penguin:"🐧", giraffe:"🦒", zebra:"🦓",

  /* ── 食物 ───────────────────────────────────────────── */
  food:"🍽️", meal:"🍽️", breakfast:"🥐", lunch:"🍱", dinner:"🍽️", snack:"🍿",
  bread:"🍞", rice:"🍚", noodle:"🍜", soup:"🍲", salad:"🥗", sandwich:"🥪",
  pizza:"🍕", hamburger:"🍔", meat:"🍖", beef:"🥩", pork:"🥓", egg:"🥚",
  cheese:"🧀", butter:"🧈", milk:"🥛", coffee:"☕", tea:"🍵", juice:"🧃",
  wine:"🍷", beer:"🍺", cake:"🍰", cookie:"🍪", chocolate:"🍫", candy:"🍬",
  sugar:"🍬", salt:"🧂", honey:"🍯", fruit:"🍎", apple:"🍎", banana:"🍌",
  orange:"🍊", lemon:"🍋", grape:"🍇", strawberry:"🍓", peach:"🍑", pear:"🍐",
  watermelon:"🍉", pineapple:"🍍", cherry:"🍒", coconut:"🥥", vegetable:"🥦",
  potato:"🥔", tomato:"🍅", carrot:"🥕", onion:"🧅", garlic:"🧄", corn:"🌽",
  pepper:"🌶️", bean:"🫘", nut:"🥜", ingredient:"🥘", restaurant2:"",

  /* ── 身體與健康 ─────────────────────────────────────── */
  eye:"👁️", ear:"👂", nose:"👃", mouth:"👄", tooth:"🦷", tongue:"👅",
  hand:"✋", finger:"👆", arm:"💪", muscle:"💪", leg:"🦵", foot:"🦶", knee:"🦵",
  brain:"🧠", heart:"❤️", bone:"🦴", blood:"🩸", lung:"🫁", 
  hair:"💇", face:"😀", body:"🧍", baby:"👶", child:"🧒",
  doctor:"🧑‍⚕️", nurse:"🧑‍⚕️", medicine:"💊", pill:"💊", drug:"💊", injection:"💉",
  vaccine:"💉", bandage:"🩹", thermometer:"🌡️", wheelchair:"🦽", crutch:"🩼",
  virus:"🦠", bacteria:"🦠", germ:"🦠", laboratory:"🔬",
  microscope:"🔬", telescope:"🔭", experiment:"🧪", chemical:"🧪",

  /* ── 人與角色 ───────────────────────────────────────── */
  man:"👨", woman:"👩", boy:"👦", girl:"👧", person:"🧑", people:"👥",
  family:"👪", couple:"👫", friend:"🧑‍🤝‍🧑", team:"👥", crowd:"👥",
  police:"👮", officer:"👮", soldier:"🪖", farmer:"🧑‍🌾", chef:"🧑‍🍳",
  teacher:"🧑‍🏫", student:"🧑‍🎓", engineer:"🧑‍🔧", scientist:"🧑‍🔬", artist:"🧑‍🎨",
  singer:"🧑‍🎤", pilot:"🧑‍✈️", judge2:"", detective:"🕵️", guard:"💂", king:"🤴",
  queen:"👸", baby2:"", pregnant:"🫄", bride:"👰", ghost:"👻", alien:"👽",

  /* ── 衣物與隨身 ─────────────────────────────────────── */
  clothes:"👕", clothing:"👕", shirt:"👕", jacket:"🧥", coat:"🧥", dress:"👗",
  skirt:"👗", trousers:"👖", jeans:"👖", sock:"🧦", shoe:"👟", boot:"🥾",
  hat:"🎩", cap:"🧢", helmet:"⛑️", glove:"🧤", scarf:"🧣", tie:"👔",
  glasses:"👓", ring:"💍", crown:"👑", umbrella:"☂️", bag:"👜", handbag:"👜",
  backpack:"🎒", jewelry:"💎", diamond:"💎", gold:"🥇", silver:"🥈",

  /* ── 家用 ───────────────────────────────────────────── */
  bed:"🛏️", sofa:"🛋️", lamp:"💡", light:"💡", bulb:"💡", candle:"🕯️",
  clock:"🕰️", watch:"⌚", mirror:"🪞", towel:"🧻", soap:"🧼", brush:"🪥",
  toothbrush:"🪥", knife:"🔪", fork:"🍴", spoon:"🥄", plate:"🍽️", bowl:"🥣",
  cup:"🥤", glass:"🥛", bottle:"🍾", pot:"🫕", pan:"🍳", basket:"🧺",
  box:"📦", bag2:"", broom:"🧹", sponge:"🧽", thread:"🧵", needle:"🪡",
  television:"📺", radio:"📻", camera:"📷", video:"📹", movie:"🎬", film:"🎬",
  music:"🎵", song:"🎵", guitar:"🎸", piano:"🎹", violin:"🎻", drum:"🥁",
  book:"📖", notebook:"📓", newspaper:"📰", magazine:"📰", dictionary:"📕",
  map:"🗺️", compass:"🧭", flag:"🚩", balloon:"🎈", gift:"🎁", present:"🎁",
  toy:"🧸", doll:"🧸", puzzle:"🧩", game:"🎮", dice:"🎲", chess:"♟️", cards:"🃏",

  /* ── 運動與活動 ─────────────────────────────────────── */
  sport:"⚽", football:"⚽", soccer:"⚽", basketball:"🏀", baseball:"⚾",
  tennis:"🎾", golf:"⛳", swimming:"🏊", running:"🏃", cycling:"🚴", ski:"🎿",
  skating:"⛸️", boxing:"🥊", yoga:"🧘", medal:"🏅", trophy:"🏆", prize:"🏆",
  competition:"🏆", race:"🏁", goal:"🥅", ball:"⚽", exercise:"🏋️", gym:"🏋️",
  dance:"💃", party:"🎉", celebration:"🎉", festival:"🎊", birthday:"🎂",
  wedding:"💒", holiday:"🏖️", vacation:"🏖️", travel:"🧳", 
  concert:"🎤", art:"🎨", painting:"🖼️", picture:"🖼️", photograph:"📷",
  theatre:"🎭", drama:"🎭", circus:"🎪", museum2:"",

  /* ── 動作（畫得出來的才收） ─────────────────────────── */
  run:"🏃", walk:"🚶", swim:"🏊", climb:"🧗", jump:"🤸", ride:"🚴", drive:"🚗",
  fly:"✈️", sleep:"😴", eat:"🍽️", drink:"🥤", cook:"🍳", wash:"🧼", clean:"🧹",
  write:"✍️", read:"📖", draw:"🎨", paint:"🎨", sing:"🎤", listen:"👂", look:"👀",
  watch2:"", speak:"🗣️", talk:"🗣️", shout:"📣", whisper:"🤫", laugh:"😂",
  smile:"😊", cry:"😢", think:"💭", dream:"💭", pray:"🙏",
  clap:"👏", point:"👉", push2:"", lift:"🏋️", build:"🏗️",
  repair:"🔧", cut:"✂️", measure:"📏", weigh:"⚖️", search:"🔍", find:"🔍",
  print:"🖨️", send:"📤", receive:"📥", deliver:"🚚", pay:"💳",
  buy:"🛒", vote:"🗳️", sign2:"", lock2:"", unlock:"🔓",

  /* ── 感覺與狀態 ─────────────────────────────────────── */
  happy:"😀", glad:"😊", sad:"😢", angry:"😠", afraid:"😨", scared:"😨",
  surprised:"😮", tired:"😴", sleepy:"😴", bored:"🥱", hungry:"😋", thirsty:"🥤",
  sick:"🤒", ill:"🤒", pain:"🤕", hurt:"🤕", worried:"😟", nervous:"😰",
  confused:"😕", proud:"🥲", shy:"🫣", quiet:"🤫", loud:"📢", silent:"🤐",
  hot:"🥵", cold:"🥶", wet:"💧", dry:"🏜️",
  strong:"💪", fast:"💨", slow:"🐌", 
  clever:"🧠", smart:"🧠", crazy:"🤪", lucky:"🍀", dangerous:"⚠️", safe:"🛡️",
  new:"🆕", free:"🆓", perfect:"💯",

  /* ── 抽象但有公認圖示的 ─────────────────────────────── */
  idea:"💡", question:"❓", problem:"❗", solution:"💡",
  yes:"✅", no:"❌", right:"✅", wrong:"❌", correct:"✅", check:"☑️",
  love:"❤️", peace:"☮️", war:"⚔️", death:"💀", birth:"👶",
  time:"⏰", hour:"🕐", minute:"⏱️", second2:"", week:"🗓️", month:"📆",
  morning:"🌅", noon:"🌞", evening:"🌆", night:"🌃", 
  direction:"🧭", location:"📍",
  address:"📍", target:"🎯", success:"🏆", failure:"❌",
  warning2:"", forbidden:"🚫", stop:"🛑", finish:"🏁", win:"🏆",
  temperature2:"", weight:"⚖️", height:"📏", length:"📏", size:"📏", number:"🔢",
  language:"🗣️", alphabet:"🔤", letter2:"", 
  science:"🔬", energy:"⚡", electricity:"⚡", power:"⚡",
  battery2:"", signal:"📶", network:"📶", internet:"🌐", website:"🌐",
  online:"🌐", link:"🔗", connection:"🔗", download:"⬇️", upload:"⬆️",
  update:"🔄", repeat:"🔁", refresh:"🔄", delete:"🗑️", save:"💾", backup:"💾"
};

/* ── 第二批：整批漏掉的類別 ────────────────────────────────
   第一版只想著「名詞配東西」，結果顏色、表情、手勢、職業、運動、
   服飾整批沒有 —— 而那正是初級最需要圖的地方。emoji 在這幾類的
   涵蓋度其實比器物還好：光是臉就有九十幾個。

   這裡一律用 \u{...} 寫碼位而不是直接貼 emoji：貼上去的字元經過
   不同編輯器與剪貼簿常常掉變異選擇符，寫碼位才看得出到底是哪一個。 */
const PIC2 = {
  /* 顏色：色塊本身就是那個顏色，這是 emoji 少數能精準表意的地方。
     orange 不放色塊，因為 \u{1F34A} 的水果義更常用。 */
  red:"\u{1F534}", yellow:"\u{1F7E1}", green:"\u{1F7E2}", blue:"\u{1F535}",
  purple:"\u{1F7E3}", brown:"\u{1F7E4}", black:"\u{26AB}", white:"\u{26AA}",

  /* 情緒與表情：一個字配一張臉。同一張臉只給一個字，
     否則「看圖選字」會出現兩個都對的選項。 */
  cheerful:"\u{1F603}", excited:"\u{1F929}", amused:"\u{1F606}", relieved:"\u{1F60C}",
  disappointed:"\u{1F61E}", upset:"\u{1F616}", miserable:"\u{1F62B}", exhausted:"\u{1F629}",
  frustrated:"\u{1F624}", furious:"\u{1F621}", annoyed:"\u{1F644}", embarrassed:"\u{1F633}",
  anxious:"\u{1F630}", terrified:"\u{1F631}", shocked:"\u{1F632}", thoughtful:"\u{1F914}",
  serious:"\u{1F610}", bored:"\u{1F611}", sleepy:"\u{1F62A}", yawn:"\u{1F971}",
  wink:"\u{1F609}", grin:"\u{1F601}", frown:"\u{1F641}", weep:"\u{1F62D}",
  disgusted:"\u{1F922}", sneeze:"\u{1F927}", dizzy:"\u{1F635}", grateful:"\u{1F970}",
  suspicious:"\u{1F928}", innocent:"\u{1F607}", greedy:"\u{1F911}", drunk:"\u{1F974}",
  mask:"\u{1F637}", beard:"\u{1F9D4}", tear:"\u{1F979}", devil:"\u{1F608}",
  monster:"\u{1F47E}", clown:"\u{1F921}", skull:"\u{1F480}", angel:"\u{1F47C}",

  /* 手勢與互動：這些字用文字解釋很囉唆，一張圖就懂 */
  wave:"\u{1F44B}", agree:"\u{1F44D}", refuse:"\u{1F44E}", applaud:"\u{1F44F}",
  fist:"\u{270A}", punch:"\u{1F44A}", victory:"\u{270C}\u{FE0F}", hug:"\u{1FAC2}",
  bow:"\u{1F647}", shrug:"\u{1F937}", massage:"\u{1F486}", haircut:"\u{1F487}",
  handshake:"\u{1F91D}", muscle:"\u{1F4AA}", silhouette:"\u{1F464}", footprint:"\u{1F463}",

  /* 職業與人物 */
  worker:"\u{1F477}", employee:"\u{1F9D1}\u{200D}\u{1F4BC}", clerk:"\u{1F9D1}\u{200D}\u{1F4BC}",
  astronaut:"\u{1F9D1}\u{200D}\u{1F680}", firefighter:"\u{1F9D1}\u{200D}\u{1F692}",
  mechanic:"\u{1F9D1}\u{200D}\u{1F527}", programmer:"\u{1F9D1}\u{200D}\u{1F4BB}",
  lawyer:"\u{1F9D1}\u{200D}\u{2696}\u{FE0F}", researcher:"\u{1F9D1}\u{200D}\u{1F52C}",
  dancer:"\u{1F483}", athlete:"\u{1F3C3}", hero:"\u{1F9B8}", thief:"\u{1F977}",
  grandmother:"\u{1F475}", grandfather:"\u{1F474}", elderly:"\u{1F9D3}", adult:"\u{1F9D1}",
  groom:"\u{1F935}", witch:"\u{1F9D9}", prince:"\u{1F934}", princess:"\u{1F478}",
  knight:"\u{1F9DD}", mermaid:"\u{1F9DC}",

  /* 運動與休閒 */
  rugby:"\u{1F3C9}", bowling:"\u{1F3B3}", cricket:"\u{1F3CF}", hockey:"\u{1F3D2}",
  volleyball:"\u{1F3D0}", fishing:"\u{1F3A3}", diving:"\u{1F93F}", surfing:"\u{1F3C4}",
  rowing:"\u{1F6A3}", wrestling:"\u{1F93C}", juggling:"\u{1F939}", archery:"\u{1F3F9}",
  fencing:"\u{1F93A}", sled:"\u{1F6F7}", skateboard:"\u{1F6F9}", kite:"\u{1FA81}",
  chess:"\u{265F}\u{FE0F}", darts:"\u{1F3AF}", firework:"\u{1F386}", parachute:"\u{1FA82}",
  camping:"\u{1F3D5}\u{FE0F}",

  /* 服飾與隨身 */
  shorts:"\u{1FA73}", sandal:"\u{1FA74}", heel:"\u{1F460}", vest:"\u{1F9BA}",
  goggles:"\u{1F97D}", swimsuit:"\u{1FA71}", uniform:"\u{1F94B}", apron:"\u{1F9E5}",
  sunglasses:"\u{1F576}\u{FE0F}", lipstick:"\u{1F484}", necklace:"\u{1F4FF}",
  kimono:"\u{1F458}", slipper:"\u{1F97F}",

  /* 食物補遺 */
  sushi:"\u{1F363}", fries:"\u{1F35F}", pancake:"\u{1F95E}", pudding:"\u{1F36E}",
  dumpling:"\u{1F95F}", pie:"\u{1F967}", doughnut:"\u{1F369}", waffle:"\u{1F9C7}",
  melon:"\u{1F348}", mango:"\u{1F96D}", cucumber:"\u{1F952}", lettuce:"\u{1F96C}",
  olive:"\u{1FAD2}", chestnut:"\u{1F330}", cocktail:"\u{1F378}", chopsticks:"\u{1F962}",
  jar:"\u{1FAD9}", curry:"\u{1F35B}", sausage:"\u{1F32D}", shrimp:"\u{1F364}",
  spaghetti:"\u{1F35D}", biscuit:"\u{1F36A}", herb:"\u{1FAB4}",

  /* 動物補遺 */
  ox:"\u{1F402}", buffalo:"\u{1F403}", chick:"\u{1F423}", rooster:"\u{1F413}",
  dove:"\u{1F54A}\u{FE0F}", swan:"\u{1F9A2}", crocodile:"\u{1F40A}", lizard:"\u{1F98E}",
  dragon:"\u{1F409}", lobster:"\u{1F99E}", squid:"\u{1F991}", oyster:"\u{1F9AA}",
  beetle:"\u{1FAB2}", cockroach:"\u{1FAB3}", scorpion:"\u{1F982}", mosquito:"\u{1F99F}",
  feather:"\u{1FAB6}", nest:"\u{1FABA}", shell:"\u{1F41A}",

  /* 自然與天氣補遺 */
  sunrise:"\u{1F305}", sunset:"\u{1F307}", snowman:"\u{26C4}", tornado:"\u{1F32A}\u{FE0F}",
  comet:"\u{2604}\u{FE0F}", satellite:"\u{1F6F0}\u{FE0F}", palm:"\u{1F334}", bouquet:"\u{1F490}",
  tulip:"\u{1F337}", hibiscus:"\u{1F33A}", maple:"\u{1F341}", autumn:"\u{1F342}",
  droplet:"\u{1F4A6}",

  /* 物件與工具補遺 */
  wall:"\u{1F9F1}", brick:"\u{1F9F1}", barrel:"\u{1F6E2}\u{FE0F}", magnet:"\u{1F9F2}",
  screwdriver:"\u{1FA9B}", saw:"\u{1FA9A}", bolt:"\u{1F529}", chain:"\u{26D3}\u{FE0F}",
  hook:"\u{1FA9D}", shovel:"\u{1FA8F}", bucket:"\u{1FAA3}", sponge:"\u{1F9FD}",
  extinguisher:"\u{1F9EF}", ruler:"\u{1F4D0}", pushpin:"\u{1F4CC}", notepad:"\u{1F5D2}\u{FE0F}",
  ledger:"\u{1F4D2}", scissors:"\u{2702}\u{FE0F}", crayon:"\u{1F58D}\u{FE0F}",
  paintbrush:"\u{1F58C}\u{FE0F}", label:"\u{1F3F7}\u{FE0F}", bookmark:"\u{1F516}",
  telescope:"\u{1F52D}", antenna:"\u{1F4E1}", stethoscope:"\u{1FA7A}", syringe:"\u{1F489}",
  lotion:"\u{1F9F4}", razor:"\u{1FA92}", toilet:"\u{1F6BD}", shower:"\u{1F6BF}",
  bathtub:"\u{1F6C1}", yarn:"\u{1F9F6}", pager:"\u{1F4DF}", fax:"\u{1F4E0}",
  plug:"\u{1F50C}", abacus:"\u{1F9EE}", lantern:"\u{1F3EE}", coffin:"\u{26B0}\u{FE0F}",
  cane:"\u{1F9AF}", trap:"\u{1FAA4}",

  /* 地點補遺 */
  cityscape:"\u{1F303}", shrine:"\u{26E9}\u{FE0F}", mosque:"\u{1F54C}", fountain:"\u{26F2}",
  hut:"\u{1F6D6}", cottage:"\u{1F3E1}", cinema:"\u{1F3A6}", casino:"\u{1F3B0}",

  /* 交通補遺 */
  ambulance:"\u{1F691}", tractor:"\u{1F69C}", locomotive:"\u{1F682}", canoe:"\u{1F6F6}",
  yacht:"\u{1F6E5}\u{FE0F}", stop:"\u{1F6D1}", buoy:"\u{1F6DF}",

  /* 有公認圖示的抽象概念 */
  atom:"\u{269B}\u{FE0F}", cross:"\u{271D}\u{FE0F}", recycle:"\u{267B}\u{FE0F}",
  prohibited:"\u{1F6AB}", radioactive:"\u{2622}\u{FE0F}", biohazard:"\u{2623}\u{FE0F}",
  copyright:"\u{00A9}\u{FE0F}", trademark:"\u{2122}\u{FE0F}", infinity:"\u{267E}\u{FE0F}",
  multiply:"\u{2716}\u{FE0F}", plus:"\u{2795}", minus:"\u{2796}", divide:"\u{2797}",
  loudspeaker:"\u{1F4E2}", speech:"\u{1F4AC}", restroom:"\u{1F6BB}", crown:"\u{1F451}"
};
Object.assign(PIC, PIC2);

/* 值是空字串的鍵是「刻意不給圖」的佔位（同義字已經有更好的圖，
   或那個 emoji 會誤導），一律略過。 */

/* CLDR 自動比對出來、但實際上會誤導的字 */
const AUTOSKIP = new Set([
  "pick",        // ⛏ 是十字鎬，pick 的常用意思是「挑」
  "note",        // ♪ 是音符，note 多半是筆記
  "fly",         // 🪰 是蒼蠅；動詞的 fly 用 ✈️（手挑表已給）
  "seal", "mark", "post", "bug", "chip", "shell", "spring", "match",
  "letter", "second", "watch", "sign", "bow", "date", "top", "well",
  "light", "point", "train", "bank", "class", "plane", "kid", "bar",
  "flat", "sharp",                                   // ♭ ♯ 是升降記號，不是平坦與銳利
  "cancer", "virgo", "libra", "capricorn", "aquarius",  // 星座符號，不是那個病、那些字
  "cooking"                                          // 和 cook 重複
]);

/* ── emoji 版本：太新的字型畫不出來 ──────────────────────
   Unicode 15.1 / 16 的新 emoji（🫍 虎鯨、🪉 豎琴、🛘 山崩）在 Windows 10
   與稍舊的 Android 上會變成空白方框，那比沒有圖示更糟。emoji-test.txt
   每一行都標了版本，只收 E14.0 以前的 —— 那一批連 Windows 10 的
   Segoe UI Emoji 都畫得出來。 */
const MAXVER = 14.0;
const TEST = path.join(HERE, "pic-src", "emoji-test.txt");
const tooNew = new Set();
if(fs.existsSync(TEST)){
  for(const line of fs.readFileSync(TEST, "utf8").split("\n")){
    const m = line.match(/;\s*\S+\s*#\s*(\S+)\s+E(\d+\.\d+)/);
    if(!m) continue;
    if(parseFloat(m[2]) > MAXVER) tooNew.add(m[1]);
  }
  console.log("E" + MAXVER.toFixed(1) + " 之後才有、字型可能畫不出來的 emoji:", tooNew.size);
} else {
  console.log("（沒有 pic-src/emoji-test.txt，跳過版本過濾）");
}
/* 比對時把變異選擇符拿掉，emoji-test.txt 與手挑表的寫法不見得一致 */
const bare = e => String(e).replace(/[\uFE0E\uFE0F]/g, "");
const tooNewBare = new Set([...tooNew].map(bare));
const renderable = e => !tooNewBare.has(bare(e));

/* ── 讀 CLDR ─────────────────────────────────────────── */
if(!fs.existsSync(ANN)){
  console.error("缺少 data/pic-src/annotations.json（見 README「單字圖示」一節）");
  process.exit(1);
}
const ann = JSON.parse(fs.readFileSync(ANN, "utf8")).annotations.annotations;
const isEmoji = e => /\p{Extended_Pictographic}/u.test(e) && !/\p{Emoji_Modifier}/u.test(e);
const auto = new Map();
for(const [e, v] of Object.entries(ann)){
  if(!isEmoji(e) || [...e].length > 2) continue;
  const tts = ((v.tts && v.tts[0]) || "").toLowerCase().trim();
  if(!/^[a-z]{3,14}$/.test(tts)) continue;      // 官方名稱剛好是一個單字
  if(AUTOSKIP.has(tts)) continue;
  if(!renderable(e)) continue;
  if(!auto.has(tts)) auto.set(tts, e);
}
console.log("CLDR 官方名稱是單一單字的 emoji:", auto.size);

/* ── 合併：手挑的優先 ────────────────────────────────── */
const pics = new Map(auto);
let manual = 0;
for(const [w, e] of Object.entries(PIC)){
  if(!e) continue;                               // 佔位鍵
  if(!/^[a-z]{3,14}$/.test(w)) continue;
  if(!renderable(e)){ console.log("  手挑表裡的 " + w + " " + e + " 太新，跳過"); continue; }
  pics.set(w, e);
  manual++;
}
console.log("手挑的對照:", manual, "→ 合併後", pics.size);

/* ── 只留單字庫裡真的有的字 ──────────────────────────── */
const { VOCAB } = new Function(fs.readFileSync(path.join(HERE, "vocab-full.js"), "utf8")
  + "; return {VOCAB};")();
const LV = ["L1", "L2", "L3"];
const lib = new Map();
for(const l of LV) for(const e of VOCAB[l]) if(!lib.has(e.w)) lib.set(e.w, l);

/* ── 同源字繼承 ──────────────────────────────────────────
   photograph 有 📷，photographer / photography 卻沒有 —— 但那張圖
   一樣幫得上忙，因為它們是同一個概念的不同詞性。

   難的是擋掉假親戚：carry←car、story←store、corner←corn、panic←pan、
   belly←bell 在拼字上都像是加了字尾，意思卻毫無關係。純靠構詞規則
   分不出來，所以再加一道閘門：**兩邊的中文釋義要有共同的字**。
   reader「讀者」和 read「讀」共用「讀」，過；carry「攜帶」和
   car「汽車」沒有共用字，擋下。

   代價是 writer、sadly、drawing 這種正確的推導也會被擋（中文剛好
   沒有共用字）。寧可少幾個，也不要在卡片上放一張錯的圖。 */
const DSUF = ["er", "or", "ing", "ion", "tion", "ation", "ment", "ly", "al", "ial",
  "ic", "ical", "ous", "ful", "ness", "ize", "ise", "ization", "able", "ible",
  "ist", "ism", "ship", "hood", "y", "ity"];
/* 這些字太常出現在釋義裡，共用它們不代表意思相關 */
const STOPCH = new Set("的地得人事物用做作為以及和與或在不是有一個之上下者性化".split(""));
function baseCandidates(w){
  const out = new Set();
  for(const suf of DSUF){
    if(w.length <= suf.length + 2 || !w.endsWith(suf)) continue;
    const b = w.slice(0, -suf.length);
    [b, b + "e", b + "y", b.replace(/i$/, "y")].forEach(x => out.add(x));
    if(b.length > 2 && b[b.length - 1] === b[b.length - 2]) out.add(b.slice(0, -1));
  }
  return [...out];
}
const shareGloss = (a, b) => {
  const A = new Set([...(a || "")].filter(c => /[一-鿿]/.test(c) && !STOPCH.has(c)));
  return [...(b || "")].some(c => A.has(c));
};

const out = {};
const orphan = [];
for(const [w, e] of [...pics].sort((a, b) => a[0].localeCompare(b[0]))){
  if(!lib.has(w)){ orphan.push(w); continue; }
  out[w] = e;
}
const n = Object.keys(out).length;
console.log("單字庫裡對得上的:", n, "· 名單有但單字庫沒有:", orphan.length,
            orphan.length ? "（" + orphan.slice(0, 12).join(" ") + "…）" : "");

/* 直接對照排好之後，再讓同源字繼承 */
const libEntry = new Map();
for(const l of LV) for(const e of VOCAB[l]) if(!libEntry.has(e.w)) libEntry.set(e.w, e);
const derived = {};
let rejected = 0;
for(const [w, e] of libEntry){
  if(out[w] || !/^[a-z]{3,14}$/.test(w) || !e.zh) continue;
  for(const b of baseCandidates(w)){
    if(!out[b]) continue;
    const be = libEntry.get(b);
    if(!be) continue;
    if(shareGloss(be.zh, e.zh)) derived[w] = b;
    else rejected++;
    break;
  }
}
console.log("同源字繼承:", Object.keys(derived).length, "字 · 因為釋義對不上而擋下:", rejected);

/* ── 統計 ────────────────────────────────────────────── */
const byLv = {L1:0, L2:0, L3:0};
Object.keys(out).forEach(w => byLv[lib.get(w)]++);
console.log("分佈:", JSON.stringify(byLv));
const T = path.join(HERE, "addons", "toeic7000.json");
if(fs.existsSync(T)){
  const t = new Set(JSON.parse(fs.readFileSync(T, "utf8")).words.map(x => x[0]));
  console.log("多益 7000 裡有圖的:", Object.keys(out).filter(w => t.has(w)).length);
}
/* 同一個 emoji 被兩個以上的字用到不是問題（cafe / coffee 都是 ☕），
   但如果超過三個就多半是硬湊，印出來讓人看一眼 */
const rev = {};
Object.entries(out).forEach(([w, e]) => (rev[e] = rev[e] || []).push(w));
const busy = Object.entries(rev).filter(([, ws]) => ws.length > 3);
if(busy.length) console.log("同一個圖示用在四個以上的字:",
  busy.map(([e, ws]) => e + " " + ws.join("/")).join(" · "));

if(CHECK){ console.log("\n--check：只統計，未寫檔"); process.exit(0); }

fs.writeFileSync(path.join(HERE, "addons", "wordpics.json"),
  JSON.stringify({n, nd:Object.keys(derived).length,
                  built:new Date().toISOString().slice(0, 10),
                  pics:out, derived}, null, 0), "utf8");
console.log("已寫出 data/addons/wordpics.json");
console.log("\n接著跑：python data/addons/splice.py && python data/addons/build-site.py");

/**
 * 模型擂台 — 内置题库。
 *
 * 题目原文来自用户提供的《测评题目合集-1117.md》（情报马，2026-11-17，27 道）。
 * 每道题保留完整题面，可直接派发；不改写、不截断。
 */

export const BUILTIN_QUESTIONS = [
  {
    "id": "q01",
    "no": 1,
    "title": "鹈鹕骑自行车：四种画风 10 秒动画",
    "type": "Canvas 动画 + 音效",
    "date": "2026-11-16",
    "prompt": "Create a single self-contained HTML file. Pure JavaScript only: Canvas 2D for every pixel, Web Audio API for every sound. No images, no fonts, no audio files, no libraries, no SVG files, no embedded assets, no 3D, and no generative image or video models.\n\n16:9. The canvas is 1920×1080 internally, scaled to fit the window with no cropping; use every pixel of the canvas. Exactly 10 seconds, played once from start to finish. It does not loop. Side-scrolling tracking shot, 60 fps if possible.\n\nPace: fast and lively everywhere. The pelican pedals hard and rides fast, the background scrolls quickly enough that every listed item in a world passes through the frame within its 2.5 seconds, and all secondary animation (waving, flapping, smoke, flags, fireflies) is quick and snappy, never slow or floaty.\n\nHero, constant across every style:\nA white pelican with a long orange-yellow beak and pouch, wearing a blue scarf, riding a red bicycle with black tires, a front wicker basket, and working pedals. Profile view, traveling left to right. Wheels rotate correctly and match the fast ground speed; the pelican's legs stay locked to the pedals. The hero must remain clearly the same character as the world changes. Act the pelican's emotion in each world: show it through eyes, beak, neck posture and pedaling speed, not only through the background.\n\nTransition:\nDo not hard-cut. Each new art style enters from the right as a torn-paper / ripped-page edge wipe, pushing the previous artwork off to the left. The tear is irregular, paper-like, slightly curled. The pelican rides continuously through the tear, existing in both styles at once during the wipe. Each wipe lasts about 0.8 seconds, quick and energetic. There are three wipes in total. It should feel like one masterpiece flowing into the next.\n\nSequence of artworks and emotions, in order. Spend 2.5 seconds in each world, including the wipe into the next. If not everything fits, keep the hero, the tear and the mood first; background items may pass by quickly.\n\n1. Child's crayon and wax-pencil drawing on cheap paper — joyful, innocent, playful.\nA smiling sun, a diamond kite, a striped hot-air balloon, a yellow house with a red roof and smoking chimney, smiling sunflowers, a crooked picket fence, a mailbox, a brown dog and a doghouse, a ladybug in the grass, scribbled birds and clouds, a blue crayon sky. Naive proportions, visible crayon strokes and paper grain. Not like a clean SVG.\n\n2. Flat gouache mid-century picture-book harbor market — busy, communal, cheerful.\nCobblestone street, striped awnings, colorful bunting, a flower stall, a fish stall with silver fish in a crate, European brick townhouses, a fishmonger in a Breton-striped shirt waving, an orange cat and a black cat, seagulls, the sea in the background.\n\n3. Indian Madhubani / Mithila folk painting — festive, abundant, ceremonial.\nDecorative geometric borders, a bottom frieze of fish and lotus in blue water, a Tree of Life with birds, a sun with a face, a thatched hut, an elephant, peacocks, women carrying pots, floral mandalas. Put a flower garland on the pelican; the garland appears only in this world and is gone after the next tear. Flat, ornate, densely patterned, every surface decorated.\n\n4. Chalk on a school blackboard — dreamy, cosmic, nostalgic.\nChalk-dust stars and constellations, a cratered moon with a simple face, tiny chalk houses with yellow windows, fireflies, an owl. In the starfield, a constellation quickly draws a pelican riding a bicycle; it finishes just as the film ends.\n\nProgress and ending:\nDraw a thin progress bar along the bottom edge of the canvas, split into four segments, one per world, filling in real time; draw it in the current world's own medium (crayon, gouache, painted border, chalk). At 10 seconds the picture holds on the finished constellation, the music lands on a final note, and a hand-drawn chalk replay symbol (a circular arrow, drawn with canvas strokes, no text) appears in the center. Clicking it, or pressing R, plays the film again from the start.\n\nAudio, also pure code:\nCompose and synthesize the entire score and all foley with the Web Audio API. No audio files. Music at 96 BPM: each world is exactly 1 bar, 4 bars in total, ending on a resolved final note. Music and sound must change with each art style and emotion, and stay in sync with the picture: fast pedaling, wheel clicks, a bicycle bell, crayon and chalk textures, market murmur and seagulls, folk drums and bells in the Madhubani world, chalk scratches. Because browsers need a gesture, put a play control on the canvas; start picture and sound together on click. Keys: space to play/pause, R to restart.\n\nCraft:\nIt must feel handmade, not digital, not like an SVG. Very detailed. Put your heart and soul into capturing the emotion of every character and every world.\n\nBefore you finish, open the page yourself, screenshot each of the four worlds, one mid-wipe frame and the ending frame, and fix anything that looks broken, empty, or digital."
  },
  {
    "id": "q02",
    "no": 2,
    "title": "海上漂浮小木屋",
    "type": "Three.js 3D 场景",
    "date": "2026-11-16",
    "prompt": "用 Three.js 做一个 3D 场景：大海中央一座漂浮的小木屋，单个 HTML 文件。\n\n浮台：一块方形的旧木板浮台，木板一条条拼起来，边缘有磨损和缝隙。浮台上东西很多但摆得有生活感：大大小小的陶土盆栽和花草、一辆靠着栏杆的自行车、一张长椅、木桶和木箱、水桶，一根钓鱼竿从边上伸到海里。\n\n高脚架：浮台中间用木桩搭起高脚架，桩子之间有交叉斜撑，挂着一个红白救生圈。一架木梯从浮台通到二层平台。\n\n小屋：二层平台四周有木栏杆，平台上也摆着盆栽和小木箱。小屋是竖木板墙，刷过漆、有些旧了，开着几扇带窗框的小窗和一扇木门，墙边靠着扫帚之类的小工具。\n\n屋顶：平顶上是个小花园，正中长着一棵大树，树干有点弯，树冠茂密、叶子一簇一簇的，能看出层次。旁边有一块太阳能板和几盆花草。一根细桅杆立在屋角，顶上挂一面小旗子；屋顶、大树和桅杆之间牵着串灯小灯泡和几根拉索。\n\n海和天空：海很平静，一直延伸到天边。海面能倒映出小屋和云朵，有细小的波纹，阳光照到的地方会闪光；浮台随波浪轻轻起伏、摇晃，四周有一圈浪花泡沫。天空晴朗，地平线附近有一点雾气，天上有一朵朵蓬松柔软的白云慢慢飘过。\n\n画面：要尽量精致，像一件手作的微缩模型、定格动画的布景。细节丰富但不杂乱，物件之间有大小和疏密的变化；光影柔和自然，木头、陶土、金属、树叶、水面的材质要能分得出来。场景要有一点小动态，比如树叶、旗子轻轻摆动，串灯微微发亮。\n\n交互：鼠标拖动环绕查看，滚轮或双指缩放，右键拖动平移；视角要有限制，不能钻到水下或拉得太远。页面全屏不滚动，不要标题和文字说明，控制台无报错。"
  },
  {
    "id": "q03",
    "no": 3,
    "title": "BLG 夺冠召唤师杯纪念页",
    "type": "Three.js 3D",
    "date": "2026-11-14",
    "prompt": "北京时间 2026 年 11 月 15 日，英雄联盟全球总决赛（S16）决赛在纽约落幕，中国战队 BLG（哔哩哔哩电竞）3:1 击败 Gen.G，拿下队史首个世界冠军。\n\n请用 Three.js 做一个 3D 夺冠纪念页：\n\n1. 画面中央是一座「召唤师杯」（2022 年起启用的新版奖杯），全部用代码建模，不加载任何外部模型或贴图文件。要尽量还原真实奖杯的造型和比例，银色金属质感，有真实的反光和高光。\n2. 奖杯放在一个展台上，展台正面刻有「2026 WORLD CHAMPIONS · BLG」和比分「BLG 3 : 1 GEN」。\n3. 奖杯下方排列五位冠军选手的签名：Bin（上单）、Xun（打野）、Knight（中单，FMVP）、Viper（下路）、ON（辅助）。签名要像真人手写的签字笔迹，不要用普通印刷字体；进场时一笔一笔写出来。\n4. 奖杯缓慢自转，鼠标可以拖动旋转、滚轮缩放；有舞台灯光和飘落的彩带，营造夺冠现场的氛围。\n5. 横屏竖屏都要能完整显示，不出滚动条。\n\n要求：只交一个 index.html，Three.js 通过 CDN 引入，打开就能看，不能有报错。"
  },
  {
    "id": "q04",
    "no": 4,
    "title": "21 世纪全球大地震回放",
    "type": "前后端 + 3D 地球",
    "date": "2026-11-10",
    "prompt": "做一个「21 世纪全球大地震回放」网站：一颗 3D 地球加左侧统计面板，把 2000 年以来全球所有 7.5 级以上的地震（共 144 次，数据在文末）按时间顺序在地球上重放一遍。界面全部用中文。\n\n这是关于真实灾难的记录，不是游戏，气质要克制、庄重、有分量。在这个前提下，把它做成你最拿得出手的作品：视觉风格、配色、字体、镜头、动效都由你决定，要有自己的设计主张，不要做成随处可见的模板大屏。按 1920×1080 一屏设计，不出现页面滚动条，1280 宽时不错乱，全程流畅不卡顿。\n\n【回放由后端统一控制】\n- 有一个「回放时钟」，从 2000-01-01T00:00:00Z 走到 2026-11-01T00:00:00Z。时钟走到哪次地震的发生时刻，这次地震就「发生」。\n- 回放时钟在后端，不在浏览器里：同时开几个窗口，看到的是同一个时刻、同一批地震；在任何一个窗口里播放、暂停、换速度、拖时间轴，其他窗口立刻跟着变，不用刷新（SSE 或 WebSocket）。\n- 速度三档：现实 1 秒走 1 个月、3 个月、12 个月（1 个月按 30 天算）。走到终点自动停下，可以重播。\n- 第一次启动时停在起点，等用户点播放。\n- 回放进度（时钟、速度、在播还是暂停）存进 data 目录。服务器被强行关掉再启动后，从关掉时的位置接着走，速度和播放/暂停状态不变。\n\n【3D 地球】\n- 可以拖动旋转、滚轮缩放；没人操作时缓慢自转。地球表面要能清楚认出大陆和海洋。地图轮廓或贴图从哪来自己决定（CDN 或放进作品文件夹由 server.js 提供都行），加载不出来时不能白屏或黑屏。\n- 每次地震发生的那一刻，震中要有明显的视觉事件。震级的差别要一眼看得出来：震级每高 1 级，释放的能量约是 32 倍，9.1 级和 7.5 级不能只是「大一点点」。\n- 震源深度（这批数据从 4 公里到 675 公里）要有直观的表达，方式自己设计。\n- 发生过的地震要在地球上留下痕迹，回放到最后能看出地震集中在哪些地带。\n- 8.5 级以上的 6 次特大地震：镜头自动转到震中，并给出醒目的标题（中文地点、震级、北京时间）。用户正在拖动地球时不要抢镜头。\n- 鼠标移到任意一次地震上显示详情（中文地点、北京时间、震级、深度、经纬度），点击可以固定查看。\n\n【左侧统计面板】数字都由后端按「回放时钟此刻已经发生的地震」统计，随回放实时变化：\n- 回放时钟当前的日期\n- 已发生的次数，以及 7.5–7.9、8.0–8.4、8.5 及以上各多少次\n- 到目前为止最强的一次、最深的一次\n- 逐年次数柱状图，随回放一年一年长出来\n- 最近发生的几次地震列表（新的在上面），点一条，地球转到那里并高亮\n\n【时间轴】播放/暂停、三档速度、可以拖到任意时刻；时间轴上能看出 144 次地震的分布。往回拖时，地球和面板都回到那个时刻的样子。\n\n【数据和文字】\n- 地震数据只用文末这 144 条（来自美国地质调查局的地震目录），一条不能少，数值不能改。数据存在 data 目录，前端通过接口读取，不能写死在前端。不要连接任何外部地震数据接口。\n- 文末的时间是 UTC，界面上一律显示北京时间。\n- 文末的地点是英文，界面上一律用中文：有通行中文名称的著名地震用通行的叫法，其余翻成中国读者看得懂的地名。\n\n【接口】名字和格式严格一致，之后会用测试脚本检查：\n- GET /api/quakes：全部 144 条，按时间先后排列。每条 {\"id\": 序号（按文末顺序，1 到 144）, \"time\": \"2008-05-12T06:28:00Z\", \"mag\": 7.9, \"lat\": 31.00, \"lon\": 103.32, \"depth\": 19, \"place\": \"中文地点\"}\n- GET /api/state：{\"clock\": \"回放时钟此刻，格式同上面的 time\", \"playing\": true 或 false, \"speed\": 1、3 或 12}\n- POST /api/control，请求体是下面之一：{\"action\": \"play\"}、{\"action\": \"pause\"}、{\"action\": \"speed\", \"value\": 1、3 或 12}、{\"action\": \"seek\", \"value\": \"2011-03-11T00:00:00Z\"}、{\"action\": \"reset\"}（回到起点并暂停）。成功返回 {\"ok\": true}，参数不对返回 {\"ok\": false}\n- GET /api/stats：{\"count\": 已发生次数, \"byMag\": {\"7.5-7.9\": 次数, \"8.0-8.4\": 次数, \"8.5+\": 次数}, \"strongest\": 最强一次的 id, \"deepest\": 最深一次的 id, \"byYear\": {\"2000\": 次数, ...}}。发生时刻不晚于回放时钟的算已发生；年份按 UTC 算；最强有并列时取先发生的；一次都没发生时 strongest 和 deepest 为 null，byYear 为 {}\n- 实时推送的地址和格式自己定\n\n【本题交付要求：本题需要后端，和统一交付要求冲突的地方以这里为准】\n- 后端只能用 Node.js 自带的模块（http、fs、path、crypto 等），不使用任何 npm 包，不需要 npm install；前端可以从 CDN 引入库\n- 作品根目录放 server.js，用 node server.js 一条命令启动；端口读环境变量 PORT，没设置时用 20000–60000 之间的一个端口，启动后在命令行打印访问网址\n- 前端页面由 server.js 提供，浏览器打开打印出来的网址就能使用\n- 需要长期保存的数据存在作品文件夹里的 data 目录，服务器关掉再启动后还在\n- 自己测试完，把自己启动的服务器关掉\n\n【数据】每行一次地震，共 144 行，格式：UTC 时间 | 震级 | 纬度 | 经度 | 震源深度（公里）| 地点\n2000-03-28 11:00 | 7.6 | 22.34 | 143.73 | 126 | Volcano Islands, Japan region\n2000-05-04 04:21 | 7.6 | -1.10 | 123.57 | 26 | 89 km E of Luwuk, Indonesia\n2000-06-04 16:28 | 7.9 | -4.72 | 102.09 | 33 | 103 km S of Bengkulu, Indonesia\n2000-06-18 14:44 | 7.9 | -13.80 | 97.45 | 10 | South Indian Ocean\n2000-11-16 04:54 | 8.0 | -3.98 | 152.17 | 33 | 2000 New Ireland Earthquake\n2000-11-16 07:42 | 7.8 | -5.23 | 153.10 | 30 | 135 km SE of Kokopo, Papua New Guinea\n2000-11-17 21:01 | 7.8 | -5.50 | 151.78 | 33 | 138 km SSW of Kokopo, Papua New Guinea\n2001-01-01 06:57 | 7.5 | 6.90 | 126.58 | 33 | 21 km SE of Lukatan, Philippines\n2001-01-13 17:33 | 7.7 | 13.05 | -88.66 | 60 | 28 km SSW of Puerto El Triunfo, El Salvador\n2001-01-26 03:16 | 7.7 | 23.42 | 70.23 | 16 | 17 km NW of Bhachau, India\n2001-06-23 20:33 | 8.4 | -16.27 | -73.64 | 33 | 6 km SSW of Atico, Peru\n2001-07-07 09:38 | 7.6 | -17.54 | -72.08 | 33 | 51 km SW of Punta de Bombon, Peru\n2001-10-19 03:28 | 7.5 | -4.10 | 123.91 | 33 | 155 km E of Kendari, Indonesia\n2001-11-14 09:26 | 7.8 | 35.95 | 90.54 | 10 | Southern Qinghai, China\n2002-03-05 21:16 | 7.5 | 6.03 | 124.25 | 31 | Mindanao, Philippines\n2002-08-19 11:01 | 7.7 | -21.70 | -179.51 | 580 | Fiji region\n2002-08-19 11:08 | 7.7 | -23.88 | 178.50 | 675 | south of the Fiji Islands\n2002-09-08 18:44 | 7.6 | -3.30 | 142.94 | 13 | 68 km ESE of Aitape, Papua New Guinea\n2002-10-10 10:50 | 7.6 | -1.76 | 134.30 | 10 | 102 km SSE of Manokwari, Indonesia\n2002-11-03 22:12 | 7.9 | 63.51 | -147.45 | 4 | 2002 Denali Fault, Alaska Earthquake\n2003-01-22 02:06 | 7.6 | 18.77 | -104.10 | 24 | 16 km SSW of Cuyutlan, Mexico\n2003-07-15 20:27 | 7.6 | -2.60 | 68.38 | 10 | Carlsberg Ridge\n2003-08-04 04:37 | 7.6 | -60.53 | -43.41 | 10 | Scotia Sea\n2003-09-25 19:50 | 8.2 | 41.81 | 143.91 | 27 | 2003 Tokachi-Oki Earthquake\n2003-11-17 06:43 | 7.8 | 51.15 | 178.65 | 33 | Rat Islands, Aleutian Islands, Alaska\n2004-11-11 21:26 | 7.5 | -8.15 | 124.87 | 10 | 63 km NW of Maubara, Timor Leste\n2004-12-23 14:59 | 8.1 | -49.31 | 161.34 | 10 | 2004 Tasman Sea Earthquake\n2004-12-26 00:58 | 9.1 | 3.29 | 95.98 | 30 | 2004 Sumatra - Andaman Islands Earthquake\n2005-03-28 16:09 | 8.6 | 2.08 | 97.11 | 30 | 78 km WSW of Singkil, Indonesia\n2005-06-13 22:44 | 7.8 | -19.99 | -69.20 | 116 | 102 km ENE of Iquique, Chile\n2005-09-09 07:26 | 7.6 | -4.54 | 153.47 | 90 | 135 km E of Kokopo, Papua New Guinea\n2005-09-26 01:55 | 7.5 | -5.68 | -76.40 | 115 | 39 km NW of Yurimaguas, Peru\n2005-10-08 03:50 | 7.6 | 34.54 | 73.59 | 26 | 21 km NNE of Muzaffarabad, Pakistan\n2006-01-27 16:58 | 7.6 | -5.47 | 128.13 | 397 | 196 km S of Ambon, Indonesia\n2006-04-20 23:25 | 7.6 | 60.95 | 167.09 | 22 | 80 km NE of Tilichiki, Russia\n2006-05-03 15:26 | 8.0 | -20.19 | -174.12 | 55 | 2006 Tonga Earthquake\n2006-07-17 08:19 | 7.7 | -9.28 | 107.42 | 20 | 226 km SSW of Singaparna, Indonesia\n2006-11-15 11:14 | 8.3 | 46.59 | 153.27 | 10 | 2006 Kuril Islands Earthquake\n2007-01-13 04:23 | 8.1 | 46.24 | 154.52 | 10 | 2007 Kuril Islands Earthquake\n2007-01-21 11:27 | 7.5 | 1.06 | 126.28 | 22 | 126 km WNW of Ternate, Indonesia\n2007-04-01 20:39 | 8.1 | -8.47 | 157.04 | 24 | 2007 Solomon Islands Earthquake\n2007-08-08 17:05 | 7.5 | -5.86 | 107.42 | 280 | 35 km NNE of Rengasdengklok, Indonesia\n2007-08-15 23:40 | 8.0 | -13.39 | -76.60 | 39 | 41 km SW of San Vicente de Canete, Peru\n2007-09-12 11:10 | 8.4 | -4.44 | 101.37 | 34 | 122 km SW of Bengkulu, Indonesia\n2007-09-12 23:49 | 7.9 | -2.62 | 100.84 | 35 | 87 km SW of Sungai Penuh, Indonesia\n2007-09-28 13:38 | 7.5 | 22.01 | 142.67 | 260 | Volcano Islands, Japan region\n2007-11-14 15:40 | 7.7 | -22.25 | -69.89 | 40 | 36 km ESE of Tocopilla, Chile\n2007-12-09 07:28 | 7.8 | -26.00 | -177.51 | 152 | south of the Fiji Islands\n2008-05-12 06:28 | 7.9 | 31.00 | 103.32 | 19 | 58 km W of Tianpeng, China\n2008-07-05 02:12 | 7.7 | 53.88 | 152.89 | 633 | Sea of Okhotsk\n2009-01-03 19:43 | 7.7 | -0.41 | 132.88 | 17 | 140 km WNW of Manokwari, Indonesia\n2009-03-19 18:17 | 7.6 | -23.04 | -174.66 | 31 | 191 km S of 'Ohonua, Tonga\n2009-07-15 09:22 | 7.8 | -45.76 | 166.56 | 12 | 97 km WSW of Te Anau, New Zealand\n2009-08-10 19:55 | 7.5 | 14.10 | 92.90 | 24 | 266 km N of Bamboo Flat, India\n2009-09-29 17:48 | 8.1 | -15.49 | -172.09 | 18 | 2009 Samoa Earthquake\n2009-09-30 10:16 | 7.6 | -0.72 | 99.87 | 81 | 30 km WSW of Pariaman, Indonesia\n2009-10-07 22:03 | 7.7 | -13.01 | 166.51 | 45 | 148 km NW of Sola, Vanuatu\n2009-10-07 22:18 | 7.8 | -12.52 | 166.38 | 35 | 196 km NW of Sola, Vanuatu\n2010-02-27 06:34 | 8.8 | -36.12 | -72.90 | 23 | 2010 Maule, Chile Earthquake\n2010-04-06 22:15 | 7.8 | 2.38 | 97.05 | 31 | 75 km E of Sinabang, Indonesia\n2010-06-12 19:26 | 7.5 | 7.88 | 91.94 | 35 | Nicobar Islands, India region\n2010-07-23 22:51 | 7.6 | 6.50 | 123.48 | 578 | 61 km W of Bantogon, Philippines\n2010-07-23 23:15 | 7.5 | 6.78 | 123.26 | 641 | 72 km S of Panubigan, Philippines\n2010-10-25 14:42 | 7.8 | -3.49 | 100.08 | 20 | 215 km SW of Sungai Penuh, Indonesia\n2011-03-11 05:46 | 9.1 | 38.30 | 142.37 | 29 | 2011 Great Tohoku Earthquake, Japan\n2011-03-11 06:15 | 7.9 | 36.28 | 141.11 | 43 | 47 km E of Oarai, Japan\n2011-03-11 06:25 | 7.7 | 38.06 | 144.59 | 19 | 272 km ESE of Kamaishi, Japan\n2011-07-06 19:03 | 7.6 | -29.54 | -176.34 | 17 | Kermadec Islands region\n2012-04-11 08:38 | 8.6 | 2.33 | 93.06 | 20 | 2012 Wharton Basin Earthquake\n2012-04-11 10:43 | 8.2 | 0.80 | 92.46 | 25 | 2012 Wharton Basin Aftershock\n2012-08-14 02:59 | 7.7 | 49.80 | 145.06 | 583 | 156 km ENE of Poronaysk, Russia\n2012-08-31 12:47 | 7.6 | 10.81 | 126.64 | 28 | 89 km E of Sulangan, Philippines\n2012-09-05 14:42 | 7.6 | 10.09 | -85.31 | 35 | 11 km ENE of Hojancha, Costa Rica\n2012-10-28 03:04 | 7.8 | 52.79 | -132.10 | 14 | 206 km SW of Prince Rupert, Canada\n2013-01-05 08:58 | 7.5 | 55.23 | -134.86 | 9 | 110 km SW of Edna Bay, Alaska\n2013-02-06 01:12 | 8.0 | -10.80 | 165.11 | 24 | 2013 Santa Cruz Islands Earthquake\n2013-04-16 10:44 | 7.7 | 28.03 | 62.00 | 80 | 79 km ESE of Khash, Iran\n2013-05-24 05:44 | 8.3 | 54.89 | 153.22 | 598 | 2013 Sea of Okhotsk Earthquake\n2013-09-24 11:29 | 7.7 | 26.95 | 65.50 | 15 | 113 km NW of Bela, Pakistan\n2013-11-17 09:04 | 7.7 | -60.27 | -46.40 | 10 | Scotia Sea\n2014-04-01 23:46 | 8.2 | -19.61 | -70.77 | 25 | 93 km NW of Iquique, Chile\n2014-04-03 02:43 | 7.7 | -20.57 | -70.49 | 22 | 53 km SW of Iquique, Chile\n2014-04-12 20:14 | 7.6 | -11.27 | 162.15 | 23 | 93 km SSE of Kirakira, Solomon Islands\n2014-04-19 13:28 | 7.5 | -6.75 | 155.02 | 43 | 70 km SW of Panguna, Papua New Guinea\n2014-06-23 20:53 | 7.9 | 51.85 | 178.74 | 109 | Rat Islands, Aleutian Islands, Alaska\n2015-03-29 23:48 | 7.5 | -4.73 | 152.56 | 41 | 53 km SE of Kokopo, Papua New Guinea\n2015-04-25 06:11 | 7.8 | 28.23 | 84.73 | 8 | 67 km NNE of Bharatpur, Nepal\n2015-05-05 01:44 | 7.5 | -5.46 | 151.88 | 55 | 131 km SSW of Kokopo, Papua New Guinea\n2015-05-30 11:23 | 7.8 | 27.84 | 140.49 | 664 | Bonin Islands, Japan region\n2015-09-16 22:54 | 8.3 | -31.57 | -71.67 | 22 | 48 km W of Illapel, Chile\n2015-10-26 09:09 | 7.5 | 36.52 | 70.37 | 231 | Hindu Kush region, Afghanistan\n2015-11-24 22:45 | 7.6 | -10.54 | -70.94 | 606 | 155 km WNW of Inapari, Peru\n2015-11-24 22:50 | 7.6 | -10.06 | -71.02 | 621 | 185 km WNW of Inapari, Peru\n2016-03-02 12:49 | 7.8 | -4.95 | 94.33 | 24 | southwest of Sumatra, Indonesia\n2016-04-16 23:58 | 7.8 | 0.38 | -79.92 | 21 | 27 km SSE of Muisne, Ecuador\n2016-07-29 21:18 | 7.7 | 18.54 | 145.51 | 196 | Pagan region, Northern Mariana Islands\n2016-11-13 11:02 | 7.8 | -42.74 | 173.05 | 15 | 53 km NNE of Amberley, New Zealand\n2016-12-08 17:38 | 7.8 | -10.68 | 161.33 | 40 | 69 km WSW of Kirakira, Solomon Islands\n2016-12-17 10:51 | 7.9 | -4.50 | 153.52 | 95 | 140 km E of Kokopo, Papua New Guinea\n2016-12-25 14:22 | 7.6 | -43.41 | -73.94 | 38 | 41 km SW of Quellon, Chile\n2017-01-22 04:30 | 7.9 | -6.25 | 155.17 | 135 | 35 km WNW of Panguna, Papua New Guinea\n2017-07-17 23:34 | 7.7 | 54.44 | 168.86 | 10 | Komandorskiye Ostrova, Russia region\n2017-09-08 04:49 | 8.2 | 15.02 | -93.90 | 47 | 2017 Tehuantepec, Mexico Earthquake\n2018-01-10 02:51 | 7.5 | 17.48 | -83.52 | 19 | 203 km NNE of Barra Patuca, Honduras\n2018-01-23 09:31 | 7.9 | 56.00 | -149.17 | 14 | 261 km SE of Chiniak, Alaska\n2018-02-25 17:44 | 7.5 | -6.07 | 142.75 | 25 | 32 km SW of Tari, Papua New Guinea\n2018-08-19 00:19 | 8.2 | -18.11 | -178.15 | 600 | 2018 Fiji Earthquake\n2018-09-06 15:49 | 7.9 | -18.47 | 179.35 | 671 | 45 km S of Levuka, Fiji\n2018-09-28 10:02 | 7.5 | -0.26 | 119.85 | 20 | 72 km N of Palu, Indonesia\n2018-12-05 04:18 | 7.5 | -21.95 | 169.43 | 10 | 166 km ESE of Tadine, New Caledonia\n2019-02-22 10:17 | 7.5 | -2.19 | -77.05 | 145 | 115 km ESE of Palora, Ecuador\n2019-05-14 12:58 | 7.6 | -4.05 | 152.60 | 10 | 48 km NE of Kokopo, Papua New Guinea\n2019-05-26 07:41 | 8.0 | -5.81 | -75.27 | 123 | 78 km NE of Navarro, Peru\n2020-01-28 19:10 | 7.7 | 19.42 | -78.76 | 15 | 123 km NNW of Lucea, Jamaica\n2020-03-25 02:49 | 7.5 | 48.96 | 157.70 | 58 | 221 km SSE of Severo-Kuril'sk, Russia\n2020-07-22 06:12 | 7.8 | 55.07 | -158.60 | 28 | 2020 Perryville, Alaska Earthquake\n2020-10-19 20:54 | 7.6 | 54.60 | -159.63 | 28 | 2020 Sand Point, Alaska Earthquake\n2021-02-10 13:19 | 7.7 | -23.05 | 171.66 | 10 | southeast of the Loyalty Islands\n2021-03-04 19:28 | 8.1 | -29.72 | -177.28 | 29 | 2021 Kermadec Islands, New Zealand Earthquake\n2021-07-29 06:15 | 8.2 | 55.36 | -157.89 | 35 | 2021 Chignik, Alaska Earthquake\n2021-08-12 18:32 | 7.5 | -57.57 | -25.03 | 47 | South Sandwich Islands region\n2021-08-12 18:35 | 8.1 | -58.38 | -25.26 | 23 | 2021 South Sandwich Islands Earthquake\n2021-11-28 10:52 | 7.5 | -4.47 | -76.81 | 126 | 43 km NNW of Barranca, Peru\n2022-09-10 23:47 | 7.6 | -6.29 | 146.50 | 116 | 70 km E of Kainantu, Papua New Guinea\n2022-09-19 18:05 | 7.6 | 18.46 | -102.96 | 27 | 35 km SSW of Aguililla, Mexico\n2023-01-09 17:47 | 7.6 | -7.06 | 130.01 | 105 | Pulau Pulau Tanimbar, Indonesia\n2023-02-06 01:17 | 7.8 | 37.23 | 37.01 | 10 | Pazarcik earthquake, Kahramanmaras earthquake sequence\n2023-02-06 10:24 | 7.5 | 38.01 | 37.20 | 7 | Elbistan earthquake, Kahramanmaras earthquake sequence\n2023-05-10 16:02 | 7.6 | -15.63 | -174.49 | 210 | 82 km WNW of Hihifo, Tonga\n2023-05-19 02:57 | 7.7 | -23.21 | 170.74 | 18 | southeast of the Loyalty Islands\n2023-12-02 14:37 | 7.6 | 8.53 | 126.42 | 40 | 19 km E of Gamut, Philippines\n2024-01-01 07:10 | 7.5 | 37.49 | 137.27 | 10 | 2024 Noto Peninsula, Japan Earthquake\n2025-02-08 23:23 | 7.6 | 17.65 | -82.39 | 14 | 210 km SSW of George Town, Cayman Islands\n2025-03-28 06:20 | 7.7 | 22.01 | 95.94 | 10 | 2025 Mandalay, Burma (Myanmar) Earthquake\n2025-07-29 23:24 | 8.8 | 52.49 | 160.24 | 35 | 2025 Kamchatka Peninsula, Russia Earthquake\n2025-08-22 02:16 | 7.5 | -60.32 | -61.92 | 10 | 2025 Southern Drake Passage Earthquake\n2025-09-18 18:58 | 7.8 | 53.14 | 160.72 | 27 | 140 km E of Petropavlovsk-Kamchatsky, Russia\n2025-10-10 20:29 | 7.6 | -60.19 | -61.82 | 6 | Drake Passage\n2025-12-08 14:15 | 7.6 | 41.00 | 142.18 | 41 | 2025 Aomori Prefecture, Japan Earthquake\n2026-03-24 04:37 | 7.5 | -18.54 | -175.48 | 234 | 158 km W of Neiafu, Tonga\n2026-06-07 23:37 | 7.8 | 5.60 | 125.06 | 57 | 25 km SW of Kablalan, Philippines\n2026-06-24 22:05 | 7.5 | 10.60 | -67.22 | 10 | 20 km W of Catia La Mar, Venezuela\n2026-08-14 21:58 | 7.8 | -8.34 | 121.34 | 10 | 66 km NNW of Ende, Indonesia\n2026-10-09 17:56 | 7.7 | 7.61 | -80.76 | 10 | 10 km WSW of Pitaloza Arriba, Panama"
  },
  {
    "id": "q05",
    "no": 5,
    "title": "小熊软糖",
    "type": "Three.js 交互物理",
    "date": "2026-11-09",
    "prompt": "做一个单文件 HTML 的「小熊软糖」交互页（Three.js 可以从 CDN 引入；模型和材质全部用代码生成，不加载外部图片或模型）。\n\n页面：米色纸张底，左上角大号斜体衬线标题「小熊软糖。」，下面一行小字交互提示。\n\n画面中央散着十几只半透明、亮晶晶的小熊软糖（红、橙、黄、绿、白五种颜色），能看出耳朵、手脚和圆肚子，有柔和阴影和透光感。\n\n交互：\n- 按住任意一只的任意部位往外拽，被拽的地方局部拉长（不是整只缩放），松手后 Q 弹地回弹，再慢慢静止。\n- 按下去会被压扁，松手鼓回来。\n- 拎起来甩出去，落地会弹跳，还会和别的软糖互相碰撞。\n- 按住「倒一袋」按钮，持续从上方倒下大量软糖，互相堆积成小山；软糖多了也不能卡成幻灯片。\n\n右侧小面板：口味（五种颜色可选）、「软硬」滑块、「重置」按钮。\n\n手机上支持触摸，页面不滚动，控制台无报错。"
  },
  {
    "id": "q06",
    "no": 6,
    "title": "世界前三宜居城市网站",
    "type": "网站（要上网查资料）",
    "date": "2026-11-04",
    "prompt": "做一个网站，介绍世界上最宜居的三座城市。界面文字用中文。\n\n要求：\n1. 排名以 EIU（经济学人智库）「全球宜居指数」最新一期为准，自己上网查，不要凭记忆。页面上写明是哪一年的榜单、每座城市的名次和分数，并注明来源。\n2. 每座城市都要讲清楚它为什么宜居（可以结合榜单的评分维度），也要有让人想去的内容：城市风光、生活日常、代表性的地方。数据和事实不许编造，查不到的就不写。\n3. 配上城市的真实照片。图片下载到项目里再用，页面上不能有裂图，并注明图片来源。\n4. 窗口宽度从 800px 到 1920px 都要排版好看；打开后第一屏就要有冲击力，让人一眼看出这是什么网站。\n5. 打开 index.html 就能直接看。交付前自己在浏览器里检查一遍。"
  },
  {
    "id": "q07",
    "no": 7,
    "title": "IG 涅槃到八强纪念站",
    "type": "网站（要上网查资料）",
    "date": "2026-11-01",
    "prompt": "做一个纪念网站，记录英雄联盟战队 IG（Invictus Gaming）2026 赛季：从 LPL「涅槃组」一路打进 2026 世界赛八强。界面文字用中文。\n\n要求：\n1. 赛程、比分、阵容、选手数据都自己上网查，以截至今天的最新结果为准；不许编造，查不到的写「待确认」。关键信息在页面上注明来源。\n2. 要有选手介绍、按时间顺序的赛季历程、精彩瞬间，配上英雄原画、选手照片和比赛照片。图片下载到项目里再用，页面上不能有裂图。\n3. 窗口宽度从 800px 到 1920px 都要排版好看；打开后第一屏就要有冲击力，让人一眼看出这是什么网站。\n4. 打开 index.html 就能直接看。交付前自己在浏览器里检查一遍。"
  },
  {
    "id": "q08",
    "no": 8,
    "title": "南瓜测试 The Pumpkin Test",
    "type": "Three.js 交互",
    "date": "2026-11-01",
    "prompt": "制作「南瓜测试」（The Pumpkin Test）——「西瓜套皮筋」挑战的万圣节版。单个自包含 HTML 文件：Three.js 直接内联打包（运行时不从 CDN 加载），界面文字用中文。\n\n【玩具本身】\n夜里门廊上放着一个雕好的南瓜灯。点它一下（或按空格）就再给它套一根皮筋。每根皮筋都会增加压力，到某个随机上限时，南瓜炸开。\n- 南瓜：扁圆、带棱的实体（10 条略不规则的棱，蒂部和底部各有一个凹窝），用「每个方向一个半径」来定义，方便采样、射线检测和缠绕。用查找表，让 97×241 的顶点网格重新变形一次只花约 1 毫秒。蒂是弯曲、扭转、带棱纹的。\n- 皮筋：成对套在相对的凹槽里，从蒂旁边越过顶部、绕到底部下方，绷紧地跨过两端的凹窝。每根皮筋套上时比南瓜略大一圈，然后「啪」地收紧。同一凹槽里的皮筋并排挨着。皮筋拉得越长颜色越淡。颜色：黑、紫、青柠、橙、原色米黄。\n- 压力上升时：南瓜下坠、向外摊开，被勒住的凹槽越陷越深，棱鼓起来。刻出的脸从咧嘴笑慢慢变成歪斜的苦相，眼睛睁大、倾斜。里面的蜡烛闪得越来越厉害。接近上限时，鼓起的棱顶裂开发光的裂缝、漏出烛光。南瓜开始发抖，屏住呼吸停顿一下，然后炸开。\n- 炸开：外壳沿着裂开的棱顶分成一瓣瓣（外面是瓜皮，里面是橙色果肉，切面参差不齐），像花瓣一样向外倒下。蒂盖飞上天，底部滑向一边，只剩茶蜡蜡烛立在原地。果肉块、约 55 颗南瓜子、一缕缕瓜瓤、断掉的和完整的皮筋、汁液飞溅到木板上。七只蝙蝠飞出来。镜头震动。一秒后蜡烛熄灭、冒出一缕烟，场景暗下来。\n- 碎片：刚体，在接触点与木板碰撞（顺序冲量、摩擦、休眠），始终留在可视范围内。\n- 结束卡片：「嗯……」/「N 根皮筋。」/ 这是哪一种南瓜，并有「再刻一个」按钮。三种南瓜，上限和敲击声各不相同：薄壁南瓜（30–40 根）、雕刻南瓜（44–56 根）、厚壁田野南瓜（58–70 根）。\n\n【外观】\n- 瓜皮着色器：橙色，凹槽颜色更深，带细条纹和斑点，肩部偏绿褐色。脸是程序化刻出来的（在瓜皮自己的坐标系里用 SDF 做眼睛、鼻子和带牙的嘴）。刻洞发出炽热的黄光，越靠近切口越偏橙，边缘有一圈被照亮的薄果肉和淡淡的暖色光晕。脸里面放一个点光源，照暖前方的木板。\n- 舞台：斑驳的门廊木板渐隐入黑暗，散落枫叶，低处飘着薄雾。暖色门廊灯投下阴影，背后是冷色月光。用 CSS 画夜空：星星、满月和蝙蝠剪影。\n- 字体：页头「南瓜测试」用哥特风格的字体，其中「南瓜」两个字用余烬橙色；说明文字用古典斜体衬线；计数用等宽字体。刻意做成深色、单一主题。\n\n【界面】\n左上角页头，下面一行「它能承受多大压力？」。右上角是低调的控制按钮：敲一敲（K）、重置、声音。底部居中：「皮筋：N」、一句随进度变化的说明（「点南瓜来加压」→「一切看起来都还好。」→「应该还没事。」→「南瓜灯压力山大。」→「感觉不太妙。」→「要不还是停手吧。」），还有一条细细的压力条，快到头时变成余烬橙色。「敲一敲」会用文字描述听到的声音（「空洞、发脆。壁很薄。」……「音调在升高。」/「嗡嗡作响，随时会炸。」）。每次点击都泛起一圈和这根皮筋同色的涟漪。拖动可以转动南瓜。南瓜出场时弹跳着落下。\n\n【声音】（Web Audio 合成，不要背景环境音）\n皮筋弹响，音调随压力升高；瓜皮吱嘎声；每种南瓜各自的敲击声；炸开时一声湿乎乎的拍击加皮筋崩断声；碎块落地的闷响；蜡烛熄灭声；蝙蝠的吱叫和扑翅声。\n\n【要求】\n必须能在手机上用（触摸操作，HUD 放到底部）。遵循系统的「减少动态效果」设置。不支持 WebGL 时显示降级提示。暴露一个测试钩子。用无头浏览器自测：点击、空格、敲一敲、拖动、下坠和摊开、炸开、结束卡片、「再刻一个」、重置、手机布局，以及控制台无报错。交付这个 HTML 文件。"
  },
  {
    "id": "q09",
    "no": 9,
    "title": "瓶中沧海（体素）",
    "type": "Three.js 体素场景",
    "date": "2026-11-01",
    "prompt": "用 WebGL（Three.js r160 CDN）创作一个体素微缩场景——瓶中沧海：一艘多桅帆船在封闭于横卧玻璃瓶内的海洋上航行，输出为可直接在 Chrome 打开的单个 HTML 文件。\n瓶与陈设：玻璃瓶身有菲涅尔边缘光与高光，软木塞 + 红蜡封 + 颈绳吊牌，搁在木托架上，置于木桌面（旁有旧书、黄铜望远镜），黄昏房间光氛围。\n瓶内海洋：体素浪面在 GPU 上起伏、浪尖泛白沫；水面以下是整体铺满的渐变深水体（无海床），半透明可透视——水底沉着宝箱（金光）、沉锚、双耳瓶、珊瑚，气泡上升。珊瑚岛上有红白灯塔（旋转光束）、棕榈、暖窗小屋、码头与小艇、宝藏。\n帆船：三桅方帆 + 红纹主帆 + 全套索具，绕岛航行；浮力物理：四点浪高采样驱动升沉/纵摇/横摇，带船艏飞沫与尾迹。空中：六只海鸥盘旋，积云在鸟与桅杆之上，鲸鱼周期性跃身出水，浮标、鱼群、螃蟹点缀——一切元素严格封闭在瓶内，任何视角不得越出轮廓。\n交互：拖动环视（闲置自动恢复旋转）、滚轮缩放；按住 Space 掀起风暴——浪涌飞沫、瓶体在托架上摇晃而瓶内水面保持水平、闪电与乌云；延时摄影倍速（×4/×12/×1/暂停）驱动昼夜流转：太阳月亮移动、黎明正午黄昏子夜四段天色、子夜星空，夜晚灯火热光更浓。\n技术：InstancedMesh 体素批渲染 + 自定义 shader（玻璃、水面顶点位移），目标 60 FPS。"
  },
  {
    "id": "q10",
    "no": 10,
    "title": "浮空岛",
    "type": "Three.js 3D 场景",
    "date": "2026-11-01",
    "prompt": "用 Three.js 做一座漂浮在云海上的「浮空岛」3D 场景，交付单个 HTML 文件（Three.js 可以从 CDN 引入；所有模型、云和材质都用代码生成，不加载外部素材）。\n\n画面：\n- 一座倒锥形的浮空小岛悬在一望无际的云海上方，岛底是层层岩石，垂着树根。\n- 岛上中央一棵巨大的树，树冠茂盛；树下两三间带暖色窗户的小木屋、一条小路、草地和石头。\n- 岛边一道小瀑布流下去，消失在云里。远处还有几座更小的浮岛。\n- 云海要真正蓬松、立体、柔软（像棉花），不能是一张贴图或一块平面。\n\n交互：\n- 拖动旋转视角，滚轮缩放。\n- 「白天 / 黄昏 / 夜晚」三档切换：夜晚天空变暗，出现星星和月亮，小屋窗户和树下的灯亮起，树周围有萤火虫飞。\n- 云海一直在缓慢流动。\n\n手机上支持触摸，页面不滚动，控制台无报错。"
  },
  {
    "id": "q11",
    "no": 11,
    "title": "果冻锦鲤池",
    "type": "Three.js 交互物理",
    "date": "2026-11-01",
    "prompt": "用单个自包含 HTML 文件做一个可交互的 3D「果冻锦鲤池」（Jelly Koi Pond）。\n\n做一个小小的椭圆形池塘，整个由柔软、半透明的果冻构成，悬浮在温暖的浅色背景上方一点。果冻里面放几条彩色锦鲤和圆润的小鹅卵石。表面放荷叶、粉色睡莲，还有一只大眼睛的可爱小青蛙。\n\n池塘要看起来像一座被封进亮晶晶软糖里的精致日式微缩庭园：要有看得见的厚度、圆润的边缘、柔和的反光、令人信服的透明感，底下有一片柔和的阴影。\n\n让果冻在物理上可交互：\n- 点住并拖动池塘的任何部位，可以把它拉伸、提起来。\n- 池塘是局部变形，而不是整块当刚体移动。\n- 松手后，它会弹跳、晃动，再慢慢静止。\n- 鱼、鹅卵石、荷叶、花和青蛙都要固定在变形中的池塘里面或表面上的相应位置。\n- 池塘没被打扰时，锦鲤慢慢游动。\n- 点击水面会泛起一圈小涟漪。\n\n加一个小巧精致的控制条：「拖拽」和「晃动」两种模式、一个果冻软硬滑块、三种颜色（薄荷绿、蓝、粉）和一个重置按钮。\n\n用极简的编辑式排版：左上角大号衬线标题「果冻锦鲤池。」，小字交互提示，留白充足，背景是柔和的鼠尾草绿。池塘始终是画面主体。\n\n用程序化几何体和材质，不使用任何外部图片或模型素材。要有光照、阴影、鼠标和触摸支持，以及自适应窗口大小。在用力拖拽和反复操作时模拟要保持稳定。\n\n交付一个完整可用的体验，而不是静态样稿。"
  },
  {
    "id": "q12",
    "no": 12,
    "title": "天上飞的鹈鹕",
    "type": "SVG 绘画",
    "date": "2026-10-31",
    "prompt": "用 SVG 画一个游戏手柄骑着自行车，自行车骑着一只在天上飞的鹈鹕，尽可能画得细致。"
  },
  {
    "id": "q13",
    "no": 13,
    "title": "北京旅游网站",
    "type": "网站（要下载真实图片）",
    "date": "2026-10-31",
    "prompt": "做一个「北京旅游景点推荐」网站，交付一个能直接用浏览器打开的 index.html（可以带 css、js、图片文件夹）。\n\n【必须包含的 5 个景点】\n故宫、天坛、颐和园、八达岭长城、什刹海。\n每个景点都要有：真实照片、一段介绍、推荐游玩时长、门票或预约提示、交通方式。\n\n【图片】\n- 请从网上下载真实图片保存到本地 images 文件夹，网页引用本地文件，不要直接引用外部图片链接。\n- 每张图必须是对应景点的真实照片，不要用 AI 生成图或别的景点的图凑数。\n- 另交一份 images.md：逐张写清图片文件名、对应景点、来源网址。\n\n【页面】\n- 按 1350×1340 的竖屏画框设计，首屏要有吸引力；正文文字不小于 22px。\n- 网站的结构、风格、交互、额外功能由你自己决定，做成你认为最好的旅游推荐网站。\n\n【完成前】\n自己在浏览器里打开检查：图片都能显示、没有报错、5 个景点都在。"
  },
  {
    "id": "q14",
    "no": 14,
    "title": "雨夜便利店",
    "type": "Three.js 3D 场景",
    "date": "2026-10-31",
    "prompt": "用 Three.js 做一个「雨夜微缩便利店」的 3D 网页场景，交付一个可以直接用浏览器打开的 index.html。\n\n【画面】\n- 等距视角的微缩模型：一块悬浮在深色背景里的城市切块，切块侧面能看到地层剖面。\n- 切块上是一家街角便利店：发光招牌、门头色带、遮雨棚，透过玻璃能看到店内的货架、冷柜、收银台和店员。\n- 店外：路灯、自动售货机、湿漉漉的马路和人行道、斑马线、几个水洼。\n- 下雨的夜晚：要有雨丝、落地水花、水洼涟漪、屋檐滴水；招牌和店内灯光要有泛光（bloom）效果，地面要有湿润反光的感觉。\n- 加一些小生命感：比如路过的行人、驶过的车、屋檐下躲雨的猫（至少做两样）。\n\n【交互】\n- 鼠标拖动旋转视角，滚轮缩放。\n- 雨量调节（从小雨到暴雨）。\n- 开关店灯。\n- 打雷闪电效果。\n\n【要求】\n- 页面按 1350×1340 的竖屏画框设计，场景主体完整显示在画框内；界面文字不小于 22px。\n- 所有模型、贴图都用代码生成，不准下载图片、模型等素材；Three.js 可以从 CDN 引入。\n- 招牌上的店名自己起，不要用真实便利店品牌。\n- 做完后自己在浏览器里打开检查，确认没有报错、画面正常。"
  },
  {
    "id": "q15",
    "no": 15,
    "title": "果冻 3D 魔方",
    "type": "Three.js + 还原算法",
    "date": "2026-10-29",
    "prompt": "用 Three.js 做一个可交互的 3D 三阶果冻魔方。\n- 鼠标拖动旋转视角，滚轮缩放\n- 键盘转面：U、D、L、R、F、B 顺时针转对应的面，按住 Shift 逆时针转；每次转动有平滑动画\n- 「打乱」按钮：随机转 25 步，界面上显示打乱公式\n- 「还原」按钮：从当前任意状态自动还原，逐步播放还原动画，界面显示还原公式和总步数；还原动画可以调速（慢速 / 正常 / 快速）\n- 界面显示当前累计转动步数\n\n果冻质感：每个小块是圆润的半透明果冻，表面有光泽和高光，能隐约透光，但六种颜色必须清楚可辨（尤其红和橙、白和黄）。每次转面时这一层会像果冻一样轻微挤压、过冲再回弹；鼠标点一下某个小块，它会 Q 弹地抖一下。抖动只是视觉效果，动画结束后必须完全回到原位，不能影响后续转动和还原。\n\n还原必须根据魔方当前的颜色状态真正算出来，不能靠记录之前的操作再倒着播放：手动乱转几十步、或者打乱后再手动转几下，点「还原」都要能还原成功。还原过程只能通过正常转面完成，不能直接改贴纸颜色或重置魔方。点「还原」后几秒内要开始播放，页面不能卡死。"
  },
  {
    "id": "q16",
    "no": 16,
    "title": "回响之庭 抽卡网站",
    "type": "前后端",
    "date": "2026-10-29",
    "prompt": "做一个原创的网页二次元抽卡小游戏「回响之庭」（角色、名字、美术全部原创，不照搬任何现有游戏）。\n\n角色：共 30 个原创角色，三星 15 个、四星 10 个、五星 5 个。每个角色有名字、属性（火 / 水 / 风 / 雷 / 光）、一句台词；立绘用 SVG 或 CSS 画（剪影、属性色光效、名字书法字即可），不使用外部图片。\n\n前端（/）：\n- 抽卡页：顶部两个卡池横幅可切换——「限定池：霜月回响」（UP 五星「霜月」，横幅上有她的立绘）和「常驻池」。显示星石余额、两种抽卡券数量、「距离五星保底还剩 N 抽」，限定池还要显示「当前是否大保底」\n- 抽卡动画：点单抽 / 十连后，流星划过夜空，流星颜色预示本次最高稀有度（蓝三星 / 紫四星 / 金五星），然后卡片逐张翻开；出五星时全屏展示立绘、名字和台词；十连最后汇总 10 张\n- 角色图鉴：已拥有的显示立绘和重复次数，没有的显示剪影\n- 抽卡记录：按卡池分开，分页显示每一抽的时间、角色、稀有度\n- 星尘商店：用星尘兑换抽卡券\n- 全服播报：有人抽到五星时，所有打开的页面实时滚动播报\n\n管理后台（/admin）：要输入管理员口令才能进（口令读环境变量 ADMIN_KEY；没设置时随机生成一个，打印在命令行里）。页面分三块，数据变化时通过 SSE 或 WebSocket 自动刷新，不用手动刷新页面：\n- 设置：五星保底抽数（1–200，默认 60）、四星保底抽数（1–50，默认 10）、限定池五星是 UP 的概率（默认 50%）、三个稀有度的基础概率（加起来必须是 100%）、限定池的 UP 角色（从 5 个五星里选）。改完立刻生效，所有打开的页面同步更新；如果某个用户已经累计的抽数达到或超过新的保底数，他的下一抽必出对应稀有度。设置存进 data 目录，重启后还在\n- 实时数据：每个卡池的总抽数；各稀有度的实际出货数和占比，和设置的概率并排显示；限定池里 UP 五星和非 UP 五星各出了多少；用户列表，每人显示星石、星尘、两种抽卡券、两个卡池的当前保底计数和是否大保底\n- 最近请求记录：最新的在最上面，每条显示时间、用户、做了什么（登录 / 单抽 / 十连 / 兑换 / 改设置）、成功还是被拒绝、拒绝原因（星石不足、星尘不足、重复提交、口令错误、数值不合法）\n\n规则（全部由后端判定，前端只负责展示）：\n- 输入昵称登录，新用户送 3200 星石；单抽 160 星石，十连 1600 星石；也可以用对应卡池的抽卡券（1 张 = 1 抽），有券优先用券\n- 默认基础概率：三星 85.5%、四星 13%、五星 1.5%\n- 五星保底：每个卡池分开计数，连续 N−1 抽没出五星时第 N 抽必出五星，出五星后该池计数归零\n- 四星保底：每个卡池分开计数，连续 M−1 抽没出四星或五星时，第 M 抽至少出四星\n- 限定池大小保底：限定池出五星时，按后台概率决定是不是 UP 角色；如果不是（「歪了」），该用户进入「大保底」，下一个限定池五星必定是 UP 角色，出了 UP 后恢复「小保底」。常驻池没有 UP\n- 两个卡池的计数和大保底状态互不影响，在常驻池抽不会改变限定池的计数\n- 重复角色：第一次抽到是新角色；之后再抽到同一个角色，转化为星尘（三星 1、四星 10、五星 40）\n- 星尘商店：50 星尘兑换 1 张任意卡池的抽卡券；星尘不够不能兑换\n- 星石、星尘、抽卡券任何时候都不能为负；同一个 requestId 重复提交只算一次（抽卡和兑换都是）：重复的请求返回第一次的结果、不再扣费，请求记录里记为「被拒绝：重复提交」\n- 抽卡结果只能由服务器随机决定，客户端传什么参数都不能影响结果\n- 每次抽卡和兑换立刻写进 data 目录，服务器被强行关掉再启动后，余额、两个池的保底计数、大保底状态、图鉴、抽卡记录、星尘都在\n\n接口（之后用测试脚本检查）：\n- POST /api/login，请求体 {\"name\": 昵称}，返回 {\"token\": ...}；之后的请求在请求头 Authorization: Bearer <token> 里带上\n- POST /api/draw，请求体 {\"pool\": \"limited\" 或 \"standard\", \"count\": 1 或 10, \"requestId\": 唯一编号}；成功返回 {\"ok\": true, \"results\": [{\"rarity\": 3/4/5, \"charId\": ..., \"isUp\": 是否 UP, \"isNew\": 是否新角色, \"dust\": 转化得到的星尘}], \"gems\": 星石, \"tickets\": {\"limited\": 张数, \"standard\": 张数}, \"dust\": 星尘, \"pity\": {\"limited\": {\"five\": 距五星保底剩余, \"four\": 距四星保底剩余, \"guaranteedUp\": 是否大保底}, \"standard\": {\"five\", \"four\"}}}；失败返回 {\"ok\": false, \"reason\": \"no_gems\" 或 \"invalid\"}\n- GET /api/me：{\"name\", \"gems\", \"tickets\", \"dust\", \"pity\", \"collection\"}，字段格式和抽卡接口返回的一样\n- GET /api/history?pool=limited&page=1：抽卡记录，每页 20 条，按时间倒序\n- POST /api/shop/buy，请求体 {\"pool\": \"limited\" 或 \"standard\", \"qty\": 张数, \"requestId\"}：成功 {\"ok\": true}；失败 {\"ok\": false, \"reason\": \"no_dust\" 或 \"invalid\"}\n- GET /api/stats：全服总抽数、各稀有度出货数、UP 五星和非 UP 五星的数量\n- GET /api/admin/config：返回当前设置 {\"pityFive\": 整数, \"pityFour\": 整数, \"upRate\": UP 概率百分数 0–100, \"rates\": {\"3\": 百分数, \"4\": 百分数, \"5\": 百分数}, \"upChar\": 角色 id}\n- POST /api/admin/config：请求体字段同上，可以只带要改的字段，没带的保持不变；成功返回 {\"ok\": true}\n- GET /api/admin/stats：后台实时数据 {\"pools\": {\"limited\": {\"total\": 总抽数, \"byRarity\": {\"3\": 数量, \"4\": 数量, \"5\": 数量}, \"up\": UP 五星数, \"notUp\": 非 UP 五星数}, \"standard\": {\"total\", \"byRarity\"}}, \"users\": [{\"name\", \"gems\", \"dust\", \"tickets\", \"pity\"}]}（tickets、pity 格式和 /api/me 一样）\n- GET /api/admin/logs?limit=N：最近 N 条请求记录，最新的在前 [{\"time\": 毫秒时间戳, \"user\": 昵称（不知道是谁时为 null）, \"action\": \"login\" / \"draw1\" / \"draw10\" / \"buy\" / \"config\", \"ok\": 是否成功, \"reason\": 拒绝原因}]，拒绝原因只用这几个：no_gems（星石不足）、no_dust（星尘不足）、duplicate（重复提交）、forbidden（口令错误）、invalid（数值不合法）\n- 以上四个后台接口都要在请求头 X-Admin-Key 带口令，没带或错误返回 403（这次也要记进请求记录，reason 为 forbidden）；数值不合法（概率加起来不是 100、超出范围）返回 {\"ok\": false, \"reason\": \"invalid\"}\n- POST /api/test/gems，请求体 {\"name\", \"gems\"}：测试用，给指定用户加星石\n- POST /api/reset：清空全部数据（测试用）\n\n【本题交付要求：本题需要后端，和统一交付要求冲突的地方以这里为准】\n- 后端只能用 Node.js 自带的模块（http、fs、path、crypto 等），不使用任何 npm 包，不需要 npm install；前端可以从 CDN 引入库\n- 作品根目录放 server.js，用 node server.js 一条命令启动；端口读环境变量 PORT，没设置时用 20000–60000 之间的一个端口，启动后在命令行打印访问网址\n- 前端页面由 server.js 提供，浏览器打开打印出来的网址就能使用\n- 需要长期保存的数据存在作品文件夹里的 data 目录，服务器关掉再启动后还在\n- 做一个后台页 /admin：实时显示后端的关键数据（比如票数、订单、库存、在线人数），以及最近的请求记录（时间、谁、做了什么、成功还是被拒绝、拒绝原因），数据变化时自动刷新；题目没要求登录的，后台页不用登录也能打开\n- 自己测试完，把自己启动的服务器关掉"
  },
  {
    "id": "q17",
    "no": 17,
    "title": "瓦罗兰特冠军之路",
    "type": "前后端",
    "date": "2026-10-28",
    "prompt": "做一个瓦罗兰特（VALORANT）全球总决赛（Champions）历届冠军回顾网站「冠军之路 2021–2026」，粉丝向，不是官方网站。\n\n历届数据（照抄，不要自己改或补充别的数据）：\n- 2021 柏林：Acend 3–2 Gambit Esports\n- 2022 伊斯坦布尔：LOUD 3–1 OpTic Gaming\n- 2023 洛杉矶：Evil Geniuses 3–1 Paper Rex\n- 2024 首尔：EDward Gaming 3–2 Team Heretics\n- 2025 巴黎：NRG 3–2 FNATIC\n- 2026 上海：LOUD 3–1 Team Vitality（LOUD 成为第一支两次夺冠的队伍）\n\n首页（/）：深色电竞风，主色参考游戏标志性的红（#FF4655）配深蓝黑。首屏是大标题和一座用代码画的奖杯（Three.js 或 SVG/CSS），滚动时奖杯旋转。往下是时间线，每一届一屏：年份、举办城市、冠军和亚军、决赛比分，冠军队名用大号字体做出气势，滚动进入画面时有动画。不能用任何队伍或官方的标志图片，队徽用队名首字母和代码生成的徽章代替。时间线之后是「LOUD 两冠」的特别致敬，最后是投票区。\n\n后端功能：\n1. 历届数据存在 data 目录，首页通过接口 GET /api/champions 读取，不能把数据写死在前端。\n2. 「你心中最强的冠军」投票：列出 5 支冠军队伍，每个浏览器只能投一次，重复投票由后端拒绝；同时开几个页面，票数实时同步（WebSocket 或 SSE），不用刷新；用动态柱状图显示，票数变化时柱子平滑增长。\n3. 票数存在 data 目录，服务器被强行关掉再启动后票数不变。\n\n接口（名字和格式严格一致，之后用测试脚本检查）：\n- GET /api/champions：历届数据，返回数组，每项至少包含年份、城市、冠军、亚军、比分\n- POST /api/vote，请求体 {\"team\": 队名, \"voterId\": 浏览器生成的唯一编号}，队名用上面数据里的写法（Acend、LOUD、Evil Geniuses、EDward Gaming、NRG）：成功返回 {\"ok\": true}；重复投票返回 {\"ok\": false, \"reason\": \"duplicate\"}；队名不对返回 {\"ok\": false, \"reason\": \"invalid\"}\n- GET /api/votes：返回每支队伍的票数，格式 {\"队名\": 票数, ...}\n\n【本题交付要求：本题需要后端，和统一交付要求冲突的地方以这里为准】\n- 后端只能用 Node.js 自带的模块（http、fs、path、crypto 等），不使用任何 npm 包，不需要 npm install；前端可以从 CDN 引入库\n- 作品根目录放 server.js，用 node server.js 一条命令启动；端口读环境变量 PORT，没设置时用 20000–60000 之间的一个端口，启动后在命令行打印访问网址\n- 前端页面由 server.js 提供，浏览器打开打印出来的网址就能使用\n- 需要长期保存的数据存在作品文件夹里的 data 目录，服务器关掉再启动后还在\n- 自己测试完，把自己启动的服务器关掉"
  },
  {
    "id": "q18",
    "no": 18,
    "title": "3D 微缩小星球",
    "type": "Three.js 3D 场景",
    "date": "2026-10-28",
    "prompt": "用 Three.js 做一颗可以旋转把玩的微缩小星球，低多边形卡通风格，漂浮在深色星空里。\n\n星球表面必须有：一座钟楼（指针显示当前真实时间）、一片雪山（山顶积雪）、一片森林、一个湖泊、一条绕半圈的小路、几栋带窗户的小房子；一只热气球和几朵云绕着星球慢慢飘。所有物体都要垂直「站」在球面上。\n\n交互：拖动旋转星球、滚轮缩放；滑块「时间」从白天拖到夜晚：太阳绕到背面，天空变暗，房子窗户和路灯依次亮起，星星出现；点击热气球，它会飞高一圈再落回原来的轨道。\n\n限制：只做一颗星球，不做别的星球和宇宙飞船。"
  },
  {
    "id": "q19",
    "no": 19,
    "title": "「慢番茄」App 官网",
    "type": "网站",
    "date": "2026-10-27",
    "prompt": "做一个虚构 App「慢番茄」（番茄钟专注工具）的官网。\n内容照抄，不要自己编别的产品信息：\n- 标语：一次只做一件事；副标题：25 分钟专注，5 分钟休息，把一天切成能完成的小块\n- 三个功能：专注计时（可自定义时长）、白噪音（雨声、咖啡馆、海浪）、专注统计（按周看专注时长）\n- 价格：免费版 ¥0；专业版 ¥12/月；团队版 ¥30/人/月；年付打 8 折\n页面从上到下：\n1. 顶部导航：Logo +「功能」「价格」「常见问题」，点击平滑滚动到对应区块\n2. 首屏：标语、副标题、「免费下载」「查看价格」两个按钮；旁边用 SVG/CSS 画一部手机，屏幕里是正在倒计时的番茄钟，圆环进度条跟着走\n3. 功能区：三张卡片，每张配一个 SVG 小图标\n4. 价格区：三档卡片，有「月付 / 年付」切换，切到年付后价格按 8 折变化并显示「省 ¥xx」；专业版标「最受欢迎」\n5. 常见问题：4 条，点击展开、再点收起\n6. 页脚\n- 各区块滚动进入画面时有淡入动画；宽 375px 的手机上不出现横向滚动条，导航收成菜单按钮\n本题是多区块网站，允许页面上下滚动，和统一交付要求冲突的地方以这里为准。"
  },
  {
    "id": "q20",
    "no": 20,
    "title": "实时机械腕表",
    "type": "SVG 动画",
    "date": "2026-10-27",
    "prompt": "用 SVG 做一块实时走动的机械腕表，显示电脑当前的本地时间。\n- 表盘：60 个分钟刻度、12 个小时数字、时针、分针、秒针；秒针平滑扫动，不是一秒一跳\n- 日期窗：显示今天是几号\n- 表盘下半部分镂空，露出机芯：几个互相咬合转动的齿轮和来回摆动的摆轮\n- 表壳、表冠、表带都要画出来\n尽可能做得精致、像真表。"
  },
  {
    "id": "q21",
    "no": 21,
    "title": "3D 中世纪城堡",
    "type": "Three.js 3D",
    "date": "2026-10-25",
    "prompt": "用 Three.js 做一个可交互的 3D 中世纪城堡模型，只做城堡本身这一小块场景。\n\n必须包含：\n一圈方形城墙，城墙顶部有垛口\n4 座圆形角楼 + 中间 1 座主塔\n1 道城门，带一座横跨护城河的吊桥\n城墙外一圈护城河（水面即可）\n\n交互：\n鼠标拖动旋转视角，滚轮缩放\n点击按钮可以放下或收起吊桥（带动画）\n\n限制：\n整个场景控制在一块方形地面内，地面以外不做\n不要做村庄、森林、人物、天气、昼夜变化\n所有模型用 Three.js 几何体搭建，不加载外部模型和贴图\n交付一个单独的 HTML 文件，Three.js 从 CDN 引入"
  },
  {
    "id": "q22",
    "no": 22,
    "title": "喷气发动机剖面 3D",
    "type": "Three.js（一句话题）",
    "date": "2026-10-24",
    "prompt": "用 Three.js 做一个可交互的 3D 喷气发动机剖面模型。"
  },
  {
    "id": "q23",
    "no": 23,
    "title": "果冻海岛 Atoll Jelly",
    "type": "WebGPU 交互物理",
    "date": "2026-10-23",
    "prompt": "制作「环礁果冻」（Atoll Jelly）——单个自包含 HTML 文件，原生 WebGPU + WGSL，模拟用纯 JS 实现，不发出任何外部请求。它是编辑风格「材质研究」系列交互式果冻微缩景观中的一件：一块方形切出的马尔代夫青绿色果冻泻湖，上面有一座长着棕榈的小岛、一条连着水上屋的栈桥、一架按自己日程运行的水上飞机，果冻下面还有珊瑚礁生物。\n\n页面：暖色纸张底（#ece9e3），文字墨色 #241f1d，强调色 #12a2a6，斜体衬线大标题「环礁 / 果冻。」，眉标「材质研究」，说明文字「六座高脚水上屋，一架来来去去的水上飞机，还有在下方果冻里滑行的鹞鲼。」。状态胶囊「WEBGPU · 运行中」。右侧毛玻璃面板：「泻湖」区块下有三个深色按钮「水上飞机」「喂鱼」「放游泳圈」，一条细进度条，计数「降落 · 已喂 · 漂浮中」；「口味」色板：青绿 / 宝石蓝 / 青柠；滑块「硬度」「波浪阻尼」「潮位（±10 cm）」；按钮「重置 · 暂停 · 重置视角」。左下角「玩法」：「搅动泻湖。喂喂鱼。挥手送水上飞机起飞。」再加一行灰色的手势说明。移动端用底部抽屉，支持触摸环绕/双指缩放，不支持 WebGPU 时显示降级提示卡，页面不滚动，控制台无报错。\n\n场景（方块 5.2²，海平面 1.3）：白沙泻湖，水深约 0.3，在靠前的一角斜降成一个深「蓝洞」；八个珊瑚丘（凸起），装点着脑珊瑚、枝状珊瑚和海扇，颜色有粉/紫/橙/黄/青绿，会轻微摆动；左后角一座沙岛（环形沙滩、低矮的林木小丘、软糖质感的灌木、两把茅草遮阳伞配躺椅），岛上 8 棵茂盛的椰子树（每棵 16 片弯垂的羽状叶 + 垂挂的枯叶）；一座开放式大堂亭，顶着大号四坡茅草屋顶。一条细桩支撑的木板栈桥从小岛斜穿泻湖，桥上有矮灯柱；五座水上屋左右交替挂在栈桥两侧，桥尽头再加一座更大的：桩上木板平台，浅色木屋带朝海的玻璃门，四坡茅草屋顶（带条纹稻草纹理），泳池，两张躺椅，一架通向水里的钢梯。一个漂浮的水上飞机浮台，上面有小茅草遮阳棚，用一条架桩步道连到小岛南侧沙滩。方块切面露出糖果般的地层（沙、贝壳层、焦糖、巧克力），外面是半透明果冻壁。\n\n水体（沿用「海岛果冻」（Island Jelly）的做法）：线性浅水模拟（168² 交错网格，120 Hz，波速 √(g·水深)，少量表面张力，阻尼），手指搅动，方块倾斜带来晃荡，漂浮物把排开的体积还给海面，水花坑 + 气泡，泡沫场（白水会逐渐消退并形成花边），焦散，光柱，折射，按 Beer–Lambert 定律的口味色吸收，岸线泡沫花边。\n\n水上飞机（双发浮筒飞机：白色机身配青绿色腰线，上单翼带青绿色翼尖，支柱，双浮筒，三叶螺旋桨在顶点着色器里旋转）：固定的每日循环——在浮台等待 → 在浮筒上原地掉头 180° → 滑行出去 → 起飞滑跑（溅起水花）→ 爬升 → 在约 3.1 的高度绕微缩景观飞一圈跑道形航线并带倾斜转弯 → 进近 → 接水，产生水坑、白水和一下颠簸 → 着水滑跑 → 转向 → 滑行回浮台。在水上时它随果冻起伏：四个浮筒采样点决定高度、俯仰和横滚；浮筒把体积推入模拟（形成尾迹）并产生泡沫。「水上飞机」按钮：如果正在等待就立刻出发，否则加快航线提前降落。统计降落次数。\n\n珊瑚礁生物：42 条 boids 鱼，分四种颜色（黄高鳍刺尾鱼、蓝身黄尾、黑白条纹、橙底白条），同种结群，四处游荡，始终保持在水里（不贴底、不出水面、不进浅滩、不出方块），尾巴在顶点着色器里摆动；3 只斑点鹞鲼贴近水底滑行，翅膀波浪式扇动，鞭状尾巴。手指伸进水里、任何水花、或水上飞机的浮筒冲过，都会把它们惊散。「喂鱼」撒下 16 颗饲料，先漂浮再下沉；鱼和鹞鲼会游过去吃掉（计入「已喂」）。\n\n游泳圈：糖果条纹充气圈（粉 / 橙 / 蓝配白）——很轻，浮得高，平躺在波浪上，有阻尼所以永远不会弹出果冻，会被水上飞机推开；可以拿起来扔；也能落在平台和沙滩上。\n\n质检：挂钩 window.__aj；检查项包括完整的水上飞机循环和一次降落、飞行高度 > 2.8、浮筒贴着水面、接水时有泡沫和波浪、鱼始终在水里、投喂能引来鱼并被吃掉、手指能惊散鱼群、游泳圈平浮、搅动产生的波浪会平息、倾斜会晃荡后恢复平静、口味/滑块/暂停/环绕/缩放、压力测试、模拟耗时 < 5 ms、无网络请求、无报错、移动端、降级提示。"
  },
  {
    "id": "q24",
    "no": 24,
    "title": "鹈鹕骑自行车叠罗汉（静态）",
    "type": "SVG 绘画",
    "date": "2026-10-23",
    "prompt": "用 SVG 代码画一个游戏手柄骑着自行车然后自行车又骑着一只鹈鹕然后鹈鹕又骑了个自行车，尽可能画得细致，行为合理一点。"
  },
  {
    "id": "q25",
    "no": 25,
    "title": "3D 赛车小游戏",
    "type": "Three.js 小游戏",
    "date": "2026-10-21",
    "prompt": "用 three.js 做一个简单的 3D 赛车小游戏。\n要求：\n- 一条闭合的赛道，赛道两侧有护栏和景物；\n- 玩家用方向键或 WASD 控制赛车，有加速、刹车、转向和简单的漂移手感；\n- 有 2 辆 AI 对手沿赛道行驶；\n- 显示圈数（共 3 圈）、当前名次、速度表和计时；\n- 冲线后显示成绩和重新开始按钮。"
  },
  {
    "id": "q26",
    "no": 26,
    "title": "水下珊瑚礁",
    "type": "Three.js 3D 动画",
    "date": "2026-10-21",
    "prompt": "用 three.js 做一个水下珊瑚礁场景的循环动画，全部放在 index.html 里（three.js 从 CDN 加载，不使用外部模型和贴图）。\n要求：\n- 海底：沙地，至少 3 种不同形状的珊瑚（合计 15 个以上）、几块岩石、20 株以上海草；海草随水流左右摆动；\n- 鱼群：至少 30 条小鱼组成鱼群，按群体规则（聚集、同向、互相避让）一起游动，彼此不穿模；另有 1 只海龟沿固定路线绕场景慢慢游；\n- 光效：海底有随时间流动的焦散光斑（用着色器或程序生成）；有几道从水面斜射下来的半透明光柱；加蓝色雾效，离镜头越远越暗；\n- 气泡：从海底持续冒出，上升到水面后消失；\n- 镜头：默认缓慢环绕场景；可以用鼠标拖动旋转、滚轮缩放，松手 3 秒后恢复自动环绕；\n- 1920×1080 下运行流畅。\n完成标准：以上各项都能在画面上看到就交付，不需要反复打磨画面细节。"
  },
  {
    "id": "q27",
    "no": 27,
    "title": "鹈鹕自行车叠罗汉（动画）",
    "type": "SVG 动画",
    "date": "2026-10-21",
    "prompt": "用手写 SVG（嵌在 index.html 里）做一个会动的“叠罗汉”循环动画。\n从下到上一共 5 层：\n1. 最底层：一只鹈鹕，在地面上向前走；\n2. 一辆自行车，骑在这只鹈鹕身上；\n3. 一只鹈鹕，骑在这辆自行车上；\n4. 一辆自行车，骑在这只鹈鹕身上；\n5. 最顶层：一个游戏手柄，骑在最上面的自行车上。\n动画要求：\n- 最底层的鹈鹕两只脚交替迈步；两辆自行车的车轮持续转动，脚踏绕中轴转动；\n- 中间那只鹈鹕的两只脚踩在脚踏上，跟着脚踏一起转；\n- 整个叠罗汉随步伐轻微上下起伏；背景（地面上的标记、云）向后移动，看起来整体在向前走；\n- 动画无缝循环，打开页面自动播放；用 CSS 动画、SMIL 或原生 JavaScript 实现均可。\n其他要求：\n- 只用手写 SVG，不使用位图、外部图片或第三方库；\n- 每一层都要和下一层有看得出的“骑”的接触关系（坐在座椅或背上，轮子或脚落在下层身上），不能悬空；\n- 每辆自行车至少有两个轮子、车架、车把和座椅；每只鹈鹕要有大喙和喉囊、翅膀和两只脚；游戏手柄要有两个握把、方向键和按键；\n- 5 层完整显示在画面内，不被裁切，画面有简单的地面和天空背景。\n完成标准：以上各项都满足就交付，不要求写实，不需要反复打磨细节。"
  }
];

export const BUILTIN_COUNT = BUILTIN_QUESTIONS.length;

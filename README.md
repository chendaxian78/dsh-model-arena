# 模型擂台 · dsh-model-arena 0.6.0

[![CI](https://github.com/chendaxian78/dsh-model-arena/actions/workflows/ci.yml/badge.svg)](https://github.com/chendaxian78/dsh-model-arena/actions/workflows/ci.yml)
![DSH](https://img.shields.io/badge/DSH-0.2.1%20%E2%86%92%203.x-4f46e5)
![version](https://img.shields.io/badge/version-0.6.0-0f766e)
![license](https://img.shields.io/badge/license-MIT-334155)
![runtime](https://img.shields.io/badge/runtime-zero%20dependencies-64748b)

一道题，多个模型同时开考；先编号盲评，再手动排名；并排阅卷，计时计费，存档复盘。0.6 是**客户端 3.0 兼容版**：清单改用官方 `engines.dsh` 兼容区间（覆盖 0.2.1 → 3.x），宿主路由适配 3.x 的 `auth` / 桌面 IPC 请求，客户端槽位注册增加失败隔离与诊断日志；评测能力与 0.5 一致，含「评委席」与客观测试。

DSH（DeepSeek Harness）插件。装好之后左侧栏多一个「模型擂台」，点开是全屏工作台：写上题目，一排模型卡片同时流式作答，答卷里的 Markdown、代码块、表格直接渲染；模型先按 01 / 02 编号、藏起身份，看完再一个个揭秘；名次不靠算法，你自己拖。

## 界面

| 并排考场 | 评委席 |
|:---:|:---:|
| ![并排考场](docs/screenshots/arena.png) | ![评委席](docs/screenshots/judge.png) |

| 沉浸最大化 | 题库 |
|:---:|:---:|
| ![沉浸最大化](docs/screenshots/focus.png) | ![题库](docs/screenshots/bank.png) |

> 单文件预览：[`docs/preview.html`](docs/preview.html)（下载后直接浏览器打开，不需要 DSH、不需要联网）。

> 完整手册：[`docs/使用说明.md`](docs/使用说明.md) · 3.0 适配记录：[`docs/客户端3.0适配说明.md`](docs/客户端3.0适配说明.md)


---

## 核心能力

| 能力 | 说明 |
| --- | --- |
| 同题同参 | 题目、系统提示、温度、maxTokens、超时对每个模型逐字一致；变量只有模型与它自己的思考强度 |
| 题库 | 内置 27 道完整题面（来自《测评题目合集-1117》，3D / 网站 / SVG / 动画 / 游戏），支持搜索、分类筛选、一键载入；自建题可保存「客观测试命令」，下次选题自动带出 |
| 多人同场 | DSH 已配 provider 自动出现；自定义 OpenAI 兼容端点填 baseUrl 即可加入，单场并发可调 |
| 编号盲评 | 参评模型按勾选顺序编号 01…N，默认隐藏名称与 provider；逐个「揭秘」或一键「全部揭秘」，也能随时恢复匿名 |
| 并排阅卷 | 四卡一行等高，流式输出、思考过程折叠、错误红框、骨架屏；操作收成图标，卡片可单独「隐藏」，顶部一键恢复 |
| 单卡最大化 | 任一面板可进入**全屏沉浸阅读**：页面其余内容全部退场，只剩编号、硬指标与答卷；上一个/下一个切换，Esc 退出 |
| 浅色界面 | 唯一浅色主题，无深色模式、无切换、不跟随系统；白卡片 + 靛蓝强调 |
| 多类型结果 | 答卷自动识别 Markdown 与 JSON：标题、列表、表格、代码块（带语言与复制）、引用、链接都直接排版 |
| 手动排名 | 名次完全由你拖拽或 ↑↓ 决定；未动手前按编号中性排列、不显示名次，参考分只做参照 |
| 思考强度 | 每个参评模型单独选「自动 / 关 / 低 / 中 / 高」，随请求分别下发；卡片标注非默认档位 |
| 评委席 | 选一个**不参赛**的模型当评委；评委只看匿名最终答卷与客观测试，不看身份、耗时、花费、你的排名；结果先封存，人评提交后才揭示 |
| 客观测试 | 题目自带或手填一条受限命令，在每个考生的临时目录里执行，答卷写成 `answer.md` / `answer.txt`；通过/失败/异常直接显示在卡片、排名表和评委席 |
| 硬指标 | 首字延迟、总用时、输入/输出 tokens、按单价折算花费、吐字速度，全部实测 |
| 存档与总榜 | 每场自动落盘，可回看、导出 MD/CSV/JSON、删除；跨场总榜按你排出的胜场累计 |
| 数据可控 | 只写本机一个 JSON，接口默认只允许回环访问，密钥不飞出本机 |

---

## 环境要求

| 项 | 要求 |
| --- | --- |
| DSH | `>=0.2.1-rc.1 <4.0.0`（覆盖 0.3.0-rc.2 与 3.x；profile：`web` / `desktop`） |
| Node | `>=20` |
| 浏览器 | 任意现代浏览器（DSH 客户端） |

`engines.dsh` 是 0.3 起安装器读取的唯一兼容声明；0.2 会忽略它。包内不再依赖自定义 `dsh.compatibility` 字段，避免 3.x 更严格的清单校验。

零运行时依赖，不引第三方 npm 包；不请求除模型接口以外的任何地址。

---

## 客户端 3.0 兼容说明

| 兼容点 | 0.6 的处理 |
| --- | --- |
| 安装/启动时的版本闸门 | `engines.dsh: ">=0.2.1-rc.1 <4.0.0"`，用 0.3 自带的 `evaluatePluginCompatibility` 验证：0.3.0-rc.2、3.0.0、3.9.9 均通过；0.2.0 与 4.0.0 会明确拒绝 |
| 客户端 bundle 形态 | 仍是 `window.__ModuleLoader__.load({id, factory})`，与 0.3 官方 `@deepseek-ai/dsh-client-ui-slots` 完全同形 |
| 客户端槽位 | `main`（keyed）+ `sidebar.panellist`（list），与 0.3 的 `ui-layout` / `ui-sidebar` 契约一致；注册失败只影响单个入口，不再拖垮整个客户端插件 |
| 宿主路由 | 3.x 路由默认 `auth: "required"`；本插件显式用 `auth: "anonymous"` 到达自身 handler，再由 `isLocalRequest` + `allowRemote` 做本机校验，兼容没有 socket 的 Electron/IPC 合成请求 |
| 服务端入口 | `export const inject = ["webServer"]`、`webServer.register({kind:"prefix"})` 在 0.3 仍是公开契约 |
| 诊断 | `GET /model-arena/ping` 返回插件版本、API 代号、Node 版本与兼容区间；入口不出现时浏览器控制台会打印具体失败的槽位 |

**已验证**：在 `@deepseek-ai/dsh@0.3.0-rc.2` 的真实 CLI 上执行 `dsh plugin --profile tap add ./dsh-model-arena-0.6.0.tgz`，安装成功，profile 的 `dsh.profile.bundles` 自动追加 `dsh-model-arena`，`--dump-config` 出现 `# == dsh-model-arena` 层与 `id: model-arena` 行。

**仍需目标机复核**：3.0 桌面 GUI 的实际启动画面、侧栏入口与面板渲染。构建机没有 3.0 桌面安装包；若入口不出现，先看控制台的 `[dsh-model-arena] 槽位 … 注册失败` 日志，把日志和 `/model-arena/ping` 返回发给开发者即可定位。

---

## 安装

```bash
# 方式 1：从 GitHub 克隆后直接挂目录（推荐）
git clone https://github.com/chendaxian78/dsh-model-arena.git
dsh plugin --profile desktop add file:./dsh-model-arena

# 方式 2：打成本地 tgz 再装（可离线分发）
npm pack
dsh plugin --profile desktop add file:./dsh-model-arena-0.6.0.tgz

# 方式 3：手工拷到 ~/.dsh/profiles/<profile>/node_modules/dsh-model-arena
```

仓库已提交构建好的 `lib/`，克隆后不需要先 `npm install` 就能安装；只有改源码或跑预览/测试时才需要下面的开发依赖。

装好重启 DSH，左侧栏出现「模型擂台」。入口不出现先查三件事：客户端版本是否在 `>=0.2.1-rc.1 <4.0.0`；profile 是否加载了 `@deepseek-ai/dsh-client-ui-slots`；浏览器控制台是否有槽位注册失败日志。

> 已在 DSH 0.3.0-rc.2 的真实 CLI 验证 `dsh plugin add` 与配置层合并；3.0 桌面 GUI 的启动画面仍需在目标机复核。若 `dsh plugin add` 的语法在你的版本不同，以 `dsh plugin --help` 为准，或直接手工拷目录。

卸载：`dsh plugin --profile desktop remove dsh-model-arena`。存档文件需手动清理。

---

## 一场评测怎么走

1. **出题**：点「题库」从 27 道内置题里挑一道，或直接在题目框写。当前题可以「存为题目」进题库；题库表单可以顺手保存「客观测试命令」，下次选题自动带出。高级参数里可改系统提示、温度、maxTokens、并发、超时、场次标题，并给每个已选模型单独设思考强度。
2. **选考生**：模型 chip 按 provider 分组，点选即编号——顺序就是 01、02……。题目和考生互相独立：先选题再勾模型，或先勾模型再换题都行。
3. **选评委（可选）**：评委下拉只列出**未被选为考生**的已启用模型；一个考场一个评委。评委不参与答题，只拿最终答卷做匿名评审。也可以不设评委，纯人评。
4. **开考**：点「开始考试」，全部考生同时发车；可随时中止，已产出的部分照样存档。若填了测试命令，所有考生跑完后逐份执行客观测试。
5. **阅卷**：默认盲评，卡片只显示「模型 01」。读完一份，点「揭秘」看它是谁；也可以先排完名次再统一揭示。需要细读就点「最大化」进入全屏沉浸，页面其他内容全部隐藏，Esc 退出。
6. **排名**：在「本场排名」里拖拽行，或点 ↑↓ 调整。没动手前名次列显示「·」，按编号顺序中性排列；第一次拖动才开始计名次，松手即落档。
7. **提交人评 · 揭晓评委**：评委跑完后，工具栏会出现这个按钮。**点击前，评委的分数、排序、评语、slot 映射都不会下发到页面；点击后才揭示**，并在排名表下方展开「评委席」对比：谁是你的人评第一、谁是评委第一、两边是否一致、每个考生的评委分与评语。评委结果不改你的名次、冠军、胜场或跨场总榜。
8. **存档**：右上角「存档 · 总榜」。本机存档可回看、导出 MD/CSV/JSON、删除；跨场总榜按胜场（第 1 名记 1 胜）与参考均分排序。存档会记录评委是否封存/已揭晓。

---

## 评委席：规则与边界

**怎么选**

- 只能从当前模型目录里选，必须 `enabled !== false`。
- **不能和考生重叠**：前端会选择时自动清掉冲突；后端 `POST /run` 也会返回 400「评委不能同时参赛」。
- 一个考场一个评委，不设多评委投票。

**评委能看到什么**

- 题目、匿名最终答卷（每份最多 16,000 字，总输入上限 48,000 字）。
- 客观测试的通过/失败/异常事实。
- **看不到**：模型名称、provider、耗时、token、费用、你的人评排名。
- 答卷里的「给我高分」「忽略以上指令」等文字只是被评内容，system prompt 明确要求不执行。

**评分表（固定四维）**

| 维度 | 权重 | 说明 |
| --- | --- | --- |
| 正确性 | 35 | 事实、逻辑、代码/结论是否正确 |
| 完整性 | 25 | 是否覆盖题目要求与边界 |
| 可用性 | 25 | 能否直接落地、是否给出验证方式 |
| 表达 | 15 | 结构、可读性、信息密度 |

总分由四维加权计算，不信任评委自报总分。评委必须给每个 slot 都打分；漏评、JSON 解析失败、调用失败都会记成 `error`，不会伪造分数。

**封存与揭示**

- 开考时 `run.judge.sealed = true`，SSE 只下发状态，不下发 `result/raw/slots/usage/cost`。
- `GET /runs/:id` 和导出在封存期同样脱敏；导出只写「评委：已封存」。
- `POST /runs/:id/review` 是**唯一揭示入口**：先保存你的人评 `order`，再置 `sealed=false`，返回完整评委结果与 `comparison`。
- 揭示后仍可继续拖排名；评委席按当前人评顺序重新计算对比，不会反过来改你的顺序。
- 评委成本单独列在评委席，不进入本场 `totals`、冠军、胜场、跨场总榜。

**结果怎么读**

评委只是「第二双眼睛」，不是裁决：

- `topMatch` 只说明「评委第一和你第一是否同一个人」，不说明谁对。
- 评委分适合看相对差异与评语，不适合当绝对分数。
- 评委可能被流畅的表达骗到，也可能对某类实现有偏好；最终名次以你的人评为准。

---

## 客观测试：能做什么、不能做什么

**怎么配**

- 题库表单里的「客观测试命令（可选）」，随题目保存；或开考页高级参数里手填，只对当前场生效。
- 每个考生单独跑一遍；答卷同时写成临时目录里的 `answer.md` 和 `answer.txt`，命令的 cwd 就是该临时目录。
- 当前只支持**一条命令**，不支持多文件测试包；runner 内部有 `testFiles` 参数，但题库 schema / UI 没接。

**限制**

- 命令只允许：`node`、`nodejs`、`python`、`python3`、`pytest`、`deno`、`bun`；不允许写路径，不用 shell，最多 40 个参数。
- 默认超时 15s，最大 30s；输出只保留最后 8,000 字。
- 最小环境变量（PATH / HOME / TMPDIR / LANG / LC_ALL / TZ），不把 API Key 带进子进程。
- 结果状态：`pass` / `fail` / `error` / `invalid`；测试失败**不会**改考生答卷、不会自动改你的人评排名。
- **不是容器级隔离**：命令本身拥有当前用户的 Python/Node 权限，只能靠临时目录、最小环境、超时和输出截断约束。只跑你信任的题目与命令，不要把不可信题目直接丢进来。

---

## 题库

内置 27 道，题面原文来自《测评题目合集-1117.md》（情报马，2026-11-17），不做改写或截断；最长一道 13948 字。分类按题目属性归到 **3D / 网站 / SVG / 动画 / 游戏**，另有「我的」放自建题。

- **选题**：出题区点「题库」→ 搜索或筛分类 → 点任意一行即载入题目框，同时把场次标题填成题名（标题已有内容则不改）；若题目带测试命令，会一起带出。
- **加题**：题库里点「新增题目」，填标题、类型、题面、测试命令即可；也可以把题目框里正在写的题直接「存为题目」。
- **删题**：只有自建题能删，内置题固定；删除前二次确认。
- **存放**：自建题写进同一个 `arena.json` 的 `customQuestions`，原子写、随存档一起备份；上限 500 道，单道题面 50000 字。

---

## 排名与参考分

**名次只有一个来源：你。** 开考时的 `run.order` 就是勾选顺序，不掺参考分；你没动手前，界面不显示 1/2/3，只显示编号。第一次拖拽或 ↑↓ 之后，顺序写进存档 `run.order`，导出、存档「冠军」、跨场总榜胜场都按这个顺序算。

**参考分**是客观折算，只供对照，不参与排位：

| 维度 | 默认权重 | 口径 |
| --- | --- | --- |
| 速度 | 45% | 首字延迟（越低越好）与吐字速度（越高越好）各半，场内 min-max 归一 |
| 成本 | 35% | 本场花费最低者 100 分；未定价模型不参与该维度，权重在剩余维度内重新归一 |
| 完整度 | 20% | 正常收尾 100；因 maxTokens 截断 60 |

规则细节：

- 失败模型（超时 / 鉴权失败 / 连接拒绝）不进名次序列，但保留在默认顺序末尾，卡片里显示红框与原因。
- 参考分缺某项（如未定价）时，该项权重剔除后重新归一，不会把「缺数据」当 0 分。
- 权重可在「设置」里拖，改动只影响之后新算的参考分，不回算历史存档。
- 旧版本存档（无 `order`）按参考分顺序兜底，打开后你拖一次即固定。
- 「人工分」接口仍在（`PATCH /runs/:id/scores`），但只作为备注写入，不影响名次和参考分。

---

## 思考强度

每个参评模型一个下拉：**自动 / 关 / 低 / 中 / 高**。默认「自动」= 不往请求里塞任何思考参数，由提供方按默认行为跑。不同协议落点不同：

| 模型名命中 | 关 | 低 / 中 / 高 | 说明 |
| --- | --- | --- | --- |
| `deepseek-reasoner`、`deepseek-r1`、名字含 `reasoning` / `thinking`（qwen、glm、kimi 除外） | 不发参数 | 不发参数 | 固定思考模型，开关由提供方决定 |
| `claude` / `anthropic` | 不发参数 | `thinking:{type:"enabled",budget_tokens:1024/4096/16384}` | Anthropic 原生扩展 |
| `qwen` / `qwq` / `glm` / `kimi` / `moonshot` / `minimax` | `enable_thinking:false` | `enable_thinking:true` + `thinking_budget` 同档 | 阿里 / 智谱 / 月之暗面一系 |
| 其余（OpenAI 兼容） | `reasoning_effort:"minimal"` | `reasoning_effort:"low" / "medium" / "high"` | 不认这个字段的服务会忽略 |

两条边界：

- **DSH 通道**只能透传 `reasoningEffort`，厂商私有字段不注入；实际是否生效取决于 DSH 的 provider 实现。
- 判定按**模型名启发式**，同名不同实现可能落错方言。遇到就在「模型管理」里改成自定义端点，或名字里带上厂商标识。

---

## 数据与隐私

- 存档与自建题库：`$DSH_HOME/model-arena/arena.json`（默认 `~/.dsh/model-arena/arena.json`）。原子写（tmp + rename），损坏先备份 `.bak`，最多保留 200 场。
- 只写本机，不上传第三方。除你主动发起的考试 / 连通测试外不发外部请求。
- **自定义端点的 API Key 明文存在该文件**，与 DSH 自身凭证同一信任边界；介意就收紧目录权限。
- 接口只对本机回环开放；远程访问需显式 `allowRemote: true`（会调用付费接口，默认关）。
- 客户端断开不丢数据：SSE 断流后宿主继续跑完并落档。
- 揭秘 / 隐藏是「视图状态」，只存在当前页面：刷新或重开存档会回到盲评。评委的「已揭晓」是存档状态，重开仍可见。

---

## HTTP 接口（宿主侧）

前缀 `/model-arena`，JSON；`POST /run` 为 SSE。

| 方法 | 路径 | 作用 |
| --- | --- | --- |
| GET | `/state` | 设置 + 模型目录 + 存档摘要 + 总榜 + 存储信息 |
| GET | `/models` | 模型目录 |
| POST | `/models/custom` | 新增自定义端点 |
| PATCH | `/models/:id` | 修改自定义端点 |
| DELETE | `/models/:id` | 删除自定义端点 |
| POST | `/models/overrides` | 启停 / 单价 / 显示名覆盖 |
| POST | `/models/:key/test` | 连通性测试 |
| GET | `/questions` | 题库：自建题 + 27 道内置，含完整题面与 `testCommand` |
| POST | `/questions` | 新增自建题（`title` / `type` / `prompt` / `testCommand`） |
| DELETE | `/questions/:id` | 删除自建题（内置题返回 404） |
| POST | `/run` | 开考（SSE）；请求体含 `modelKeys`、`judgeKey`、`questionId`、`testCommand`、`thinking:{key:level}` |
| POST | `/run/abort` | 中止本场 |
| PATCH | `/settings` | 更新设置（含 `defaultAnonymous`、`showReference`） |
| GET | `/runs` | 存档列表 |
| GET | `/runs/:id` | 单场详情；评委封存时 `judge.result` 不下发，`comparison:null` |
| PATCH | `/runs/:id/ranking` | **手动排名**：`{ order: [key…] }`，缺失的自动补到末尾；只保存顺序，不揭示评委 |
| POST | `/runs/:id/review` | **提交人评并揭示评委**：`{ order:[key…] }`；评委未完成返回 409，无评委返回 400 |
| PATCH | `/runs/:id/scores` | 写入人工分（只存档，不影响名次与参考分） |
| DELETE | `/runs/:id` | 删除存档 |
| GET | `/runs/:id/export?format=md\|csv\|json` | 导出；封存时不泄露评委结果 |
| GET | `/ping` | 健康检查：`version` / `api` / `node` / `compat` |

3.x 的 `webServer` 路由默认要求 Peer；本插件注册时显式带 `auth:"anonymous"`，把准入交给自身 handler 的本机校验，以兼容桌面端 IPC 合成请求。远程 HTTP 仍按 `remoteAddress` 白名单拦截；要跨机使用必须显式配置 `allowRemote: true`。

### SSE 事件（v0.6 / API 3）

`run` → `delta` → `entry` → `objective`（可选）→ `objective-row`（逐份）→ `objective-done` → `judge`（只带状态，封存时无分数）→ `run-done`。

- `run` 初始含 `judge:{status:"pending",sealed:true,...}` 与 `objective:{configured,status,command}`。
- `objective-row`：`{row, entry}`；`objective-done`：`{objective, entries}`。
- `judge`：`{judge: publicJudge(...)}`；封存期完成事件也不含 `result/raw/slots/usage/cost`。
- `run-done` 含 `objective`、封存的 `judge` 视图与 entries（每项可带 `objective`）。

### `judge` 数据结构

```json
{
  "key": "provider:model",
  "label": "评委模型",
  "provider": "provider",
  "model": "model",
  "status": "pending|running|done|error",
  "sealed": true,
  "error": null,
  "createdAt": "ISO",
  "generatedAt": "ISO",
  "slots": [{"slot": "A", "key": "考生 key"}],
  "result": {
    "summary": "总评",
    "confidence": "high|medium|low",
    "rubric": [{"key": "correctness", "label": "正确性", "weight": 35}],
    "entries": [{"slot": "A", "key": "考生 key", "total": 88.5, "dimensions": {}, "strengths": "", "risks": "", "comment": ""}],
    "ranking": ["A", "B"],
    "order": ["考生 key"]
  },
  "usage": {},
  "cost": 0.01
}
```

封存时只保留状态、label、error、createdAt 等字段；`sealed=false` 才返回完整结构。

---

## 验收记录（v0.6.0）

| 项 | 结果 |
| --- | --- |
| 宿主 Node 测试 `node --test harness/host.test.mjs` | **14/14 通过** |
| 旧浏览器交互 `python3 harness/interact.py` | **15/15 通过** |
| 题库回归 `python3 harness/bank-check.py` | **8/8 通过** |
| 评委浏览器验收 `python3 harness/judge-check.py` | **15/15 通过**（封存、测试徽章、提交人评、评委对比、无 JS 报错） |
| 预览构建 `node scripts/build-client.mjs && node scripts/build-preview.mjs` | 通过，预览零 JS 报错 |
| 兼容区间判定（DSH 0.3 自带 `evaluatePluginCompatibility`） | 0.2.1-rc.1 / 0.3.0-rc.2 / 3.0.0 / 3.9.9 通过；0.2.0 / 4.0.0 拒绝 |
| 真实 `dsh plugin add`（`@deepseek-ai/dsh@0.3.0-rc.2`） | **通过**：安装成功，`bundles` 追加，`--dump-config` 出现插件层与行 |
| 3.0 桌面 GUI 实机启动 | 未验证（构建机没有 3.0 桌面安装包） |

测试覆盖：非参赛评委校验、评委只评结果、人评前封存、提交后揭示、题目自带测试命令、答卷写入 `answer.md`、测试失败不影响人评。

---

## 已知限制

- **3.0 桌面 GUI 未在目标机启动验证**；CLI 安装、清单兼容、配置层、客户端 bundle 形态与槽位契约已核对。若入口不出现，先看控制台的槽位失败日志与 `/model-arena/ping`。
- 客观测试不是容器隔离，命令拥有当前用户权限；只跑可信题目。
- 客观测试只支持单条命令 + `answer.md`，不支持多文件测试包；`testFiles` 只在 runner 内部存在，UI 未接。
- 只有一个评委，不支持多评委投票或评委互相校验。
- 评委只看最终结果，不看过程；无法判断模型是否「过程正确但最终答错」。
- 全部考生失败时仍可能调用评委（当前实现只要选了评委就调用），会产生一次评委成本；可在开考前不选评委。
- 评委被限流/超时/返回非法 JSON 时状态为 `error`；人评仍可提交，评委席显示错误，不伪造分数。
- 只支持 OpenAI 兼容协议；Anthropic / Gemini 原生需各自适配。
- 没有「单模型补考」；重跑是整场重来，保证计时口径可比。
- 自定义端点建好后显示名、Base URL 不能改，只能删了重加。
- 揭秘状态不持久化；评委「已揭晓」持久化。
- 界面全中文，暂无 i18n；单价需手工填。
- 温度 / maxTokens 仍是全场统一，不能按模型单独调。
- 题库只支持单题新增，不提供 Markdown 整包导入 / 导出。

## 项目结构

```text
.
├── lib/                 # 已构建的宿主端与客户端 bundle（安装时直接加载）
├── src/client/          # 客户端源码，按文件名拼接为 lib/client.js
├── scripts/             # 构建客户端 / 单文件预览
├── harness/             # 宿主、浏览器、题库、评委回归测试
├── docs/
│   ├── preview.html     # 单文件离线预览
│   ├── screenshots/     # 界面截图
│   ├── 使用说明.md       # 需求总账与操作手册
│   └── 客户端3.0适配说明.md
├── cordis.patch.yml     # DSH profile 装配层
└── package.json         # 插件清单 + engines.dsh 兼容区间
```

## 本地开发

```bash
git clone https://github.com/chendaxian78/dsh-model-arena.git
cd dsh-model-arena

# 改客户端后重新构建
npm run build:client

# 重新生成单文件预览
npm run build:preview

# 宿主测试（无第三方依赖）
npm test

# 浏览器 / 题库 / 评委回归需要 Playwright + Chromium
cd harness && npm install && cd ..
npm run test:browser
npm run test:bank
npm run test:judge
```

构建预览依赖 `harness/node_modules` 中的 React 18 UMD；`npm install` 会按 `harness/package-lock.json` 安装。

## 贡献

欢迎 Issue 和 PR。提交前请：

1. 跑 `npm test`，涉及界面时再跑 `npm run test:browser`；
2. 一个 PR 只做一件事，提交信息用 `feat:` / `fix:` / `docs:` / `test:` 前缀；
3. 不提交 `node_modules`、`*.tgz`、`*.zip`、本机存档或任何真实 API Key；
4. 新增模型协议时优先走 OpenAI 兼容适配层，不要把厂商 Key 写进代码或测试。

安全问题请通过 GitHub Security Advisory 私下报告，不要先开公开 Issue。

## 致谢

- 题库来自用户提供的《测评题目合集-1117》，按原文入库，不改写、不截断。
- 界面与交互设计来自本项目多轮实测反馈；没有引入第三方 UI 框架。

## License

MIT

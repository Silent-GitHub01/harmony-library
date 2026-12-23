---
name: harmony-library
version: 1.0.0
description: "oh-story 完整 fork + audit/patchwork 吸收的一体化网文写作技能包。第一步 100% 复制 oh-story 14 个 skill 作为底座（长篇/短篇写作、扫榜、拆文、封面、发布、去味、审查、导入、部署、浏览器、主路由），第二步吸收 story-audit（机械巡检）与 story-patchwork（可视化校补）为两个新子 skill，共 16 个子 skill 物理自包含，不依赖外部 oh-story。触发方式：/harmony-library、/harmony、/story、/story-*、「我想写小说」「审计一下」「校补台」。"
metadata: {"openclaw":{"source":"local","forked_from":"https://github.com/zenstory-ai/oh-story v0.14.0"}}
agent_created: true
---

# harmony-library：oh-story 一体化 fork 技能包（16 子 skill）

## 三步构建（已完成）

| 步骤 | 动作 | 产物 |
|---|---|---|
| **第一步·100% 复制 oh-story 底座** | 物理复制 `oh-story/skills/` 全部 14 个子 skill 到 `harmony-library/skills/`，frontmatter name 与 references 与 scripts 全部原样保留 | `skills/{browser-cdp, story, story-cover, story-deslop, story-import, story-long-analyze, story-long-scan, story-long-write, story-publish, story-review, story-setup, story-short-analyze, story-short-scan, story-short-write}` |
| **第二步·吸收 audit + patchwork** | 物理复制用户级外挂 `~/.workbuddy/skills/story-audit` 与 `~/.workbuddy/skills/story-patchwork` 为本包第 15、16 个子 skill，脚本与 SKILL.md 原样保留 | `skills/story-audit`、`skills/story-patchwork` |
| **第三步·输出 harmony-library** | 本文件作为顶层路由入口，统一 16 个子 skill 的触发、路由、协同关系，不重复子 skill 内容 | 本 SKILL.md |

## 技能定位

**harmony-library 是 oh-story v0.14.0 的完整自包含 fork**：把 oh-story 14 个 skill 物理复制为本包内部子 skill，再吸收原外挂的 story-audit（机械巡检）与 story-patchwork（可视化校补）两个补充 skill，合成一个 16 子 skill 的网文写作一体化技能包。本包不依赖外部 oh-story 仓库，所有 references、scripts、agent 模板都在本包内自包含。

**与原 oh-story 的关系**：
- **同源 fork**：14 个子 skill 的 frontmatter `metadata.openclaw.source` 仍指向 `github.com/zenstory-ai/oh-story`（溯源信息不改）
- **完全兼容**：子 skill 的 name、触发词、references 路径、scripts 接口全部与 oh-story 原版一致
- **不依赖外部**：本包运行时只读自身 `skills/<name>/` 目录，不回查 `NovelEdit/oh-story/`
- **可独立部署**：本包可作为 oh-story 的替代品部署，原有 `/story-*` 触发词全部保留；新增 `/harmony-library` `/harmony` 作为包级入口

## 适用范围

- **长篇**：oh-story 标准结构（`正文/` + `追踪/` + `设定/`，或万域龙主式 `03_正文存稿/` 分弧子目录）
- **短篇**：单文件结构（`正文.md` 或 `正文.txt`）
- **宿主**：Claude Code / OpenCode / Codex / OpenClaw / Antigravity / ZCode / Reasonix 七端通用（与 oh-story 同）
- **不支持**：非中文小说项目、无正文根的纯设定/大纲项目

## 触发条件

| 触发 | 路由到 | 说明 |
|---|---|---|
| `/harmony-library`、`/harmony`、裸调用 | 本顶层 SKILL.md | 包级入口，按下方路由表分发 |
| `/story`、`/story dashboard`、`/网文` | `skills/story/SKILL.md` | oh-story 原主路由（保留） |
| `/story-long-write`、长篇相关 | `skills/story-long-write/SKILL.md` | oh-story 原 skill |
| `/story-short-write`、短篇相关 | `skills/story-short-write/SKILL.md` | oh-story 原 skill |
| `/story-long-analyze`、长篇拆文 | `skills/story-long-analyze/SKILL.md` | oh-story 原 skill |
| `/story-short-analyze`、短篇拆文 | `skills/story-short-analyze/SKILL.md` | oh-story 原 skill |
| `/story-long-scan`、长篇扫榜 | `skills/story-long-scan/SKILL.md` | oh-story 原 skill |
| `/story-short-scan`、短篇扫榜 | `skills/story-short-scan/SKILL.md` | oh-story 原 skill |
| `/story-review`、`/审查` | `skills/story-review/SKILL.md` | oh-story 原 skill（多视角语义审稿） |
| `/story-deslop`、`/去AI味` | `skills/story-deslop/SKILL.md` | oh-story 原 skill（去 AI 味改稿） |
| `/story-publish`、发布准备 | `skills/story-publish/SKILL.md` | oh-story 原 skill |
| `/story-cover`、封面 | `skills/story-cover/SKILL.md` | oh-story 原 skill |
| `/story-setup`、环境部署 | `skills/story-setup/SKILL.md` | oh-story 原 skill |
| `/story-import`、导入小说 | `skills/story-import/SKILL.md` | oh-story 原 skill |
| `/browser-cdp`、浏览器操控 | `skills/browser-cdp/SKILL.md` | oh-story 原 skill |
| `/story-audit`、`/审计`、`/巡检`、`/断点`、「审计一下」「检查一致性」「人物声线」「写到哪了」 | `skills/story-audit/SKILL.md` | **吸收的新子 skill**（机械巡检三脚本） |
| `/story-patchwork`、`/校补台`、「可视化校补」「划词改稿」 | `skills/story-patchwork/SKILL.md` | **吸收的新子 skill**（可视化校补台） |

能明确匹配就直接调用对应子 skill；匹配不上时只问缺的那一项。裸调用 `/harmony-library` 时，给四个白话选项：「开一本长篇或接着写」→ `story-long-write`；「写一篇短篇」→ `story-short-write`；「审计/校补/去味」→ 列 `story-audit` `story-patchwork` `story-deslop` 三选；「更多（拆书、扫榜、导入旧稿、审稿、封面、发布）」→ 再列进阶项。

## 16 个子 skill 全景

| # | 子 skill | 能力 | 来源 |
|---|---|---|---|
| 1 | `story` | 主路由入口（oh-story 原路由表） | oh-story fork |
| 2 | `story-long-write` | 长篇规划/写作/续写 | oh-story fork |
| 3 | `story-short-write` | 短篇写作（盐言/七猫/番茄短篇） | oh-story fork |
| 4 | `story-long-analyze` | 长篇拆文（黄金三章/逐章摘要） | oh-story fork |
| 5 | `story-short-analyze` | 短篇拆文（五段节奏/付费卡点） | oh-story fork |
| 6 | `story-long-scan` | 长篇扫榜（起点/番茄/晋江/七猫） | oh-story fork |
| 7 | `story-short-scan` | 短篇扫榜（知乎盐言/番茄短故事） | oh-story fork |
| 8 | `story-review` | 多视角总编审稿（只诊不改） | oh-story fork |
| 9 | `story-deslop` | 去 AI 味与文字精修（默认改稿） | oh-story fork |
| 10 | `story-publish` | 发布准备（平台建书资料） | oh-story fork |
| 11 | `story-cover` | 封面生成与提示词设计 | oh-story fork |
| 12 | `story-setup` | 环境部署与基础设施 | oh-story fork |
| 13 | `story-import` | 逆向导入已有小说 | oh-story fork |
| 14 | `browser-cdp` | Chrome 浏览器 CDP 控制 | oh-story fork |
| 15 | `story-audit` | 机械巡检：人物声线/追踪自检/断点续写 | **吸收**（原 `~/.workbuddy/skills/story-audit`） |
| 16 | `story-patchwork` | 可视化校补台：划词改写/三档回滚/脏章感知 | **吸收**（原 `~/.workbuddy/skills/story-patchwork`） |

## 输入输出规范

**包级入口**（本 SKILL.md）：只接收"路由意图"，不做实际处理。输入是用户的自然语言或 slash 命令，输出是路由到具体子 skill 的 dispatch 指令。

**子 skill 各自的 IO 规范**：保持 oh-story 原版与 audit/patchwork 原版的接口不变，详见各子 skill 的 `SKILL.md`：

| 子 skill | 关键 IO |
|---|---|
| `story-long-write` / `story-short-write` | 写作 SOP（状态机 DRAFT→APPROVED）、章节定稿流水线 |
| `story-review` | full/lean/solo 三模式、Findings Schema、平台 rubric |
| `story-deslop` | 三层扫描（表达/用笔/局部因果）、`check-ai-patterns.js` 脚本 |
| `story-audit` | 三脚本 CLI：`tracking_audit.mjs` `check_character_voice.mjs` `resume_check.mjs`（均支持 `--project --body-dir --json`） |
| `story-patchwork` | HTTP server `127.0.0.1:5113`、台账 `.story/work/校补/台账.json`、脏章 `.story/patchwork-dirty.json` |
| `story-setup` | 部署标记 `.story-deployed`、`agents_version=51` |
| 其余子 skill | 见各子 skill SKILL.md |

**统一工作区约定**（16 个子 skill 共享，与 oh-story 完全一致）：
- 派生资料根：`{书目录}/.story/`
- 状态目录：`{书目录}/追踪/`
- 正文根：`{书目录}/正文/` 或 `{书目录}/03_正文存稿/`（分弧子目录）
- 设定根：`{书目录}/设定/`
- 活跃书标记：`{项目根}/.active-book`
- 部署标记：`{项目根}/.story-deployed`（`agents_version: 51`）
- 副本目录排除：`DEFAULT_EXCLUDE_DIRS = ["人工审订稿","备份","旧稿","存档","bak","backup","temp","tmp"]`，书目录 `.scan-exclude` 可覆盖
- 章名正则：`第\d+章[-_].*\.(md|txt)`

## 核心能力

**包级总览**（不展开子 skill 细节）：

- **写作轨道**：`story-long-write`（长篇）+ `story-short-write`（短篇），完整 SOP 与状态机
- **调研轨道**：`story-long-scan` + `story-short-scan`（扫榜）+ `story-long-analyze` + `story-short-analyze`（拆文）
- **审稿轨道**：`story-review`（语义审稿·只诊不改）+ `story-deslop`（去 AI 味·默认改稿）
- **巡检轨道（吸收新增）**：`story-audit`（机械巡检：人物声线/追踪自检/断点续写）+ 项目自有 `consistency_check.py`（专名/AI味/格式/句式/章名，与 oh-story `story-review/scripts/check-degeneration.js` `check-ai-patterns.js` 并列）
- **校补轨道（吸收新增）**：`story-patchwork`（可视化划词改写 + 三档回滚 + 脏章感知）
- **工程轨道**：`story-setup`（部署）+ `story-import`（导入）+ `story-publish`（发布）+ `story-cover`（封面）+ `browser-cdp`（浏览器）
- **路由轨道**：`story`（oh-story 原主路由，保留兼容）

**黄金顺序**（与 oh-story 一致 + 吸收的两块增量）：

1. `/story-review`（诊剧情/逻辑，只诊不改）
2. 项目 `consistency_check.py` + `/story-audit`（机械巡检全维度：专名/AI味/格式/句式/章名 + 人物声线/追踪自检/断点）
3. `/story-deslop`（自动去 AI 味改稿）
4. `/story-patchwork`（人工可视化精修，划词改写 + 三档回滚）
5. `/story-long-write` 续写下一章（先读 patchwork 脏章改后正文）

## 处理流程（包级路由四步）

### Phase 1：识别意图

读用户输入，按触发条件路由表匹配子 skill。明确点"长篇/短篇/拆文/扫榜/审稿/去味/封面/发布/导入/部署/浏览器/审计/校补"任一关键词，直接路由到对应子 skill。看不出意图时问一句"这次要做什么"，给四个白话选项。

### Phase 2：判定书目录

与 oh-story `skills/story/SKILL.md` 的"书目录判定"完全一致：`.active-book` 指向 → 4 层内查找含 `正文/`+`追踪/` 的目录 → 没找到时按目标子 skill 的环境检查继续，需初始化时跑 `story-setup`。

### Phase 3：dispatch 到子 skill

调用目标子 skill 的 SKILL.md，透传用户意图、书目录路径、当前宿主上下文。子 skill 按自身 Phase 流程执行，本包级入口不再干预。

### Phase 4：子 skill 间衔接

子 skill 完成后，按 oh-story 原版的"流程衔接"约定转交下一个子 skill（例如 `story-review` 完 → 转 `story-deslop`；`story-audit` 命中追踪不一致 → 转 `story-long-write`；`story-patchwork` 脏章 → `story-long-write` 续写前先读改后正文）。本包级入口不额外定义衔接规则，全部沿用 oh-story 与 audit/patchwork 原 SKILL.md 的衔接声明。

## 与 oh-story 的兼容关系

### 1. 100% fork（第一步已落地）

- 14 个子 skill 物理复制完成，`skills/{name}/SKILL.md` + `references/` + `scripts/` 全部原样保留
- frontmatter `name`、`version`、`description`、`metadata.openclaw.source` 全部不改（溯源信息保留）
- 子 skill 内部的 references 路径、scripts 接口、agent 模板引用全部与 oh-story 原版一致
- 本包运行时不回查 `NovelEdit/oh-story/`，所有资源在本包内自包含

### 2. 吸收新增（第二步已落地）

- `skills/story-audit/`：从 `~/.workbuddy/skills/story-audit` 物理复制，三脚本 `tracking_audit.mjs` `check_character_voice.mjs` `resume_check.mjs` + SKILL.md + P4 自报数字清单全部保留
- `skills/story-patchwork/`：从 `~/.workbuddy/skills/story-patchwork` 物理复制，`server.mjs` + `index.html` + SKILL.md 全部保留
- 两个新子 skill 的 frontmatter name 保持 `story-audit` / `story-patchwork`，与原外挂同名（兼容期可并存，决定下线时用 `skill_management` 禁用原外挂）

### 3. 无能力缺失或重复实现

| 能力 | 归属子 skill | 是否重复 |
|---|---|---|
| 专名 / AI 味 / 人名漂移 / 元标记 / 格式 / 句式节奏 / 章名查重 | 项目自有 `consistency_check.py`（如 `万域龙主/scripts/`）；oh-story 侧由 `story-review/scripts/check-degeneration.js` `check-ai-patterns.js` 承担轻量检测 | 不重复（本包不另造） |
| 多视角语义审稿 | `skills/story-review`（oh-story fork） | 唯一实现 |
| 去 AI 味自动改稿 | `skills/story-deslop`（oh-story fork） | 唯一实现 |
| 长篇/短篇写作续写 | `skills/story-long-write` / `story-short-write`（oh-story fork） | 唯一实现 |
| 人物在场度 / 口头禅漂移 | `skills/story-audit`（吸收） | 唯一实现 |
| 追踪状态自检 / 章号字数对账 | `skills/story-audit`（吸收） | 唯一实现 |
| 断点续写检测 | `skills/story-audit`（吸收） | 唯一实现 |
| 可视化划词改写 / 三档回滚 | `skills/story-patchwork`（吸收） | 唯一实现 |
| 脏章感知（patchwork-dirty） | `skills/story-patchwork`（吸收），`story-audit` 只读共享 | 唯一实现 |
| 封面 / 发布 / 导入 / 部署 / 浏览器 | `skills/story-cover` / `story-publish` / `story-import` / `story-setup` / `browser-cdp`（oh-story fork） | 唯一实现 |

### 4. 与原外挂 skill 的并存处置

- 原 `~/.workbuddy/skills/story-audit/` 与 `~/.workbuddy/skills/story-patchwork/` **不强制下线**，保留作为兼容期回退
- 本包内 `skills/story-audit/` 与 `skills/story-patchwork/` 是物理副本，不依赖原外挂路径
- 决定下线原外挂时，用 `skill_management` 禁用即可，不影响本包运行
- 若同时启用原外挂与本包，同名 skill 触发时由宿主按加载顺序决定命中哪个；建议下线原外挂以避免歧义

## 原有优化能力的承接方式

### story-audit 全量吸收（第二步）

| 原 story-audit 能力 | 承接到 | 改动 |
|---|---|---|
| `tracking_audit.mjs`（状态对账） | `skills/story-audit/scripts/tracking_audit.mjs` | 原样复制 |
| `check_character_voice.mjs`（人物声线） | `skills/story-audit/scripts/check_character_voice.mjs` | 原样复制 |
| `resume_check.mjs`（断点续写） | `skills/story-audit/scripts/resume_check.mjs` | 原样复制 |
| P4 自报数字核对清单 | `skills/story-audit/SKILL.md` §P4 | 原样保留 |
| 三种角色卡格式自动检测 | `skills/story-audit/SKILL.md` | 原样保留 |
| 退出码语义（0/1/2） | `skills/story-audit/SKILL.md` | 原样保留 |

### story-patchwork 全量吸收（第二步）

| 原 story-patchwork 能力 | 承接到 | 改动 |
|---|---|---|
| `server.mjs`（oh-story 适配版校补台） | `skills/story-patchwork/scripts/server.mjs` | 原样复制 |
| `index.html`（前端） | `skills/story-patchwork/scripts/index.html` | 原样复制 |
| 章名正则 / `--body-dir` / 递归扫描 / 短篇 fallback | `skills/story-patchwork/SKILL.md` | 原样保留 |
| 副本目录排除（`DEFAULT_EXCLUDE_DIRS` + `.scan-exclude`） | `skills/story-patchwork/SKILL.md` + server.mjs | 原样保留 |
| 三档回滚（单条/撤销最近/整篇恢复） | `skills/story-patchwork/SKILL.md` | 原样保留 |
| 首次整篇备份 + 保护快照 | `skills/story-patchwork/SKILL.md` + server.mjs | 原样保留 |
| 脏章标记 `.story/patchwork-dirty.json` | `skills/story-patchwork/SKILL.md` + server.mjs | 原样保留 |
| 原子写正文（tmp + rename） | server.mjs | 原样保留 |
| Host 头校验 + 127.0.0.1 only | server.mjs | 原样保留 |

### oh-story 14 skill 全量 fork（第一步）

| 维度 | 是否复制 | 改动 |
|---|---|---|
| 每个 skill 的 `SKILL.md` | ✅ 全部复制 | 不改（frontmatter name/version/description/metadata 原样） |
| 每个 skill 的 `references/` | ✅ 全部复制 | 不改（按时刻读的细分文档原样） |
| 每个 skill 的 `scripts/` | ✅ 全部复制 | 不改（运行时工具原样） |
| 每个 skill 的 agent 模板（若有） | ✅ 全部复制 | 不改 |
| `agents_version` 体系 | ✅ 沿用 `51` | 不改（与 oh-story v0.14.0 同步） |
| marketplace.json | ❌ 不复制 | 本包是用户级 skill，不走 plugin marketplace 注册；若需作为 plugin 分发，另建 marketplace.json |

## 限制与待办

- 本包作为 WorkBuddy 用户级 skill（`~/.workbuddy/skills/harmony-library/`），顶层 SKILL.md 是唯一包级入口；子 skill 的 `/story-*` slash 命令能否被宿主直接触发取决于宿主的 skill 发现机制（递归发现则可，扁平发现则只能通过 `/harmony-library` 路由）
- 若需子 skill 也能直接 `/story-long-write` 等触发，需另注册为 WorkBuddy plugin（参考 oh-story `marketplace.json`）或在 `~/.workbuddy/skills/` 下为每个子 skill 建符号链接——后者会与原外挂 `story-audit` `story-patchwork` 同名冲突，建议先下线原外挂
- 原 `story-audit` 与 `story-patchwork` 外挂保留兼容期，决定下线时用 `skill_management` 禁用
- oh-story 自身的后续版本更新（v0.15+）不会自动同步到本包 fork；如需同步，重跑第一步 `cp -r oh-story/skills/* harmony-library/skills/`（注意保留本包对 audit/patchwork 的吸收）

## 流程衔接

**流水线**：长篇 / 短篇 ｜ **位置**：包级路由入口

- 写作：`/story-long-write` `/story-short-write`（oh-story fork）
- 调研：`/story-long-scan` `/story-short-scan` `/story-long-analyze` `/story-short-analyze`（oh-story fork）
- 审稿：`/story-review`（oh-story fork，只诊不改）
- 去味：`/story-deslop`（oh-story fork，默认改稿）
- 巡检：`/story-audit`（吸收，机械巡检三脚本）+ 项目自有 `consistency_check.py`
- 校补：`/story-patchwork`（吸收，可视化划词改写）
- 工程：`/story-setup` `/story-import` `/story-publish` `/story-cover` `/browser-cdp`（oh-story fork）
- 路由：`/story`（oh-story 原主路由，保留兼容）+ `/harmony-library`（本包包级入口）

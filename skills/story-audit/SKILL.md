---
name: story-audit
version: 1.0.0
description: "网文项目机械巡检工具集：状态对账（正文vs追踪/字数/patchwork-dirty）、人物声线一致性（在场度+口头禅漂移）、断点续写检测。补 oh-story consistency_check 未覆盖的'人物声线'与'追踪自检'维度。触发方式：/story-audit、/story 审计、「审计一下」「检查一致性」「写到哪了」「人物声线」。"
metadata: {"openclaw":{"source":"https://github.com/Silent-GitHub01/oh-story"}}
agent_created: true
---
# story-audit：网文项目机械巡检

**定位**：补 oh-story `consistency_check` 未覆盖的两个机械检查维度——**人物声线一致性**与**追踪状态自检**；外加断点续写检测。只读巡检，不改正文不改追踪。

**与既有工具分工**：
- `consistency_check.py`：专名/AI味/人名漂移/元标记/格式/句式节奏/章名查重（oh-story 既有）
- `/story-review`：多视角语义审稿（卖点/毒点/OOC/伏笔一致性）
- `/story-deslop`：去 AI 味文字精修
- **本 skill**：机械巡检人物在场度/口头禅漂移 + 正文与追踪状态对账 + 断点检测——consistency_check 与 story-review 都不做的维度

## 三脚本

### 1. 状态对账（`scripts/tracking_audit.mjs`）

对账正文与项目状态一致性：章号连续性（缺号/重号）、字数异常（`--min/--max` 指定范围）、patchwork-dirty 未同步项、tracking-state last_committed vs 正文实际最大章号、mtime 异常（手工改过未 commit 的线索）。

```bash
node {skillBaseDir}/scripts/tracking_audit.mjs --project "<书目录>" --body-dir 03_正文存稿 [--min 2100 --max 2300] [--json]
```
- 退出码：0=一致，1=有不一致（只报告），2=错误
- 有 `追踪/_tracking-state.json`（oh-story）启用全功能对账；有 `02-写作计划.json`（chinese-novelist）启用计划状态对账（chapters[].status vs 正文 + wordCount 比对）；两者皆无则退化正文完整性 + dirty 对账
- **字数口径自动**：有 02-写作计划.json 用汉字数（与 chinese-novelist check_chapter_wordcount 一致），否则去空白（与 oh-story storyctl 一致）
- 同时读 `.story/patchwork-dirty.json`（oh-story story-patchwork）与 `校补记录/校补台账.json`（chinese-novelist 原版 patchwork）统计校补痕迹
- 副本目录排除（与 oh-story `DEFAULT_EXCLUDE_DIRS` 对齐 + `.scan-exclude` 覆盖）

### 2. 人物声线（`scripts/check_character_voice.mjs`）

解析角色卡 → 扫正文统计每角色在场度（出场章/章均提及）+ 口头禅命中 → 标主角缺席与口头禅漂移。

```bash
node {skillBaseDir}/scripts/check_character_voice.mjs --project "<书目录>" --body-dir 03_正文存稿 \
  (--characters-file 人物总档案.txt | --characters-dir 设定/角色) [--drift-window 10] [--json]
```
- 支持三种角色卡格式：
  - **chinese-novelist 单文件**（`--characters-file`）：`## 名字 —— 定位` + `- **说话风格**：` 含引文口头禅
  - **harmony-novel 单文件**（`--characters-file`）：`【名字】` + `- 口头禅/习惯：` 行
  - **oh-story 多文件**（`--characters-dir`）：`# 名字` + `## 别名` 表 + `## 档案`
- 格式自动检测（按文件内容分流）
- 主角（archetype=protagonist）每章缺席标 `protagonist_absent`
- 口头禅连续 N 章零命中标 `voice_drift`（N 默认 10，`--drift-window` 覆盖）
- 称号型角色（含括号注释如"剑灵（无名）"）自动去括号增搜（"剑灵"）
- **已知限制**：口头禅字段若是动作描述（如"思考时会摩挲左手指节"）难机械匹配，标"无可搜关键词"；角色卡无结构化口头禅字段时（oh-story 标准格式）口头禅检测自动跳过，只做在场度

### 3. 断点续写检测（`scripts/resume_check.mjs`）

检测项目写到哪、上次中断在哪，供 `/story-long-write` 裸调用时的断点提示。不自动续写。

```bash
node {skillBaseDir}/scripts/resume_check.mjs --project "<书目录>" --body-dir 03_正文存稿 [--json]
```
- 输出：最新章号 + 最新 mtime 章 + patchwork-dirty 未同步章 + tracking last_committed + **02-写作计划.json 状态/完成数/阻断章** + 建议续写章号
- 建议续写章：02-写作计划.json 第一个非 completed 章优先，否则 tracking lastCommitted+1，否则 latestN+1
- 有 patchwork-dirty 时提示"续写前先读改后正文"

## P4：自报数字核对检查清单（提示词级）

审稿或去味时，**必查正文自报数字与事实一致性**（机械检查难实现，靠人工/Agent 复核）：

- [ ] 正文中任何"自报数字"（"密旨只有八个字""四枚子""九片印""三十七人"）必须实地数一遍——引文几字数几字，列了几物数几物
- [ ] 自报数字与设定事实词典登记一致（如设定"实握八片"，正文不得写"九片"）
- [ ] 自报数字与到章应兑现的伏笔一致（如伏笔登记"三十七人名单"，正文写"三十三人"须核实是否有意）
- [ ] 时间线自报数字（"三百年前""十年流浪""第五天"）与设定时间锚一致

> 来源：chinese-novelist `chapter-checklist.md` 阶段 C-11 纪律，oh-story consistency_check 未机械实现，作为审稿清单条目吸收。发现不一致时转 `/story-review` 或 `/story-long-write` 修剧情。

## 流程衔接

**流水线：** 长篇/短篇 ｜ **位置：** 巡检（与 consistency_check 并列）
- 写完机械扫描：`consistency_check.py` + **本 skill** ｜ 审查：`/story-review` ｜ 去味：`/story-deslop` ｜ 校补：`/story-patchwork`
- 续写前断点检测：本 skill `resume_check` → `/story-long-write`

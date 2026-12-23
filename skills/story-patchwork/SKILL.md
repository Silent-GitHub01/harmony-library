---
name: story-patchwork
version: 1.0.0
description: "可视化校补台：在浏览器里划选正文词句 → 右键或浮钮校补 → 行内改写 → 落到 正文/*.md|*.txt，带逐条台账、单条回滚、撤销最近一次、整篇恢复与首次全备份。只监听 127.0.0.1，正文是唯一事实源，台账/备份是派生资料。触发方式：/story-patchwork、/story 校补台、「校补台」「可视化校补」「划词改稿」。"
metadata: {"openclaw":{"source":"https://github.com/Silent-GitHub01/oh-story"}}
agent_created: true
---
# story-patchwork：可视化校补台

**定位**：补 `/story-deslop` 改稿链路缺的那块——让作者本人在浏览器里划词改一句、随时回滚，不用整段重写、不用记改了哪里。deslop 管自动诊断与 AI 味脚本判定，本 skill 只管"把人工改动安全落到正文文件并留可逆台账"。

**与既有工具的分工**：
- `/story-deslop`：脚本扫描 AI 味 + 派 narrative-writer 自动改稿，整文件备份到 `.story/work/去味原稿/`
- `/story dashboard`：本地只读工作台浏览书稿（已有），全文件级冲突保护编辑
- **本 skill**：行级选中→改写→台账回滚，专做人工轻量修订的可逆落地；备份统一到 `.story/work/校补/`

## 启动

```bash
node "{skillBaseDir}/scripts/server.mjs --project "<书目录绝对路径>" [--body-dir 正文] [--port 5113]
```

- `--project`：书目录（含 `正文/` 或 `03_正文存稿/` 等正文根）。省略则取当前工作目录。
- `--body-dir`：正文根目录名，默认 `正文`。万域龙主用 `03_正文存稿`；递归扫描含子目录（分弧结构自动识别）。**短篇单文件**：`--body-dir` 指向的目录无 `第NN章` 文件时，自动 fallback 到 `{project}/正文.md` 或 `正文.txt`，整文件作为虚拟第 1 章。
- `--port`：默认 5113。已运行会报 EADDRINUSE，换端口即可。
- 必须后台启动（`--detach` 暂未实现，用 Bash `run_in_background` 或 `&` 脱壳），否则阻塞会话。启动后把打印的 `http://127.0.0.1:5113/` 发给作者即可。

**章名约定**：支持 `第NN章[-_]标题.{md|txt}`（连字符或下划线、.md 或 .txt 均可）。同章号多文件取第一个并列出警告。**副本目录排除**：默认排除 `人工审订稿/备份/旧稿/bak/backup` 等已知重复副本目录（与 oh-story `consistency_check` 的 `DEFAULT_EXCLUDE_DIRS` 对齐），可在书目录 `.scan-exclude` 文件覆盖（每行一个目录名）。

## 数据模型与产物位置

所有派生资料在 `{书目录}/.story/` 下，与 oh-story 工作区同根：

| 产物 | 路径 | 说明 |
|---|---|---|
| 正文（唯一事实源） | `{body-dir}/第NN章[-_]标题.{md\|txt}` | 不动结构，只行内替换 |
| 校补台账 | `.story/work/校补/台账.json` | `{version, revisions:[{id,chapter,file,at,start,end,old,new,backupId,rolledBackAt}], backups:[{id,chapter,file,hash,at,reason,chars}]}` |
| 原文备份 | `.story/work/校补/备份/第NNN章-标题/{时间戳}_{hash}.md` | **每章只在首次校补前整篇备份一次**，之后改多少次都不再新增 |
| 恢复前保护快照 | `.story/work/校补/备份/第NNN章-标题/_恢复前/{时间戳}.md` | 整篇恢复前另存，不计入备份清单 |
| 脏章标记 | `.story/patchwork-dirty.json` | `{chapters:[{n,title,lastRevisionAt,liveRevisions}], updatedAt}` |

## 交互流程

1. 作者打开 `http://127.0.0.1:5113/` → 左栏列章 → 点章 → 主区渲染正文（宋楷排版，段内 `cursor:text`）
2. 鼠标选中词句 → 选中处浮出「校补」钮，或右键「校补…」
3. 段下弹出改写卡：显示原文 → textarea 输入新文字 → 「替换」
4. 替换前：首次自动整篇备份本章原文；`expected` 与正文切片不符则 409 拒绝（正文被外部改过，提示刷新重选）
5. 替换后：原子写正文 → 台账追加一条 revision → 脏章标记更新 → 正文回到刚改位置高亮
6. 右侧台账面板：逐条 diff（del 红 / ins 绿）+ 单条「回滚」；备份列表「恢复」（恢复前另存保护快照）
7. 顶栏「撤销最近一次」一键回滚本章最新校补

**三档回滚**：
- 单条回滚（`/api/rollback`）：还原指定 revision，正文里找不到改后文字（被后续改动覆盖）时 409 提示改用整篇恢复
- 撤销最近一次（`/api/undo`）：等价于回滚本章最新未回滚 revision
- 整篇恢复（`/api/restore`）：从首次原文备份整篇覆盖，恢复前另存 `_恢复前/` 保护快照

## 与 oh-story 写作流的衔接（脏章感知）

校补台改过正文后，`.story/patchwork-dirty.json` 记录脏章列表与活跃 revision 数。作者接着 `/story-long-write 写第N章` 或 `/story-deslop` 进入该章时，写作流应：
1. 读 `.story/patchwork-dirty.json`，发现该章 `liveRevisions>0`
2. **先读改后的正文**（chinese-novelist SKILL.md L44 纪律：人工校补后的措辞视为新文风基准）
3. 更新 `追踪/_tracking-state.json` 的事实锁、伏笔、角色状态、时间线（若校补涉及事实变更）
4. 校补台账的 `old`/`new` 字段可作为事实变更定位依据

> 本 skill 只负责改正文 + 写脏章标记，不主动改追踪状态——追踪同步由写作 skill 在下次进入该章时按上述纪律执行。

## 安全约束

- 只监听 `127.0.0.1`，校验 Host 头，局域网与外部页面访问不到
- 正文文件原子写（tmp + rename），避免半写状态
- 整篇恢复是不可逆操作：恢复前强制另存保护快照，且弹 confirm 二次确认
- 每章只备份一次原文：避免旧版按内容哈希堆多份同章备份（提供 `tidy-backups` 思路，暂未实现）
- 不读凭据、不外联、不执行外部脚本

## 限制与待办

- `--detach` 后台脱壳未实现（用 Bash background 启动）
- `tidy-backups.mjs`（旧备份去重）未移植
- 多书目录选择未实现（当前 `--project` 指定单本；多书由 `/story` 路由层列书后选一本再启 server）

## 流程衔接

**流水线：** 长篇/短篇 ｜ **位置：** 精修定稿（与 `/story-deslop` 并列的人工改稿入口）
- 写完去 AI 味：`/story-deslop`（自动诊断改稿）｜ 本 skill（人工可视化改稿）｜ 审查：`/story-review`｜ 写作：`/story-long-write` `/story-short-write`

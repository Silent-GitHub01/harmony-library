# harmony 网文库（Harmony Library）

oh-story v0.14.0 完整 fork + audit/patchwork 吸收的一体化网文写作技能包。16 个子 skill 物理自包含，不依赖外部 oh-story 仓库。

## 三步构建

1. **100% 复制 oh-story 底座**：物理复制 `oh-story/skills/` 全部 14 个子 skill，frontmatter / references / scripts 全部原样保留
2. **吸收 audit + patchwork**：物理复制原外挂 `story-audit`（机械巡检）与 `story-patchwork`（可视化校补）为第 15、16 个子 skill
3. **输出 harmony-library**：顶层 `skills/harmony-library/SKILL.md` 作为包级路由入口，统一 17 个子 skill 的触发与协同

## 17 个子 skill

| # | 子 skill | 能力 | 来源 |
|---|---|---|---|
| 1 | `harmony-library` | 包级路由入口 | 新增（顶层 SKILL.md） |
| 2 | `story` | oh-story 原主路由 | oh-story fork |
| 3 | `story-long-write` | 长篇规划/写作/续写 | oh-story fork |
| 4 | `story-short-write` | 短篇写作 | oh-story fork |
| 5 | `story-long-analyze` | 长篇拆文 | oh-story fork |
| 6 | `story-short-analyze` | 短篇拆文 | oh-story fork |
| 7 | `story-long-scan` | 长篇扫榜 | oh-story fork |
| 8 | `story-short-scan` | 短篇扫榜 | oh-story fork |
| 9 | `story-review` | 多视角语义审稿（只诊不改） | oh-story fork |
| 10 | `story-deslop` | 去 AI 味文字精修 | oh-story fork |
| 11 | `story-publish` | 发布准备 | oh-story fork |
| 12 | `story-cover` | 封面生成 | oh-story fork |
| 13 | `story-setup` | 环境部署 | oh-story fork |
| 14 | `story-import` | 逆向导入 | oh-story fork |
| 15 | `browser-cdp` | Chrome 浏览器 CDP 控制 | oh-story fork |
| 16 | `story-audit` | 机械巡检（人物声线/追踪自检/断点） | 吸收 |
| 17 | `story-patchwork` | 可视化校补台（划词改写/三档回滚） | 吸收 |

## 触发方式

- `/harmony-library`、`/harmony`：包级路由入口
- `/story`、`/story-*`：oh-story 原触发词全部保留
- `/story-audit`、`/审计`、`/巡检`、`/断点`：机械巡检
- `/story-patchwork`、`/校补台`：可视化校补

## 首次使用

本插件是纯技能包（无连接器、无命令行工具），无需授权。安装后直接通过 `/harmony-library` 或任一子 skill 的 slash 命令触发。

## 黄金顺序

1. `/story-review`（诊剧情/逻辑）
2. 项目 `consistency_check.py` + `/story-audit`（机械巡检全维度）
3. `/story-deslop`（自动去 AI 味）
4. `/story-patchwork`（人工可视化精修）
5. `/story-long-write` 续写下一章

## 来源

- fork 自 [oh-story](https://github.com/zenstory-ai/oh-story) v0.14.0（14 个子 skill 溯源信息保留）
- 吸收 `story-audit` 与 `story-patchwork`（原用户级外挂 skill）

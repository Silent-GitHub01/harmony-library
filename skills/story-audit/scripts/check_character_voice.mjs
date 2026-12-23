#!/usr/bin/env node
/**
 * check_character_voice.mjs — 人物声线一致性检查（story-audit · P1）
 *
 * 解析角色卡（支持两种格式）→ 扫正文统计在场度 + 口头禅命中 → 标漂移。
 *
 * 格式 A（harmony-novel 单文件）：--characters-file 人物总档案.txt
 *   【名字】 + 一、主角/二、配角 节 + - 口头禅/习惯：xxx 行
 * 格式 B（oh-story 多文件）：--characters-dir 设定/角色
 *   # 名字 + **archetype** + ## 别名 表 + ## 档案
 *
 * 用法：
 *   node check_character_voice.mjs --project "<书目录>" --body-dir 03_正文存稿 \
 *     (--characters-file 人物总档案.txt | --characters-dir 设定/角色) [--drift-window 10] [--json]
 * 退出码：0=无异常，1=有异常，2=错误
 */
import fs from 'node:fs/promises';
import path from 'node:path';

const arg = (n, f) => { const i = process.argv.indexOf(`--${n}`); return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : f; };
const PROJECT = path.resolve(arg('project', process.cwd()));
const BODY_DIR = arg('body-dir', '正文');
const CHAPTER_ROOT = path.join(PROJECT, BODY_DIR);
const CHARS_FILE = arg('characters-file', null);
const CHARS_DIR = arg('characters-dir', null);
const DRIFT_WINDOW = Number(arg('drift-window', 10));
const JSON_OUT = process.argv.includes('--json');

const CHAPTER_RE = /^第(\d+)章[-_](.+)\.(md|txt)$/i;
const EXCLUDE = new Set(['人工审订稿', '备份', '旧稿', 'bak', 'backup', '_backup', 'node_modules', '.git', '.story', '校补备份', '校补记录']);

async function loadExclude() {
  const extra = [];
  try { const t = await fs.readFile(path.join(PROJECT, '.scan-exclude'), 'utf8'); for (const l of t.split(/\r?\n/)) { const s = l.trim(); if (s && !s.startsWith('#')) extra.push(s); } } catch {}
  return new Set([...EXCLUDE, ...extra]);
}
async function walk(dir, excl) {
  let entries = [];
  try { entries = await fs.readdir(dir, { withFileTypes: true }); } catch { return []; }
  const out = [];
  for (const e of entries) {
    if (e.name.startsWith('.')) continue;
    if (e.isDirectory() && excl.has(e.name)) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...(await walk(full, excl)));
    else if (e.isFile() && CHAPTER_RE.test(e.name)) out.push(full);
  }
  return out;
}

// 口头禅字段 → 可搜关键词（去括号注释、取短词）
function extractCatchphraseKeys(field) {
  if (!field) return [];
  // 去掉"思考时""生气时"等场景前缀 + 括号注释
  let s = field.replace(/^(思考时|生气时|紧张时|高兴时|常|喜欢|习惯|会)?[:：]?/, '').replace(/[（(][^）)]*[）)]/g, '').trim();
  const keys = [];
  // 引号内短语优先
  const quoted = s.match(/[「」"'""'']([^」」"'""'']+)[」」"'""'']/g);
  if (quoted) for (const q of quoted) keys.push(q.replace(/[「」"'""'']/g, ''));
  // 否则按顿号/逗号切，取 2-6 字的片段（去动词描述干扰）
  if (keys.length === 0) {
    for (const part of s.split(/[、，,。；;]/)) {
      const p = part.trim();
      if (p.length >= 2 && p.length <= 6 && !/^(是|有|会|的|了|着|过|摩挲|思考|生气)$/.test(p)) keys.push(p);
    }
  }
  return [...new Set(keys)];
}

// 格式 A：harmony-novel 单文件
async function parseHarmonyNovel(file) {
  const text = await fs.readFile(file, 'utf8');
  const chars = [];
  let current = null;
  let role = null;
  let in主角 = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    const sec = line.match(/^[=＝]{3,}\s*(一|二|三|四|五|六|七|八|九|十)、(.+?)\s*[=＝]{3,}$/);
    if (sec) { in主角 = /主角/.test(sec[2]); role = sec[2]; continue; }
    const name = line.match(/^【(.+?)】$/);
    if (name) { if (current) chars.push(current); current = { name: name[1], aliases: [], catchphrase: null, role: in主角 ? 'protagonist' : 'supporting', source: 'harmony-novel' }; continue; }
    if (!current) continue;
    const cp = line.match(/^-?\s*口头禅[/／]习惯[:：]\s*(.+)$/);
    if (cp) { current.catchphrase = cp[1].trim(); continue; }
    const alias = line.match(/^-?\s*(别名|化名|曾用名|又名)[:：]\s*(.+)$/);
    if (alias) { for (const a of alias[2].split(/[、，,]/)) { const s = a.trim(); if (s) current.aliases.push(s); } continue; }
    // 档案内弱提取化名（只抓带引号的，避免"以XX之名"误抓）
    const embedded = line.match(/(?:化名|又名|曾化名)["'""']([^"'""」」]{1,8})["'""」」]/);
    if (embedded && !current.aliases.includes(embedded[1])) current.aliases.push(embedded[1]);
  }
  if (current) chars.push(current);
  return chars;
}

// 格式 C：chinese-novelist 单文件（## 名字 —— 定位 + - **说话风格**：含引文）
async function parseChineseNovelist(file) {
  const text = await fs.readFile(file, 'utf8');
  const chars = [];
  let current = null;
  let field = null; // 当前正在收集的多行字段
  const flush = () => { if (current && field && !current.catchphrase && field === '说话风格') { /* 已实时赋值 */ } field = null; };
  for (const raw of text.split(/\r?\n/)) {
    const line = raw;
    // ## 名字 —— 定位
    const head = line.match(/^##\s+(.+?)\s+[—－-]{1,4}\s+(.+?)\s*$/);
    if (head) {
      const name = head[1].trim();
      // 排除非角色节
      if (/档案|别名|character_arc|关键情节|出场|背景|核心经历|性格特质|人际关系|能力特长|道德弧|弧线|动机|恐惧|渴望|金手指|战力|基本信息|标志动作|说话风格|致命缺陷|节奏|设定|大纲/.test(name)) continue;
      if (current) chars.push(current);
      const roleText = head[2].trim();
      current = { name, aliases: [], catchphrase: null, role: /主角|protagonist/i.test(roleText) ? 'protagonist' : 'supporting', source: 'chinese-novelist' };
      field = null;
      continue;
    }
    if (!current) continue;
    // - **字段**：内容
    const fld = line.match(/^-?\s*\*\*(.+?)\*\*[：:]\s*(.*)$/);
    if (fld) {
      field = fld[1].trim();
      const val = fld[2].trim();
      if (field === '说话风格' || field === '口头禅' || field === '口头禅/习惯') {
        current.catchphrase = current.catchphrase ? current.catchphrase + ' ' + val : val;
      }
      if (field === '别名' || field === '化名' || field === '曾用名' || field === '又名') {
        for (const a of val.split(/[、，,]/)) { const s = a.trim(); if (s) current.aliases.push(s); }
      }
      continue;
    }
    // 多行字段续行（说话风格调性参考引文在下一行）
    if (field === '说话风格' && current.catchphrase) {
      const trimmed = line.trim();
      if (trimmed && !/^[-*#]/.test(trimmed)) {
        current.catchphrase += ' ' + trimmed;
      } else {
        field = null;
      }
    }
  }
  if (current) chars.push(current);
  return chars;
}

async function parseSingleFile(file) {
  const text = await fs.readFile(file, 'utf8');
  // 自动检测格式：含 【】 → harmony-novel；含 ## 名字 —— 定位 → chinese-novelist
  if (/^【.+?】$/m.test(text)) return parseHarmonyNovel(file);
  if (/^##\s+.+?\s*[—－-]{1,3}\s*.+?\s*$/m.test(text)) return parseChineseNovelist(file);
  // 兜底：试 harmony-novel
  return parseHarmonyNovel(file);
}

// 格式 B：oh-story 多文件
async function parseOhStory(dir) {
  let entries = [];
  try { entries = await fs.readdir(dir, { withFileTypes: true }); } catch { return []; }
  const chars = [];
  for (const e of entries) {
    if (!e.isFile() || !e.name.endsWith('.md')) continue;
    const text = await fs.readFile(path.join(dir, e.name), 'utf8');
    const nameMatch = text.match(/^#\s+(.+?)\s*$/m);
    if (!nameMatch) continue;
    const c = { name: nameMatch[1], aliases: [], catchphrase: null, role: 'supporting', source: 'oh-story' };
    const arch = text.match(/\*\*archetype\*\*[：:]\s*(\S+)/);
    if (arch) c.role = /protagonist|主角/i.test(arch[1]) ? 'protagonist' : 'supporting';
    // ## 别名 表
    const aliasSec = text.match(/##\s*别名[\s\S]*?(?=\n##\s|$)/);
    if (aliasSec) {
      for (const row of aliasSec[0].split(/\r?\n/)) {
        const cells = row.match(/^\|\s*([^|]+?)\s*\|/);
        if (cells && !/别名|类型|置信度/.test(cells[1])) { const a = cells[1].trim(); if (a) c.aliases.push(a); }
      }
    }
    // ## 档案 弱提取口头禅
    const docSec = text.match(/##\s*档案[\s\S]*?(?=\n##\s|$)/);
    if (docSec) {
      const cp = docSec[0].match(/口头禅[/／]?习惯[:：]\s*([^\n。；；]+)/) || docSec[0].match(/说话风格[/／]?口头禅[:：]\s*([^\n。；；]+)/);
      if (cp) c.catchphrase = cp[1].trim();
    }
    chars.push(c);
  }
  return chars;
}

async function main() {
  let chars = [];
  if (CHARS_FILE) chars = await parseSingleFile(path.resolve(PROJECT, CHARS_FILE));
  else if (CHARS_DIR) chars = await parseOhStory(path.resolve(PROJECT, CHARS_DIR));
  else { console.error('需要 --characters-file 或 --characters-dir'); process.exitCode = 2; return; }

  if (chars.length === 0) { console.error('未解析到角色'); process.exitCode = 2; return; }

  // 为每角色准备搜索名（去括号注释，如"剑灵（无名）"→ 搜索"剑灵"）+ 口头禅关键词
  for (const c of chars) {
    const raw = [...new Set([c.name, ...c.aliases].filter(Boolean))];
    c.searchNames = [...new Set(raw.flatMap(n => {
      const stripped = n.replace(/[（(][^）)]*[）)]/g, '').trim();
      return stripped && stripped !== n ? [n, stripped] : [n];
    }))];
    c.catchphraseKeys = extractCatchphraseKeys(c.catchphrase);
  }

  const excl = await loadExclude();
  const files = await walk(CHAPTER_ROOT, excl);
  const chapters = [];
  for (const full of files) {
    const name = path.basename(full);
    const m = name.match(CHAPTER_RE);
    if (!m) continue;
    let text = '';
    try { text = await fs.readFile(full, 'utf8'); } catch {}
    chapters.push({ n: Number(m[1]), text });
  }
  chapters.sort((a, b) => a.n - b.n);

  // 统计
  const stats = chars.map(c => ({
    name: c.name, role: c.role, searchNames: c.searchNames, catchphraseKeys: c.catchphraseKeys,
    appearances: [], catchphraseHits: [],
  }));
  for (const ch of chapters) {
    for (const s of stats) {
      const present = s.searchNames.some(n => ch.text.includes(n));
      s.appearances.push({ n: ch.n, present });
      if (s.catchphraseKeys.length) {
        const hits = s.catchphraseKeys.reduce((cnt, k) => cnt + (ch.text.split(k).length - 1), 0);
        s.catchphraseHits.push({ n: ch.n, hits });
      }
    }
  }

  const issues = [];
  // 主角缺席检测
  for (const s of stats) {
    if (s.role !== 'protagonist') continue;
    for (const a of s.appearances) {
      if (!a.present) issues.push({ type: 'protagonist_absent', character: s.name, chapter: a.n, detail: `主角 ${s.name} 第${a.n}章 未出场（搜索名：${s.searchNames.join('/')}）` });
    }
  }
  // 口头禅漂移检测：只标"曾命中后连续 N 章消失"的真漂移（从未命中的不算，可能是风格指导非实际台词）
  for (const s of stats) {
    if (!s.catchphraseHits.length || !s.catchphraseKeys.length) continue;
    const everHit = s.catchphraseHits.some(h => h.hits > 0);
    if (!everHit) continue; // 从未命中，跳过（调性参考引文未逐字复现是正常的）
    let streak = 0, streakStart = null;
    for (const h of s.catchphraseHits) {
      if (h.hits === 0) { if (streak === 0) streakStart = h.n; streak++; }
      else {
        if (streak >= DRIFT_WINDOW) issues.push({ type: 'voice_drift', character: s.name, detail: `${s.name} 口头禅（${s.catchphraseKeys.join('/')}）第${streakStart}-${h.n - 1}章 连续 ${streak} 章零命中（此前有命中）` });
        streak = 0; streakStart = null;
      }
    }
    if (streak >= DRIFT_WINDOW) issues.push({ type: 'voice_drift', character: s.name, detail: `${s.name} 口头禅（${s.catchphraseKeys.join('/')}）第${streakStart}-${s.catchphraseHits[s.catchphraseHits.length - 1].n}章 连续 ${streak} 章零命中（此前有命中）` });
  }

  const result = {
    project: PROJECT,
    bodyDir: BODY_DIR,
    characterSource: CHARS_FILE || CHARS_DIR,
    chapterCount: chapters.length,
    chapterRange: chapters.length ? `${chapters[0].n}-${chapters[chapters.length-1].n}` : null,
    characters: stats.map(s => ({
      name: s.name, role: s.role, searchNames: s.searchNames, catchphraseKeys: s.catchphraseKeys,
      appearanceRate: s.appearances.length ? `${Math.round(s.appearances.filter(a => a.present).length / s.appearances.length * 100)}%` : '0%',
      presentChapters: s.appearances.filter(a => a.present).length,
      catchphraseTotalHits: s.catchphraseHits.reduce((sum, h) => sum + h.hits, 0),
    })),
    issues,
    issueCount: issues.length,
  };

  if (JSON_OUT) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(`项目        ${result.project}`);
    console.log(`正文根      ${result.bodyDir}`);
    console.log(`角色来源    ${result.characterSource}（${chars.length} 角色）`);
    console.log(`章数        ${result.chapterCount}（${result.chapterRange || '无'}）\n`);
    console.log('角色在场度：');
    for (const c of result.characters) {
      console.log(`  ${c.role === 'protagonist' ? '★' : ' '} ${c.name.padEnd(8)} 在场 ${c.appearanceRate}（${c.presentChapters}/${result.chapterCount} 章）· 搜索名 ${c.searchNames.join('/')} · 口头禅 ${c.catchphraseKeys.length ? c.catchphraseKeys.join('/') + `（共 ${c.catchphraseTotalHits} 命中）` : '无可搜关键词'}`);
    }
    if (issues.length) {
      console.log(`\n异常 ${issues.length} 项：`);
      for (const i of issues.slice(0, 30)) console.log(`  [${i.type}] ${i.detail}`);
      if (issues.length > 30) console.log(`  ... 另 ${issues.length - 30} 项`);
    } else {
      console.log('\n无异常。');
    }
  }
  process.exitCode = issues.length ? 1 : 0;
}

main().catch((e) => { console.error(`错误：${e.message}`); process.exitCode = 2; });

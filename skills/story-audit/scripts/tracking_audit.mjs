#!/usr/bin/env node
/**
 * tracking_audit.mjs — 状态对账巡检（story-audit · P2）
 *
 * 对账正文与项目状态的一致性：
 *  1. 章号连续性（缺号/重号）
 *  2. 字数异常（--min/--max 指定范围才检查）
 *  3. patchwork-dirty 未同步项（.story/patchwork-dirty.json 里 liveRevisions>0 的章）
 *  4. 若有 追踪/_tracking-state.json：读 last_committed_chapter 与正文实际最大章号比对
 *  5. mtime 异常：最新 mtime 章 vs tracking last_committed（手工改过未 commit 的线索）
 *
 * 用法：
 *   node tracking_audit.mjs --project "<书目录>" --body-dir 03_正文存稿 [--min 2100 --max 2300] [--json]
 * 退出码：0=一致，1=有不一致（只报告），2=读取错误
 */
import fs from 'node:fs/promises';
import path from 'node:path';

const arg = (n, f) => { const i = process.argv.indexOf(`--${n}`); return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : f; };
const PROJECT = path.resolve(arg('project', process.cwd()));
const BODY_DIR = arg('body-dir', '正文');
const CHAPTER_ROOT = path.join(PROJECT, BODY_DIR);
const MIN = process.argv.includes('--min') ? Number(arg('min', 0)) : null;
const MAX = process.argv.includes('--max') ? Number(arg('max', 0)) : null;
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

const cjk = (t) => (t.match(/[\u4e00-\u9fa5]/g) || []).length;
const nonws = (t) => t.replace(/[\s\r\n\t]/g, '').length;

async function readJson(file) { try { return JSON.parse(await fs.readFile(file, 'utf8')); } catch { return null; } }

async function main() {
  const excl = await loadExclude();
  const files = await walk(CHAPTER_ROOT, excl);
  const chapters = [];
  const seen = new Map();
  const warnings = [];
  for (const full of files) {
    const name = path.basename(full);
    const m = name.match(CHAPTER_RE);
    if (!m) continue;
    const n = Number(m[1]);
    if (seen.has(n)) { warnings.push(`第${n}章多文件：取 ${path.relative(PROJECT, seen.get(n))}，忽略 ${path.relative(PROJECT, full)}`); continue; }
    seen.set(n, full);
    let text = '', st;
    try { text = await fs.readFile(full, 'utf8'); st = await fs.stat(full); } catch {}
    chapters.push({ n, title: m[2], file: path.relative(CHAPTER_ROOT, full).split(path.sep).join('/'), chars: cjk(text), nonws: nonws(text), mtime: st ? st.mtime.toISOString() : null });
  }
  chapters.sort((a, b) => a.n - b.n);

  const issues = [];
  // 1. 章号连续性
  if (chapters.length === 0) {
    issues.push({ type: 'no_chapters', detail: `${CHAPTER_ROOT} 下没有匹配 第NN章[-_]标题.(md|txt) 的文件` });
  } else {
    const nums = chapters.map(c => c.n);
    const minN = nums[0], maxN = nums[nums.length - 1];
    for (let i = minN; i <= maxN; i++) {
      if (!nums.includes(i)) issues.push({ type: 'missing_chapter', chapter: i, detail: `第${i}章缺失（范围 ${minN}-${maxN}）` });
    }
    const dup = nums.filter((n, i) => nums.indexOf(n) !== i);
    for (const d of [...new Set(dup)]) issues.push({ type: 'duplicate_chapter', chapter: d, detail: `第${d}章有多个文件` });
  }
  // 2. 字数异常（--min/--max 指定范围才检查；口径随 plan：有 plan 用汉字数，否则去空白）
  const countMode = (await readJson(path.join(PROJECT, '02-写作计划.json'))) ? 'cjk' : 'nonws';
  if (MIN !== null || MAX !== null) {
    for (const c of chapters) {
      const cnt = countMode === 'cjk' ? c.chars : c.nonws;
      if (MIN !== null && cnt < MIN) issues.push({ type: 'wordcount_low', chapter: c.n, detail: `第${c.n}章 ${countMode==='cjk'?'汉字':'去空白'} ${cnt} 字 < ${MIN}` });
      if (MAX !== null && cnt > MAX) issues.push({ type: 'wordcount_high', chapter: c.n, detail: `第${c.n}章 ${countMode==='cjk'?'汉字':'去空白'} ${cnt} 字 > ${MAX}` });
    }
  }
  // 3. patchwork-dirty
  const dirty = await readJson(path.join(PROJECT, '.story', 'patchwork-dirty.json'));
  if (dirty && Array.isArray(dirty.chapters)) {
    for (const d of dirty.chapters) {
      if (d.liveRevisions > 0) issues.push({ type: 'patchwork_dirty_unsynced', chapter: d.n, detail: `第${d.n}章 被 story-patchwork 改过 ${d.liveRevisions} 处未同步追踪（最后 ${d.lastRevisionAt}）` });
    }
  }
  // chinese-novelist 原版 patchwork 台账（校补记录/校补台账.json）
  const cnLedger = await readJson(path.join(PROJECT, '校补记录', '校补台账.json'));
  let cnPatchwork = null;
  if (cnLedger) {
    const liveRevs = (cnLedger.revisions || []).filter(r => !r.rolledBackAt);
    cnPatchwork = { revisions: (cnLedger.revisions || []).length, liveRevisions: liveRevs.length, backups: (cnLedger.backups || []).length, chaptersTouched: [...new Set(liveRevs.map(r => r.chapter))].length };
  }
  // 4. tracking-state 对账
  const state = await readJson(path.join(PROJECT, '追踪', '_tracking-state.json'));
  let trackingInfo = null;
  if (state) {
    const lastCommitted = state.last_committed_chapter ?? null;
    trackingInfo = { lastCommitted, hasTracking: true };
    const actualMax = chapters.length ? chapters[chapters.length - 1].n : 0;
    if (lastCommitted !== null && lastCommitted < actualMax) {
      issues.push({ type: 'tracking_behind', detail: `正文已写到第${actualMax}章，追踪只 commit 到第${lastCommitted}章（差 ${actualMax - lastCommitted} 章）` });
    }
    // 5. mtime 异常：最新 mtime 章晚于 lastCommitted
    if (lastCommitted !== null && chapters.length) {
      const latest = chapters.reduce((a, b) => (a.mtime > b.mtime ? a : b));
      if (latest.n > lastCommitted) issues.push({ type: 'body_mtime_after_commit', chapter: latest.n, detail: `第${latest.n}章 mtime 最新（${latest.mtime}），晚于 tracking commit 第${lastCommitted}章——可能手工改过未 commit` });
    }
  } else {
    trackingInfo = { hasTracking: false };
  }
  // 4b. chinese-novelist 写作计划对账（02-写作计划.json）
  const plan = await readJson(path.join(PROJECT, '02-写作计划.json'));
  let planInfo = null;
  if (plan && Array.isArray(plan.chapters)) {
    const minWords = plan.minWordsPerChapter ?? null;
    const planStatus = plan.status ?? null;
    const chapMap = new Map(chapters.map(c => [c.n, c]));
    let completed = 0, pending = 0, inProgress = 0, failed = 0, other = 0;
    for (const pc of plan.chapters) {
      const n = pc.chapterNumber;
      const has = chapMap.has(n);
      if (pc.status === 'completed') {
        completed++;
        if (!has) issues.push({ type: 'plan_completed_body_missing', chapter: n, detail: `写作计划第${n}章 status=completed 但正文文件缺失` });
        else {
          const c = chapMap.get(n);
          // plan.wordCount 是 chinese-novelist 汉字数口径，用 c.chars 比对
          if (pc.wordCount !== null && pc.wordCount !== undefined && c.chars !== pc.wordCount) {
            issues.push({ type: 'wordcount_drift', chapter: n, detail: `第${n}章 计划记录 ${pc.wordCount} 字（汉字）vs 实测 ${c.chars} 字（汉字）` });
          }
          if (pc.wordCountPass === false) issues.push({ type: 'plan_wordcount_fail', chapter: n, detail: `第${n}章 写作计划 wordCountPass=false` });
        }
      } else if (pc.status === 'pending') {
        pending++;
        if (has) issues.push({ type: 'plan_pending_body_exists', chapter: n, detail: `写作计划第${n}章 status=pending 但正文文件已存在（计划未同步）` });
      } else if (pc.status === 'in_progress') { inProgress++; if (!has) issues.push({ type: 'plan_inprogress_body_missing', chapter: n, detail: `第${n}章 status=in_progress 但正文缺失` }); }
      else if (pc.status === 'failed' || pc.status === 'needs_attention') { failed++; }
      else other++;
    }
    planInfo = { hasPlan: true, planStatus, totalChapters: plan.chapters.length, completed, pending, inProgress, failed, other, minWords };
  } else {
    planInfo = { hasPlan: false };
  }

  const result = {
    project: PROJECT,
    bodyDir: BODY_DIR,
    chapterCount: chapters.length,
    range: chapters.length ? `${chapters[0].n}-${chapters[chapters.length-1].n}` : null,
    totalChars: chapters.reduce((s, c) => s + c.chars, 0),
    totalNonws: chapters.reduce((s, c) => s + c.nonws, 0),
    tracking: trackingInfo,
    plan: planInfo,
    patchworkDirty: dirty ? (dirty.chapters || []).filter(d => d.liveRevisions > 0).length : 0,
    cnPatchwork,
    warnings,
    issues,
    issueCount: issues.length,
  };

  if (JSON_OUT) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(`项目        ${result.project}`);
    console.log(`正文根      ${result.bodyDir}`);
    console.log(`章数        ${result.chapterCount}（${result.range || '无'}）`);
    console.log(`总字数      汉字 ${result.totalChars} · 去空白 ${result.totalNonws}`);
    console.log(`追踪状态    ${result.tracking.hasTracking ? `commit 到第${result.tracking.lastCommitted ?? '?'}章` : '无 追踪/_tracking-state.json'}`);
    if (result.plan.hasPlan) console.log(`写作计划    ${result.plan.planStatus} · ${result.plan.completed}/${result.plan.totalChapters} 完成 · pending ${result.plan.pending} · minWords ${result.plan.minWords ?? '?'}`);
    else console.log(`写作计划    无 02-写作计划.json`);
    console.log(`patchwork   ${result.patchworkDirty} 章有未同步校补${result.cnPatchwork ? `（chinese-novelist 原版：${result.cnPatchwork.revisions} 次/${result.cnPatchwork.chaptersTouched} 章，存活 ${result.cnPatchwork.liveRevisions}）` : ''}`);
    if (warnings.length) console.log(`副本警告    ${warnings.length} 条`);
    if (issues.length) {
      console.log(`\n不一致 ${issues.length} 项：`);
      for (const i of issues) console.log(`  [${i.type}] ${i.detail}`);
    } else {
      console.log(`\n一致，无不一致项。`);
    }
  }
  process.exitCode = issues.length ? 1 : 0;
}

main().catch((e) => { console.error(`错误：${e.message}`); process.exitCode = 2; });

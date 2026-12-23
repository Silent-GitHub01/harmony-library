#!/usr/bin/env node
/**
 * resume_check.mjs — 断点续写检测（story-audit · P3）
 *
 * 检测项目当前写到哪、上次中断在哪，供 /story-long-write 裸调用时的断点提示。
 * 不自动续写，只输出断点信号供作者/Agent 判断。
 *
 * 信号源：正文最新章号 + 最新 mtime 章 + patchwork-dirty 未同步章 + tracking last_committed
 *
 * 用法：node resume_check.mjs --project "<书目录>" --body-dir 03_正文存稿 [--json]
 */
import fs from 'node:fs/promises';
import path from 'node:path';

const arg = (n, f) => { const i = process.argv.indexOf(`--${n}`); return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : f; };
const PROJECT = path.resolve(arg('project', process.cwd()));
const BODY_DIR = arg('body-dir', '正文');
const CHAPTER_ROOT = path.join(PROJECT, BODY_DIR);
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
async function readJson(file) { try { return JSON.parse(await fs.readFile(file, 'utf8')); } catch { return null; } }

async function main() {
  const excl = await loadExclude();
  const files = await walk(CHAPTER_ROOT, excl);
  let latestN = 0, latestMtime = null, latestMtimeN = 0, latestMtimeTitle = '';
  for (const full of files) {
    const m = path.basename(full).match(CHAPTER_RE);
    if (!m) continue;
    const n = Number(m[1]);
    if (n > latestN) latestN = n;
    let st;
    try { st = await fs.stat(full); } catch { continue; }
    if (!latestMtime || st.mtime > latestMtime) { latestMtime = st.mtime; latestMtimeN = n; latestMtimeTitle = m[2]; }
  }
  const dirty = await readJson(path.join(PROJECT, '.story', 'patchwork-dirty.json'));
  const dirtyChapters = dirty && Array.isArray(dirty.chapters) ? dirty.chapters.filter(d => d.liveRevisions > 0) : [];
  const state = await readJson(path.join(PROJECT, '追踪', '_tracking-state.json'));
  const lastCommitted = state ? (state.last_committed_chapter ?? null) : null;
  // chinese-novelist 写作计划
  const plan = await readJson(path.join(PROJECT, '02-写作计划.json'));
  let planInfo = null;
  let firstUnfinished = null;
  let blockedChapters = [];
  if (plan && Array.isArray(plan.chapters)) {
    for (const pc of plan.chapters) {
      if (pc.status !== 'completed') {
        if (firstUnfinished === null) firstUnfinished = { n: pc.chapterNumber, title: pc.title, status: pc.status };
        if (pc.status === 'in_progress' || pc.status === 'failed' || pc.status === 'needs_attention') {
          blockedChapters.push({ n: pc.chapterNumber, title: pc.title, status: pc.status });
        }
      }
    }
    planInfo = { hasPlan: true, planStatus: plan.status ?? null, totalChapters: plan.chapters.length, completed: plan.chapters.filter(c => c.status === 'completed').length, firstUnfinished, blockedChapters };
  } else {
    planInfo = { hasPlan: false };
  }

  // 建议续写章：plan firstUnfinished 优先，否则 tracking lastCommitted+1，否则 latestN+1
  let suggested = latestN + 1;
  let suggestedSource = 'latestN+1';
  if (firstUnfinished) { suggested = firstUnfinished.n; suggestedSource = `plan firstUnfinished (${firstUnfinished.status})`; }
  else if (lastCommitted !== null && lastCommitted < latestN) { suggested = lastCommitted + 1; suggestedSource = 'tracking lastCommitted+1'; }

  const result = {
    project: PROJECT,
    bodyDir: BODY_DIR,
    latestChapter: latestN,
    latestMtimeChapter: latestMtimeN,
    latestMtimeTitle,
    latestMtime: latestMtime ? latestMtime.toISOString() : null,
    patchworkDirtyChapters: dirtyChapters.map(d => ({ n: d.n, title: d.title, liveRevisions: d.liveRevisions, lastRevisionAt: d.lastRevisionAt })),
    trackingLastCommitted: lastCommitted,
    hasTracking: !!state,
    plan: planInfo,
    suggestedResumeChapter: suggested,
    suggestedSource,
  };

  if (JSON_OUT) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(`项目          ${result.project}`);
    console.log(`正文根        ${result.bodyDir}`);
    console.log(`最新章        第${result.latestChapter}章`);
    console.log(`最新修改      第${result.latestMtimeChapter}章《${result.latestMtimeTitle}》（${result.latestMtime || '未知'}）`);
    console.log(`追踪状态      ${result.hasTracking ? `commit 到第${result.trackingLastCommitted ?? '?'}章` : '无 追踪/_tracking-state.json'}`);
    if (result.plan.hasPlan) {
      console.log(`写作计划      ${result.plan.planStatus} · ${result.plan.completed}/${result.plan.totalChapters} 完成`);
      if (result.plan.blockedChapters.length) {
        console.log(`阻断章        ${result.plan.blockedChapters.length} 章需处理：`);
        for (const b of result.plan.blockedChapters) console.log(`  第${b.n}章《${b.title}》status=${b.status}`);
      }
    } else {
      console.log(`写作计划      无 02-写作计划.json`);
    }
    if (result.patchworkDirtyChapters.length) {
      console.log(`patchwork     ${result.patchworkDirtyChapters.length} 章有未同步校补：`);
      for (const d of result.patchworkDirtyChapters) console.log(`  第${d.n}章《${d.title}》${d.liveRevisions} 处未同步（${d.lastRevisionAt}）`);
    } else {
      console.log(`patchwork     无未同步校补`);
    }
    console.log(`\n建议续写章    第${result.suggestedResumeChapter}章（${result.suggestedSource}）${result.hasTracking && result.trackingLastCommitted < result.latestChapter ? ` · 追踪落后正文 ${result.latestChapter - result.trackingLastCommitted} 章，先 commit 再续写` : ''}`);
    if (result.patchworkDirtyChapters.length) console.log(`⚠ 提示        以上 ${result.patchworkDirtyChapters.length} 章被 story-patchwork 改过未同步追踪，续写前先读改后正文`);
    if (result.plan.hasPlan && result.plan.blockedChapters.length) console.log(`⚠ 阻断        ${result.plan.blockedChapters.length} 章处于 in_progress/failed/needs_attention，续写前先处理`);
  }
}
main().catch((e) => { console.error(`错误：${e.message}`); process.exitCode = 2; });

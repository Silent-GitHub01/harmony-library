#!/usr/bin/env node
/**
 * 校补台 · oh-story 适配版（story-patchwork）
 *
 * 在 chinese-novelist patchwork 基础上适配：
 *  - 章名正则支持 第\d+章[-_].*\.(md|txt)（oh-story 用 第NN章_标题.txt/.md，chinese-novelist 用 第NN章-标题.md）
 *  - --body-dir 指定正文根目录（默认"正文"），递归扫描含子目录（万域龙主分弧子目录）
 *  - 备份/台账统一到 {project}/.story/work/校补/（与 oh-story deslop 的 .story/work/去味原稿/ 同根）
 *  - replace/restore 后写 {project}/.story/patchwork-dirty.json 脏章标记，供 oh-story 写作流感知
 *
 * 只监听 127.0.0.1，校验 Host 头。
 */
import http from 'node:http';
import fs from 'node:fs/promises';
import fssync from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const argOf = (name, fallback) => {
  const at = process.argv.indexOf(`--${name}`);
  return at > 0 && process.argv[at + 1] ? process.argv[at + 1] : fallback;
};

const PROJECT = path.resolve(argOf('project', process.cwd()));
const BODY_DIR = argOf('body-dir', '正文');
const CHAPTER_ROOT = path.join(PROJECT, BODY_DIR);
const PORT = Number(argOf('port', process.env.PORT || 5113));
const WORK_DIR = path.join(PROJECT, '.story', 'work', '校补');
const BACKUP_DIR = path.join(WORK_DIR, '备份');
const LEDGER_FILE = path.join(WORK_DIR, '台账.json');
const DIRTY_FILE = path.join(PROJECT, '.story', 'patchwork-dirty.json');
const UI_FILE = path.join(here, 'index.html');
const MAX_BODY = 1024 * 1024;

const sha = (text) => crypto.createHash('sha256').update(text, 'utf8').digest('hex').slice(0, 16);
const stamp = (date = new Date()) => {
  const p = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}${p(date.getMonth() + 1)}${p(date.getDate())}-${p(date.getHours())}${p(date.getMinutes())}${p(date.getSeconds())}`;
};
const fail = (status, message) => Object.assign(new Error(message), { status });
const readText = (file) => fs.readFile(file, 'utf8');
async function writeAtomic(file, text) {
  const tmp = `${file}.tmp-${process.pid}`;
  await fs.writeFile(tmp, text, 'utf8');
  await fs.rename(tmp, file);
}

/* ---------------- 章节（递归扫描 + 章号去重 + 副本目录排除） ---------------- */
const CHAPTER_RE = /^第(\d+)章[-_](.+)\.(md|txt)$/i;
// 与 oh-story consistency_check 的 DEFAULT_EXCLUDE_DIRS 对齐：排除已知重复副本目录
// 可在书目录 .scan-exclude 文件覆盖（每行一个目录名）
const DEFAULT_EXCLUDE_DIRS = new Set(['人工审订稿', '备份', '旧稿', 'bak', 'backup', '_backup', 'node_modules', '.git', '.story', '校补备份', '校补记录']);

async function loadExcludeDirs() {
  const extra = [];
  try { const txt = await fs.readFile(path.join(PROJECT, '.scan-exclude'), 'utf8'); for (const line of txt.split(/\r?\n/)) { const s = line.trim(); if (s && !s.startsWith('#')) extra.push(s); } } catch {}
  return new Set([...DEFAULT_EXCLUDE_DIRS, ...extra]);
}

async function walk(dir, exclude) {
  let entries = [];
  try { entries = await fs.readdir(dir, { withFileTypes: true }); } catch { return []; }
  const out = [];
  for (const e of entries) {
    if (e.name.startsWith('.')) continue;
    if (e.isDirectory() && exclude.has(e.name)) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...(await walk(full, exclude)));
    else if (e.isFile() && CHAPTER_RE.test(e.name)) out.push(full);
  }
  return out;
}

async function listChapters() {
  const exclude = await loadExcludeDirs();
  const files = await walk(CHAPTER_ROOT, exclude);
  const seen = new Map();
  const warnings = [];
  for (const full of files) {
    const name = path.basename(full);
    const m = name.match(CHAPTER_RE);
    if (!m) continue;
    const n = Number(m[1]);
    if (seen.has(n)) { warnings.push(`第${n}章有多个文件，已取 ${path.relative(PROJECT, seen.get(n))}，忽略 ${path.relative(PROJECT, full)}`); continue; }
    seen.set(n, full);
  }
  // 多章为空时 fallback 单文件模式（短篇 正文.md / 正文.txt）
  if (seen.size === 0) {
    const single = await findSingleFile();
    if (single) {
      let text = '';
      try { text = await readText(single.full); } catch {}
      const ledger = await loadLedger();
      const items = [{ n: 1, title: single.title, file: single.file, chars: (text.match(/[\u4e00-\u9fa5]/g) || []).length, revisions: ledger.revisions.filter((r) => r.chapter === 1 && !r.rolledBackAt).length }];
      return items;
    }
  }
  const items = [];
  for (const [n, full] of seen) {
    const name = path.basename(full);
    const m = name.match(CHAPTER_RE);
    let text = '';
    try { text = await readText(full); } catch {}
    items.push({ n, title: m[2], file: path.relative(CHAPTER_ROOT, full).split(path.sep).join('/'), chars: (text.match(/[\u4e00-\u9fa5]/g) || []).length });
  }
  items.sort((a, b) => a.n - b.n);
  const ledger = await loadLedger();
  for (const item of items) {
    item.revisions = ledger.revisions.filter((r) => r.chapter === item.n && !r.rolledBackAt).length;
  }
  if (warnings.length) items._warnings = warnings;
  return items;
}

// 短篇单文件检测：CHAPTER_ROOT 本身是文件，或 PROJECT 下有 正文.md/正文.txt
async function findSingleFile() {
  try {
    const st = await fs.stat(CHAPTER_ROOT);
    if (st.isFile()) return { full: CHAPTER_ROOT, file: path.basename(CHAPTER_ROOT), title: path.basename(CHAPTER_ROOT, path.extname(CHAPTER_ROOT)) };
  } catch {}
  for (const name of ['正文.md', '正文.txt']) {
    const full = path.join(PROJECT, name);
    try { await fs.access(full); return { full, file: name, title: '正文' }; } catch {}
  }
  return null;
}

async function findChapter(n) {
  const exclude = await loadExcludeDirs();
  const files = await walk(CHAPTER_ROOT, exclude);
  for (const full of files) {
    const name = path.basename(full);
    const m = name.match(CHAPTER_RE);
    if (m && Number(m[1]) === n) return { n, file: path.relative(CHAPTER_ROOT, full).split(path.sep).join('/'), title: m[2], full };
  }
  // 单文件模式：只认 n===1
  if (n === 1) {
    const single = await findSingleFile();
    if (single) return { n: 1, file: single.file, title: single.title, full: single.full };
  }
  throw fail(404, `没有第 ${n} 章的文件（在 ${path.relative(PROJECT, CHAPTER_ROOT)} 下）`);
}

/* ---------------- 台账 ---------------- */
const EMPTY_LEDGER = { version: 1, revisions: [], backups: [] };

async function loadLedger() {
  try {
    const raw = JSON.parse(await readText(LEDGER_FILE));
    return { version: 1, revisions: Array.isArray(raw.revisions) ? raw.revisions : [], backups: Array.isArray(raw.backups) ? raw.backups : [] };
  } catch { return { ...EMPTY_LEDGER, revisions: [], backups: [] }; }
}

async function saveLedger(ledger) {
  await fs.mkdir(path.dirname(LEDGER_FILE), { recursive: true });
  await writeAtomic(LEDGER_FILE, `${JSON.stringify(ledger, null, 2)}\n`);
}

async function ensureBackup(chapter, text, reason = '校补前') {
  const ledger = await loadLedger();
  const existed = ledger.backups.find((b) => b.chapter === chapter.n && b.reason === reason);
  if (existed) return { backup: existed, created: false };
  const dir = path.join(BACKUP_DIR, `第${String(chapter.n).padStart(3, '0')}章-${chapter.title}`);
  await fs.mkdir(dir, { recursive: true });
  const hash = sha(text);
  const name = `${stamp()}_${hash}.md`;
  await fs.writeFile(path.join(dir, name), text, 'utf8');
  const record = { id: `bk_${Date.now().toString(36)}_${hash.slice(0, 4)}`, chapter: chapter.n, file: path.relative(BACKUP_DIR, path.join(dir, name)).split(path.sep).join('/'), hash, at: new Date().toISOString(), reason, chars: text.length };
  ledger.backups.push(record);
  await saveLedger(ledger);
  return { backup: record, created: true };
}

async function snapshotBeforeRestore(chapter, text) {
  const dir = path.join(BACKUP_DIR, `第${String(chapter.n).padStart(3, '0')}章-${chapter.title}`, '_恢复前');
  await fs.mkdir(dir, { recursive: true });
  const file = path.join(dir, `${stamp()}.md`);
  await fs.writeFile(file, text, 'utf8');
  return file;
}

/* ---------------- 脏章标记（供 oh-story 写作流感知手工校补） ---------------- */
async function markDirty(chapter) {
  await fs.mkdir(path.dirname(DIRTY_FILE), { recursive: true });
  let dirty = {};
  try { dirty = JSON.parse(await readText(DIRTY_FILE)); } catch {}
  if (!dirty.chapters || Array.isArray(dirty.chapters)) {
    dirty.chapters = Array.isArray(dirty.chapters) ? dirty.chapters : [];
  }
  const ledger = await loadLedger();
  const liveRevs = ledger.revisions.filter((r) => r.chapter === chapter.n && !r.rolledBackAt);
  const idx = dirty.chapters.findIndex((c) => c.n === chapter.n);
  const entry = { n: chapter.n, title: chapter.title, lastRevisionAt: liveRevs.length ? liveRevs[liveRevs.length - 1].at : new Date().toISOString(), liveRevisions: liveRevs.length };
  if (idx >= 0) dirty.chapters[idx] = entry; else dirty.chapters.push(entry);
  dirty.updatedAt = new Date().toISOString();
  await writeAtomic(DIRTY_FILE, `${JSON.stringify(dirty, null, 2)}\n`);
}

/* ---------------- 校补 / 回滚 ---------------- */
function locate(text, needle, hint) {
  if (!needle) return Math.max(0, Math.min(text.length, Number(hint) || 0));
  let best = -1, from = 0;
  while (true) {
    const at = text.indexOf(needle, from);
    if (at < 0) break;
    if (best < 0 || Math.abs(at - hint) < Math.abs(best - hint)) best = at;
    from = at + 1;
  }
  return best;
}

async function replace(chapter, { start, end, expected, replacement }) {
  const text = await readText(chapter.full);
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end > text.length || end <= start) throw fail(400, '选区位置不合法，请重新划选');
  const actual = text.slice(start, end);
  if (actual !== expected) throw fail(409, '正文已变动，选区对不上原文了。请刷新后重新划选。');
  const before = await ensureBackup(chapter, text, '校补前');
  const next = text.slice(0, start) + replacement + text.slice(end);
  await writeAtomic(chapter.full, next);
  const ledger = await loadLedger();
  const revision = { id: `rv_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`, chapter: chapter.n, file: chapter.file, at: new Date().toISOString(), start, end, old: actual, new: replacement, backupId: before.backup.id, rolledBackAt: null };
  ledger.revisions.push(revision);
  await saveLedger(ledger);
  await markDirty(chapter);
  return { revision, text: next, backup: before.backup, backupCreated: before.created };
}

async function rollback(chapter, id) {
  const ledger = await loadLedger();
  const revision = ledger.revisions.find((r) => r.id === id && r.chapter === chapter.n);
  if (!revision) throw fail(404, '找不到这条校补记录');
  if (revision.rolledBackAt) throw fail(409, '这条校补已经回滚过了');
  const text = await readText(chapter.full);
  const at = locate(text, revision.new, revision.start);
  if (at < 0) throw fail(409, '当前正文里找不到这次校补后的文字（可能被后续校补或手工编辑改动过），请改用整篇备份恢复。');
  const next = text.slice(0, at) + revision.old + text.slice(at + revision.new.length);
  await writeAtomic(chapter.full, next);
  revision.rolledBackAt = new Date().toISOString();
  await saveLedger(ledger);
  await markDirty(chapter);
  return { text: next, revision };
}

async function restore(chapter, backupId) {
  const ledger = await loadLedger();
  const record = ledger.backups.find((b) => b.id === backupId && b.chapter === chapter.n);
  if (!record) throw fail(404, '找不到这份备份');
  const current = await readText(chapter.full);
  const safety = await snapshotBeforeRestore(chapter, current);
  const text = await readText(path.join(BACKUP_DIR, record.file));
  await writeAtomic(chapter.full, text);
  await markDirty(chapter);
  return { text, restoredFrom: record, safety };
}

/* ---------------- HTTP ---------------- */
async function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => { body += chunk; if (Buffer.byteLength(body) > MAX_BODY) reject(fail(413, '请求太大')); });
    req.on('end', () => resolve(body));
    req.on('error', reject);
  });
}
const json = (res, status, value) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(value)); };

async function chapterPayload(n) {
  const chapter = await findChapter(n);
  const text = await readText(chapter.full);
  const ledger = await loadLedger();
  return { n: chapter.n, title: chapter.title, file: chapter.file, text, revisions: ledger.revisions.filter((r) => r.chapter === n).slice().reverse(), backups: ledger.backups.filter((b) => b.chapter === n).slice().reverse(), project: PROJECT };
}

const server = http.createServer(async (req, res) => {
  const host = req.headers.host || '';
  if (!/^(127\.0\.0\.1|localhost|\[::1\]):\d+$/.test(host)) return json(res, 403, { error: '只允许本机访问' });
  const url = new URL(req.url, `http://${host}`);
  const route = url.pathname;
  try {
    if (req.method === 'GET' && (route === '/' || route === '/index.html')) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(await readText(UI_FILE));
      return;
    }
    if (req.method === 'GET' && route === '/api/chapters') {
      const chapters = await listChapters();
      const warnings = chapters._warnings || [];
      return json(res, 200, { project: PROJECT, bodyDir: BODY_DIR, chapters, warnings });
    }
    if (req.method === 'GET' && route === '/api/chapter') {
      const n = Number(url.searchParams.get('n'));
      return json(res, 200, await chapterPayload(n));
    }
    if (req.method === 'GET' && route === '/api/dirty') {
      let dirty = { chapters: [] };
      try { dirty = JSON.parse(await readText(DIRTY_FILE)); } catch {}
      return json(res, 200, dirty);
    }
    if (req.method === 'POST') {
      const body = JSON.parse((await readBody(req)) || '{}');
      const n = Number(body.n);
      const chapter = await findChapter(n);
      if (route === '/api/begin') {
        const text = await readText(chapter.full);
        const before = await ensureBackup(chapter, text, '校补前');
        return json(res, 200, { backup: before.backup, created: before.created, chars: text.length });
      }
      if (route === '/api/replace') {
        const result = await replace(chapter, body);
        return json(res, 200, { ok: true, revision: result.revision, backupCreated: result.backupCreated, backup: result.backup });
      }
      if (route === '/api/rollback') {
        const result = await rollback(chapter, String(body.id || ''));
        return json(res, 200, { ok: true, revision: result.revision });
      }
      if (route === '/api/restore') {
        const result = await restore(chapter, String(body.id || ''));
        return json(res, 200, { ok: true, restoredFrom: result.restoredFrom });
      }
      if (route === '/api/undo') {
        const ledger = await loadLedger();
        const latest = ledger.revisions.filter((r) => r.chapter === n && !r.rolledBackAt).pop();
        if (!latest) throw fail(404, '本章还没有可撤销的校补');
        const result = await rollback(chapter, latest.id);
        return json(res, 200, { ok: true, revision: result.revision });
      }
    }
    return json(res, 404, { error: '没有这个接口' });
  } catch (error) {
    return json(res, error.status || 500, { error: error.message || '出错了' });
  }
});

server.listen(PORT, '127.0.0.1', () => {
  const address = server.address();
  const port = address && typeof address === 'object' ? address.port : PORT;
  console.log(`校补台已启动  http://127.0.0.1:${port}/`);
  console.log(`项目目录      ${PROJECT}`);
  console.log(`正文根        ${CHAPTER_ROOT}`);
  console.log(`台账/备份     ${WORK_DIR}`);
});

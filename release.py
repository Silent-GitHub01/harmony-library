#!/usr/bin/env python3
"""harmony-library 一键发布：旧版归档 zip → 升版本 → 同步本地 → 推送 → 建 Release。

用法：
    python release.py --bump patch|minor|major [--sync-local] [--notes "..."]
    python release.py --archive-only        # 仅归档当前版本 zip，不升级

默认从 Windows 凭据管理器读取 GitHub 凭据；也可用 GITHUB_TOKEN 环境变量。
"""
import argparse
import datetime
import json
import os
import re
import shutil
import subprocess
import sys
import urllib.error
import urllib.request
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
PLUGIN_JSON = ROOT / ".codebuddy-plugin" / "plugin.json"
ARCHIVES = ROOT.parent / "harmony-library-archives"  # 仓库外，不进 git
OWNER = "Silent-GitHub01"
REPO = "harmony-library"
REMOTE = f"https://github.com/{OWNER}/{REPO}.git"
USER_SKILL = Path.home() / ".workbuddy" / "skills" / "harmony-library" / "SKILL.md"
CACHE_ROOT = Path.home() / ".workbuddy" / "plugins" / "cache" / "workbuddy-plugins-local" / "harmony-library"
SKILL_CACHE = Path.home() / ".workbuddy" / ".skill-list-cache.json"


def run(*args, check=True, capture=True):
    env = dict(os.environ)
    env["GIT_TERMINAL_PROMPT"] = "0"
    p = subprocess.run(args, cwd=str(ROOT), text=True, capture_output=capture, env=env)
    if check and p.returncode != 0:
        raise RuntimeError(f"命令失败: {' '.join(args)}\n{p.stdout}{p.stderr}")
    return p


def git(*args, check=True):
    return run("git", "-c", "credential.https://github.com.helper=",
               "-c", "credential.helper=manager", *args, check=check)


def read_version():
    d = json.loads(PLUGIN_JSON.read_text(encoding="utf-8"))
    return d["version"], d


def bump_version(v, kind):
    m = re.fullmatch(r"(\d+)\.(\d+)\.(\d+)", v)
    if not m:
        raise ValueError(f"非法语义化版本: {v}")
    a, b, c = (int(x) for x in m.groups())
    if kind == "major":
        return f"{a+1}.0.0"
    if kind == "minor":
        return f"{a}.{b+1}.0"
    return f"{a}.{b}.{c+1}"


def archive_current(version):
    """从 git HEAD 归档当前版本（真正的旧版代码），不归档未提交改动。"""
    ARCHIVES.mkdir(parents=True, exist_ok=True)
    out = ARCHIVES / f"harmony-library-v{version}.zip"
    if out.exists():
        with zipfile.ZipFile(out) as z:
            count = len(z.namelist())
        print(f"[归档] v{version} 已存在，跳过: {out} ({count} 文件)")
        return out
    git("archive", "--format=zip", f"--output={out}", "HEAD")
    with zipfile.ZipFile(out) as z:
        count = len(z.namelist())
    print(f"[归档] v{version} -> {out} ({count} 文件)")
    return out


def get_token():
    tok = os.environ.get("GITHUB_TOKEN")
    if tok:
        return tok
    env = dict(os.environ)
    env["GIT_TERMINAL_PROMPT"] = "0"
    p = subprocess.run(
        ["git", "-c", "credential.https://github.com.helper=",
         "-c", "credential.helper=manager", "credential", "fill"],
        input="protocol=https\nhost=github.com\n\n",
        text=True, capture_output=True, env=env,
    )
    cred = dict(line.split("=", 1) for line in p.stdout.strip().splitlines() if "=" in line)
    if not cred.get("password"):
        raise RuntimeError("未找到 GitHub 凭据（Windows 凭据管理器或 GITHUB_TOKEN）")
    return cred["password"]


def github_api(path, payload=None, token=None):
    token = token or get_token()
    data = json.dumps(payload, ensure_ascii=False).encode("utf-8") if payload is not None else None
    req = urllib.request.Request(
        f"https://api.github.com/repos/{OWNER}/{REPO}{path}",
        data=data,
        headers={
            "Authorization": f"Bearer {token}",
            "Accept": "application/vnd.github+json",
            "Content-Type": "application/json",
            "User-Agent": "harmony-library-release",
            "X-GitHub-Api-Version": "2022-11-28",
        },
        method="POST" if data is not None else "GET",
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"GitHub API {e.code}: {e.read().decode('utf-8')[:500]}")


def sync_local(new_version, old_version):
    """同步用户级 skill 入口 + cache 安装副本 + 清 skill 缓存。"""
    # 用户级 SKILL.md：只改 frontmatter version 行
    if USER_SKILL.is_file():
        s = USER_SKILL.read_text(encoding="utf-8")
        s = re.sub(r"^version: .*$", f"version: {new_version}", s, count=1, flags=re.M)
        USER_SKILL.write_text(s, encoding="utf-8")
        print(f"[同步] 用户级入口 version -> {new_version}")
    # cache 安装副本整体替换
    new_cache = CACHE_ROOT / new_version
    if CACHE_ROOT.exists():
        shutil.rmtree(CACHE_ROOT)
    shutil.copytree(ROOT, new_cache, ignore=shutil.ignore_patterns(".git"))
    print(f"[同步] cache -> {new_cache}")
    if SKILL_CACHE.exists():
        SKILL_CACHE.unlink()
        print("[同步] 已清 .skill-list-cache.json（下次加载重扫）")
    # 记录归档索引
    idx = ARCHIVES / "index.json"
    items = json.loads(idx.read_text(encoding="utf-8")) if idx.is_file() else []
    items.append({
        "version": old_version,
        "file": f"harmony-library-v{old_version}.zip",
        "archivedAt": datetime.datetime.now().astimezone().isoformat(timespec="seconds"),
        "reason": f"升级至 v{new_version}",
    })
    idx.write_text(json.dumps(items, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def main():
    ap = argparse.ArgumentParser(description="harmony-library 一键发布与旧版归档")
    ap.add_argument("--bump", choices=["patch", "minor", "major"], default="patch")
    ap.add_argument("--sync-local", action="store_true", help="同步用户级 skill 入口与 cache 安装副本")
    ap.add_argument("--notes", default="", help="Release notes 正文（留空自动生成）")
    ap.add_argument("--archive-only", action="store_true", help="仅归档当前版本 zip，不升级不推送")
    args = ap.parse_args()

    old_version, manifest = read_version()
    if args.archive_only:
        archive_current(old_version)
        return

    status = git("status", "--porcelain").stdout.strip()
    if status:
        raise RuntimeError(f"工作树不干净，请先提交或 stash：\n{status}")

    archive_current(old_version)
    new_version = bump_version(old_version, args.bump)
    manifest["version"] = new_version
    PLUGIN_JSON.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"[升版] v{old_version} -> v{new_version}")

    tag = f"v{new_version}"
    msg = f"chore: release {tag} (archive v{old_version})"
    git("add", "-A")
    git("-c", "user.name=XL_HJ",
        "-c", "user.email=75149037+Silent-GitHub01@users.noreply.github.com",
        "commit", "-m", msg)
    git("push", "origin", "main")
    commit_sha = git("rev-parse", "HEAD").stdout.strip()
    print(f"[推送] {commit_sha}")

    notes = args.notes.strip() or (
        f"## harmony-library {tag}\n\n"
        f"版本升级：v{old_version} → {tag}（bump {args.bump}）\n\n"
        f"上一版本 v{old_version} 已自动归档为 zip："
        f"`harmony-library-v{old_version}.zip`（本地归档目录 `{ARCHIVES}`）。\n\n"
        f"完整技能包含 17 个子 skill（oh-story 14 fork + story-audit + story-patchwork）。"
    )
    rel = github_api("/releases", {
        "tag_name": tag,
        "target_commitish": "main",
        "name": f"{tag} — harmony-library",
        "body": notes,
        "draft": False,
        "prerelease": False,
    })
    print(f"[发布] {rel['html_url']}")

    if args.sync_local:
        sync_local(new_version, old_version)

    print(f"[完成] {tag} | commit {commit_sha[:7]} | 归档 v{old_version}")


if __name__ == "__main__":
    main()

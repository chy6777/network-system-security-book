#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
按文件名或相对路径，自动下载单个文件（自动处理分片、合并、SHA-256 校验）。
本脚本可单独下载使用，不依赖本地其它文件；找不到本地 manifest.json 时会自动从主仓库获取。

示例：
  python download_file.py --list 视频1-2
  python download_file.py "assets/videos/04-视频1-2-网络安全模型视频讲解-视频1-2-网络安全模型视频讲解.mp4"
  python download_file.py Kerberos --flat -o .
"""
import argparse
import hashlib
import json
import os
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

DEFAULT_OWNER = "chy6777"
DEFAULT_MAIN_REPO = "network-system-security-book"
DEFAULT_BRANCH = "main"
MANIFEST_RAW = f"https://raw.githubusercontent.com/{DEFAULT_OWNER}/{DEFAULT_MAIN_REPO}/{DEFAULT_BRANCH}/manifest.json"


def http_open(url: str, retries: int = 4, timeout: int = 60):
    last_err = None
    for attempt in range(1, retries + 1):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "network-system-security-book-downloader/1.0"})
            return urllib.request.urlopen(req, timeout=timeout)
        except Exception as e:
            last_err = e
            if attempt < retries:
                wait = 2 * attempt
                print(f"  连接失败，{wait} 秒后重试（第 {attempt}/{retries} 次）：{e}")
                time.sleep(wait)
    raise RuntimeError(f"下载失败（已重试 {retries} 次）：{url}\n原因：{last_err}")


def raw_url(owner: str, repo: str, branch: str, repo_path: str) -> str:
    quoted = urllib.parse.quote(repo_path.replace("\\", "/"), safe="/")
    return f"https://raw.githubusercontent.com/{owner}/{repo}/{branch}/{quoted}"


def download_to(url: str, dest: Path):
    dest.parent.mkdir(parents=True, exist_ok=True)
    with http_open(url) as r, open(dest, "wb") as f:
        total = int(r.headers.get("Content-Length") or 0)
        done = 0
        while True:
            chunk = r.read(1024 * 1024)
            if not chunk:
                break
            f.write(chunk)
            done += len(chunk)
            if total:
                print(f"\r  下载中：{done / 1048576:.1f} / {total / 1048576:.1f} MiB ({done * 100 // total}%)", end="", flush=True)
        if total:
            print()


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(4 * 1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def load_manifest(path_arg: str = None) -> dict:
    candidates = []
    if path_arg:
        candidates.append(Path(path_arg))
    script_dir = Path(__file__).resolve().parent
    candidates.extend([Path.cwd() / "manifest.json", script_dir / "manifest.json"])
    for c in candidates:
        if c.is_file():
            return json.loads(c.read_text(encoding="utf-8"))
    print("本地未找到 manifest.json，正在从主仓库获取文件清单……")
    with http_open(MANIFEST_RAW) as r:
        return json.loads(r.read().decode("utf-8"))


def select_files(entries, query: str):
    q = query.strip().replace("\\", "/").lower()
    exact = [e for e in entries if e["path"].lower() == q]
    if exact:
        return exact
    matches = [e for e in entries if q in e["path"].lower()]
    if not matches:
        return []
    # 若唯一且只有一个文件名完全匹配 query，也视为精确匹配
    name_exact = [e for e in matches if Path(e["path"]).name.lower() == q]
    if name_exact:
        return name_exact
    return matches


def fetch_and_merge(entry, owner, branch, dest: Path):
    repo = entry["repo"]
    if entry["storage"] == "direct":
        url = raw_url(owner, repo, branch, entry["repo_path"])
        print(f"下载直接文件：{entry['path']}\n来源：{url}")
        with tempfile.TemporaryDirectory(prefix="book_dl_") as td:
            tmp = Path(td) / Path(entry["path"]).name
            download_to(url, tmp)
            if tmp.stat().st_size != entry["size"]:
                raise RuntimeError(f"文件大小不符：期望 {entry['size']}，实际 {tmp.stat().st_size}")
            got = sha256_file(tmp)
            if got != entry["sha256"]:
                raise RuntimeError(f"SHA-256 校验失败：{got}")
            dest.parent.mkdir(parents=True, exist_ok=True)
            tmp.replace(dest)
    else:
        print(f"该文件较大，已切分为 {len(entry['parts'])} 个分片，将依次下载并合并：{entry['path']}")
        with tempfile.TemporaryDirectory(prefix="book_parts_") as td:
            part_paths = []
            for idx, (rp, want_sha) in enumerate(zip(entry["parts"], entry.get("part_sha256", [])), 1):
                url = raw_url(owner, repo, branch, rp)
                tmp = Path(td) / f"part_{idx:03d}"
                print(f"[{idx}/{len(entry['parts'])}] {Path(rp).name}")
                download_to(url, tmp)
                if want_sha:
                    got_part = sha256_file(tmp)
                    if got_part != want_sha:
                        raise RuntimeError(f"分片 SHA-256 校验失败：{rp}")
                part_paths.append(tmp)
            dest.parent.mkdir(parents=True, exist_ok=True)
            tmp_out = Path(td) / "merged_output.bin"
            with open(tmp_out, "wb") as out:
                for pp in part_paths:
                    with open(pp, "rb") as inp:
                        for chunk in iter(lambda: inp.read(4 * 1024 * 1024), b""):
                            out.write(chunk)
            got = sha256_file(tmp_out)
            if got != entry["sha256"]:
                raise RuntimeError(f"合并后 SHA-256 校验失败：期望 {entry['sha256']}，实际 {got}")
            if tmp_out.stat().st_size != entry["size"]:
                raise RuntimeError("合并后文件大小不符")
            if dest.exists():
                dest.unlink()
            tmp_out.replace(dest)
    print(f"下载完成且 SHA-256 校验通过：\n  {dest.resolve()}\n  大小：{entry['size'] / 1048576:.2f} MiB")


def main():
    ap = argparse.ArgumentParser(description="下载教材中的单个文件（支持大文件自动合并分片）")
    ap.add_argument("query", nargs="?", help="原文件完整相对路径、文件名或部分关键词（如 Kerberos、DES算法）")
    ap.add_argument("--list", nargs="?", const="", metavar="关键词", help="列出文件清单（可带筛选关键词）")
    ap.add_argument("-o", "--output", default="downloaded", help="输出目录（默认 ./downloaded，保留原目录结构）")
    ap.add_argument("--flat", action="store_true", help="不保留子目录，直接放在输出目录下")
    ap.add_argument("--manifest", help="本地 manifest.json 路径（可选）")
    args = ap.parse_args()

    manifest = load_manifest(args.manifest)
    owner = manifest.get("owner", DEFAULT_OWNER)
    branch = manifest.get("branch", DEFAULT_BRANCH)
    entries = manifest["files"]

    if args.list is not None:
        kw = args.list.lower()
        shown = [e for e in entries if kw in e["path"].lower()]
        print(f"共匹配 {len(shown)} 个文件（总计 {len(entries)} 个）：")
        for e in shown:
            kind = f"分片x{len(e['parts'])}" if e["storage"] == "split" else "直接文件"
            print(f"  [{kind:8s}] {e['size']/1048576:8.2f} MiB  {e['path']}  ->  {e['repo']}")
        return

    query = args.query
    if not query:
        query = input("请输入文件名或关键词（输入 list 查看全部文件）：").strip()
        if query.lower() == "list":
            for e in entries:
                print(f"{e['size']/1048576:8.2f} MiB  {e['path']}")
            return

    matches = select_files(entries, query)
    if not matches:
        print(f"没有找到匹配“{query}”的文件。可先用：python download_file.py --list {query}")
        sys.exit(1)
    if len(matches) > 1:
        print(f"关键词“{query}”匹配到 {len(matches)} 个文件，请输入序号选择：")
        for i, e in enumerate(matches, 1):
            print(f"  {i:2d}. ({e['size']/1048576:.2f} MiB, {e['storage']}) {e['path']}")
        choice = input(f"输入 1-{len(matches)}：").strip()
        if not choice.isdigit() or not (1 <= int(choice) <= len(matches)):
            print("输入无效，已取消。")
            sys.exit(2)
        chosen = matches[int(choice) - 1]
    else:
        chosen = matches[0]
        print(f"匹配到文件：{chosen['path']}")

    out_base = Path(args.output)
    dest = (out_base / Path(chosen["path"]).name) if args.flat else (out_base / Path(chosen["path"]))
    fetch_and_merge(chosen, owner, branch, dest)


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
一键下载并还原《网络系统安全》完整目录（或仅正文部分）。
从各 GitHub 仓库下载 ZIP 包（无需安装 git），提取文件、合并大文件分片并逐个校验 SHA-256。
本脚本可单独下载使用。
"""
import argparse
import hashlib
import json
import shutil
import tempfile
import time
import urllib.request
import zipfile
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
                time.sleep(2 * attempt)
                print(f"  下载中断，{2 * attempt} 秒后重试：{e}")
    raise RuntimeError(f"无法下载：{url}，原因：{last_err}")


def load_manifest(path_arg=None):
    if path_arg and Path(path_arg).is_file():
        return json.loads(Path(path_arg).read_text(encoding="utf-8"))
    for c in [Path.cwd() / "manifest.json", Path(__file__).resolve().parent / "manifest.json"]:
        if c.is_file():
            return json.loads(c.read_text(encoding="utf-8"))
    print("正在从主仓库读取文件清单 manifest.json……")
    api_manifest = f"https://api.github.com/repos/{DEFAULT_OWNER}/{DEFAULT_MAIN_REPO}/contents/manifest.json?ref={DEFAULT_BRANCH}"
    for url, hdrs in [(MANIFEST_RAW, {}), (api_manifest, {"Accept": "application/vnd.github.raw+json"})]:
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "network-system-security-book-downloader/1.1", **hdrs})
            with urllib.request.urlopen(req, timeout=30) as r:
                data = json.loads(r.read().decode("utf-8"))
            if isinstance(data, dict) and "content" in data and "files" not in data:
                import base64
                data = json.loads(base64.b64decode(data["content"]).decode("utf-8"))
            return data
        except Exception:
            continue
    raise RuntimeError("无法在线获取 manifest.json，请手动下载后用 --manifest 指定。")


def download_zip(owner, repo, branch, dest: Path):
    urls = [
        f"https://codeload.github.com/{owner}/{repo}/zip/refs/heads/{branch}",
        f"https://github.com/{owner}/{repo}/archive/refs/heads/{branch}.zip",
    ]
    last_err = None
    for url in urls:
        print(f"\n=== 下载仓库压缩包：{repo} ===\n{url}")
        try:
            with http_open(url, timeout=120) as r, open(dest, "wb") as f:
                total = int(r.headers.get("Content-Length") or 0)
                done = 0
                last_pct = -1
                while True:
                    chunk = r.read(4 * 1024 * 1024)
                    if not chunk:
                        break
                    f.write(chunk)
                    done += len(chunk)
                    if total:
                        pct = done * 100 // total
                        if pct != last_pct and pct % 5 == 0:
                            print(f"\r  已下载 {done/1048576:.1f} / {total/1048576:.1f} MiB ({pct}%)", end="", flush=True)
                            last_pct = pct
                print(f"\n  压缩包下载完成：{done/1048576:.1f} MiB")
                if done > 0:
                    return
        except Exception as e:
            last_err = e
            print(f"  当前压缩包地址下载中断，尝试备用地址……（{str(e)[:80]}）")
    raise RuntimeError(f"仓库 {repo} 压缩包下载失败：{last_err}")


def safe_member_name(member_name: str) -> str:
    # ZIP 内中文文件名在 codeload 中是 UTF-8 编码；无需转换分隔符之外的字符
    return member_name.replace("\\", "/")


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(4 * 1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def main():
    ap = argparse.ArgumentParser(description="下载全部仓库并还原完整电子书目录")
    ap.add_argument("-o", "--output", default="downloaded_book", help="还原后的根目录（默认 ./downloaded_book）")
    ap.add_argument("--no-videos", action="store_true", help="只下载主项目中的正文、图片、网页与习题（不下载约 1.4GB 视频）")
    ap.add_argument("--repos", help="只处理指定仓库（逗号分隔仓库名），默认处理所需全部仓库")
    ap.add_argument("--manifest", help="本地 manifest.json 路径（可选）")
    args = ap.parse_args()

    m = load_manifest(args.manifest)
    owner = m.get("owner", DEFAULT_OWNER)
    branch = m.get("branch", DEFAULT_BRANCH)

    if args.repos:
        wanted = {s.strip() for s in args.repos.split(",") if s.strip()}
        files = [e for e in m["files"] if e["repo"] in wanted]
    elif args.no_videos:
        files = [e for e in m["files"] if e["repo"] == m.get("main_repo", DEFAULT_MAIN_REPO)]
    else:
        files = m["files"]

    by_repo = {}
    for e in files:
        by_repo.setdefault(e["repo"], []).append(e)

    out_root = Path(args.output)
    out_root.mkdir(parents=True, exist_ok=True)
    print(f"将处理 {len(by_repo)} 个仓库、{len(files)} 个目标文件，输出到：{out_root.resolve()}")

    ok_count = 0
    fail_count = 0
    with tempfile.TemporaryDirectory(prefix="book_zips_") as td:
        td_path = Path(td)
        for repo, entries in sorted(by_repo.items(), key=lambda kv: (kv[0] != m.get("main_repo", DEFAULT_MAIN_REPO), kv[0])):
            zip_path = td_path / f"{repo}.zip"
            download_zip(owner, repo, branch, zip_path)
            extract_dir = td_path / f"extract_{repo}"
            extract_dir.mkdir(parents=True, exist_ok=True)
            print(f"解压并提取 {len(entries)} 个文件……")
            part_counter = 0
            with zipfile.ZipFile(zip_path, "r") as zf:
                # 找到压缩包顶层目录（通常是 <repo>-main）
                top_names = sorted({n.split("/")[0] for n in zf.namelist() if n.strip("/")})
                top = top_names[0]
                members = {safe_member_name(info.filename): info for info in zf.infolist()}
                for e in entries:
                    dest = out_root / Path(e["path"])
                    try:
                        if dest.exists() and dest.stat().st_size == e["size"] and sha256_file(dest) == e["sha256"]:
                            ok_count += 1
                            print(f"  [已存在且校验通过] {e['path']}")
                            continue
                        dest.parent.mkdir(parents=True, exist_ok=True)
                        if e["storage"] == "direct":
                            member_key = f"{top}/{e['repo_path']}"
                            if member_key not in members:
                                raise RuntimeError(f"压缩包内缺少 {member_key}")
                            with zf.open(members[member_key]) as src, open(dest, "wb") as out:
                                shutil.copyfileobj(src, out, length=4 * 1024 * 1024)
                        else:
                            # 先提取到临时目录，再按顺序合并
                            tmp_parts = []
                            for idx, rp in enumerate(e["parts"], 1):
                                member_key = f"{top}/{rp}"
                                if member_key not in members:
                                    raise RuntimeError(f"压缩包内缺少分片 {member_key}")
                                part_counter += 1
                                tp = td_path / f"p_{part_counter:06d}_{idx:03d}.part"
                                with zf.open(members[member_key]) as src, open(tp, "wb") as out:
                                    shutil.copyfileobj(src, out, length=4 * 1024 * 1024)
                                tmp_parts.append(tp)
                            with open(dest, "wb") as out:
                                for tp in tmp_parts:
                                    with open(tp, "rb") as inp:
                                        shutil.copyfileobj(inp, out, length=4 * 1024 * 1024)
                                    tp.unlink()

                        if dest.stat().st_size != e["size"] or sha256_file(dest) != e["sha256"]:
                            raise RuntimeError("SHA-256 或文件大小校验失败")
                        ok_count += 1
                        print(f"  [OK] {e['path']} ({e['size']/1048576:.2f} MiB)")
                    except Exception as ex:
                        fail_count += 1
                        print(f"  [失败] {e['path']}：{ex}")
            # 释放解压目录空间（部分系统 delete 权限有限，zip 在临时目录退出时会整体清理）
            shutil.rmtree(extract_dir, ignore_errors=True)

    print("\n==============================")
    print(f"处理完成：成功 {ok_count} 个，失败 {fail_count} 个。")
    print(f"成品位置：{out_root.resolve()}")
    if args.no_videos:
        print("提示：本次未下载视频，HTML 中的视频播放需后续补齐 assets/videos/ 下文件。")
    else:
        print("打开“网络系统安全-图文版.html”即可离线阅读全文并观看本地视频。")
    if fail_count:
        raise SystemExit(2)


if __name__ == "__main__":
    main()

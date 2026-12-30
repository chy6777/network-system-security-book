# 单文件下载与校验速查

详细说明请先看主仓库 [README.md](../README.md)。这里汇总常用命令（Windows CMD 可直接复制，其他系统把 `set` 换行写法调整为对应 shell 即可，curl 命令本身通用）。

## 1. 用 Python 脚本按关键词下载（推荐）

下载主仓库根目录的 `download_file.py` 后：

```bat
python download_file.py --list DES
python download_file.py DES算法
python download_file.py "assets/videos/08-视频3-2-Kerberos认证视频讲解-视频3-2-Kerberos认证视频讲.mp4"
python download_file.py --list 视频
```

## 2. 命令行下载 Raw 文件

```bat
curl -L --retry 3 "这里替换成Raw直链" -o "本地文件名"
```

## 3. 手动下载分片后的合并

假设某目录里有：

```text
示例.mp4.part001
示例.mp4.part002
示例.mp4.part003
```

执行：

```bat
python merge_parts.py "分片所在目录"
```

如果想校验哈希（SHA-256），在 Windows CMD 中也可使用系统自带 `certutil`：

```bat
certutil -hashfile "示例.mp4" SHA256
```

把输出的一串十六进制哈希与 `docs/VIDEOS.md` 或 `manifest.json` 中记录的 `sha256` 对比，一致即表示文件无损完整。

## 4. 查看全部原始文件路径

在 `manifest.json` 中搜索 `"path"` 字段，或运行：

```bat
python -c "import json; [print(f['path']) for f in json.load(open('manifest.json', encoding='utf-8'))['files']]"
```

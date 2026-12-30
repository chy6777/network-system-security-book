# 《网络系统安全》离线图文教材（多仓库分发与下载指南）

> **版权与免责声明（请务必先阅读）**
> 本教材内容整理自高等教育出版社“云创数字教材平台”（https://ehep.com.cn），**版权归原作者、高等教育出版社及相关权利人所有**。本仓库群仅供**个人学习、离线查阅与资料备份交流**使用，**请勿传播牟利、严禁商用**。如有侵权，请通过 [Issues](https://github.com/chy6777/network-system-security-book/issues) 联系，核实后将立即删除相关内容。完整条款见 [DISCLAIMER.md](DISCLAIMER.md) 与 [原书 README](payload/README.md)。

---

## 一、这是什么项目？

原电子书稿总大小约 **1.58 GB**（513 个原始文件，含 25 个配套视频约 1.42 GB）。由于 GitHub 普通 Git 仓库有 **单文件 100 MiB 硬限制**（50 MB 以上会警告），并建议单仓库体积控制在 **1 GB 以内**，因此拆分为 **1 个主项目 + 4 个视频子仓库**：

- **主项目（本仓库 `network-system-security-book`）**：完整保留原目录中的非视频内容——`网络系统安全-图文版.html`、`网络系统安全-图文版.md`、`网络系统安全-全文.md`、`chapters/`、`html/`、`media/`（含试卷与播放页）、`raw/`（结构化数据与脚本）、`assets/images/` 与 `assets/posters/` 等全部图片资源（共 488 个原始文件，约 86 MiB）。
  - 原始文件统一放在 [`payload/`](payload/) 目录下，保持原书的相对目录结构不变。
  - 原书作者写的说明文档见 [`payload/README.md`](payload/README.md)。
- **4 个视频子仓库**：共同存放全部 25 个视频（`assets/videos/` 下文件，约 1.42 GB）。超过 **45 MiB** 的视频已切分为 `.part001`、`.part002` …… 分片，每个存放文件均小于 GitHub 50 MB 警告线。
- 主项目的下载/合并脚本会在下载后把各仓库内容还原成原书完整目录结构（含 `README.md`、`chapters/`、`assets/videos/*.mp4` 等），并逐个做 **SHA-256 校验**。

### 仓库清单

| 仓库 | 内容 | 链接 |
| --- | --- | --- |
| [`network-system-security-book`](https://github.com/chy6777/network-system-security-book) | 主项目（正文/图片/习题/脚本）；源数据 86.45 MiB | [进入仓库](https://github.com/chy6777/network-system-security-book) |
| [`network-system-security-book-videos-01`](https://github.com/chy6777/network-system-security-book-videos-01) | 视频子仓库（6 个原始视频文件对应的数据/分片）；源数据 353.91 MiB | [进入仓库](https://github.com/chy6777/network-system-security-book-videos-01) |
| [`network-system-security-book-videos-02`](https://github.com/chy6777/network-system-security-book-videos-02) | 视频子仓库（8 个原始视频文件对应的数据/分片）；源数据 356.08 MiB | [进入仓库](https://github.com/chy6777/network-system-security-book-videos-02) |
| [`network-system-security-book-videos-03`](https://github.com/chy6777/network-system-security-book-videos-03) | 视频子仓库（5 个原始视频文件对应的数据/分片）；源数据 353.74 MiB | [进入仓库](https://github.com/chy6777/network-system-security-book-videos-03) |
| [`network-system-security-book-videos-04`](https://github.com/chy6777/network-system-security-book-videos-04) | 视频子仓库（6 个原始视频文件对应的数据/分片）；源数据 355.96 MiB | [进入仓库](https://github.com/chy6777/network-system-security-book-videos-04) |

---

## 二、快速下载方式（三选一）

### 方法 1：一键下载并还原整本书（最省事，推荐）

只需要电脑装有 **Python 3**（无需安装 Git，脚本会自动下载各仓库 ZIP 并合并分片）：

1. 下载本仓库根目录的 [`download_all.py`](https://github.com/chy6777/network-system-security-book/blob/main/download_all.py)（点击链接后点右上角 **Download raw file** 下载按钮，不要直接复制网页 HTML）。
2. 在保存脚本的目录打开终端（Windows 可在资源管理器地址栏输入 `cmd` 回车），运行：

```bat
cd /d 你保存脚本的目录
python download_all.py
```

也可以直接下载本仓库里的 [`download_all.cmd`](https://github.com/chy6777/network-system-security-book/blob/main/download_all.cmd) 后双击运行。

常用选项：

```bat
:: 只下载正文、插图、网页与习题（约 86 MiB，不含 1.4GB 视频）
python download_all.py --no-videos

:: 指定输出目录
python download_all.py -o D:\study\network-security-book
```

默认还原到当前目录下的 **`downloaded_book/`** 文件夹。完成后双击 `downloaded_book/网络系统安全-图文版.html` 即可离线阅读全文并播放本地视频（如果下载了视频）。

> 提示：如果脚本运行时提示找不到本地 `manifest.json`，它会自动从本仓库 Raw 地址在线读取清单，因此单独下载这一个 `.py` 文件就能用。

### 方法 2：只下载某一个文件（支持超大视频自动合并）

#### 方式 A：用 `download_file.py` 自动下载（推荐，不怕分片多）

只需下载本仓库根目录的 [`download_file.py`](https://github.com/chy6777/network-system-security-book/blob/main/download_file.py)（或本目录下的 `download_file.cmd`），然后：

> 网络适应性：脚本下载文件时默认优先走 GitHub Raw 直链；如果所在网络访问 `raw.githubusercontent.com` 不稳定，会自动切换 GitHub 官方 Contents API 直读通道（公开仓库无需登录即可用，注意未登录 API 每小时每 IP 有 60 次调用额度，单个视频最多 7 个分片，一般足够用）。下载后的每个分片和最终文件都会核对 SHA-256。

```bat
:: 1. 搜索文件名，查看想下载的文件叫什么
python download_file.py --list Kerberos
python download_file.py --list 视频

:: 2. 输入完整路径、文件名或足够精确的关键词即可下载（自动下载分片、合并、校验）
python download_file.py "assets/videos/04-视频1-2-网络安全模型视频讲解-视频1-2-网络安全模型视频讲解.mp4"

:: 3. 只输入关键词也行；如果有多个匹配，脚本会列出序号让你选
python download_file.py Kerberos

:: 直接下载到当前目录（不保留原相对子目录）
python download_file.py DES算法 --flat -o .
```

下载结果默认保存在当前目录的 **`downloaded/`** 下（保留原书的相对目录路径），完成后自动校验原文件 SHA-256。

#### 方式 B：纯浏览器手动下载单个文件

**情况 1：普通未分片文件（小于 45 MiB）**

1. 打开上面对应的仓库，在 `payload/` 目录中找到文件（视频请先看 [`docs/VIDEOS.md`](docs/VIDEOS.md) 中的直达链接）。
2. 点击文件进入详情页，点击右上角的 **下载图标（Download raw file）** 保存。
   - 注意：不要直接保存 GitHub 的 HTML 网页源码！图片、MP4、ZIP 等必须点 `Raw` 或 `Download raw file`。
3. 也可以使用命令行直接下载 Raw 直链（`docs/VIDEOS.md` 已给出每个文件的 Raw 链接）：

```bat
:: Windows CMD 用 curl（Win10/11 自带）
curl -L "RAW直链地址" -o "保存的文件名"

:: 或 PowerShell
powershell -NoProfile -Command "Invoke-WebRequest -UseBasicParsing -Uri 'RAW直链地址' -OutFile '保存的文件名'"
```

**情况 2：已分片的大视频（文件名以 `.part001`、`.part002` …… 结尾）**

1. 打开 [`docs/VIDEOS.md`](docs/VIDEOS.md)，找到目标视频对应的全部分片链接。
2. 逐个点击分片链接，进入页面后点右上角 **Download raw file**，把 `.part001`、`.part002` …… 全部下载到**同一个文件夹**里（保持原始文件名，不要重命名）。
3. 下载本仓库的 [`merge_parts.py`](https://github.com/chy6777/network-system-security-book/blob/main/merge_parts.py)（或子仓库里自带的 `merge_parts.py`），运行：

```bat
:: 把“分片所在文件夹路径”替换成你的实际路径（例如 C:\Users\你的用户名\Downloads）
python merge_parts.py "C:\Users\你的用户名\Downloads"

:: 或者直接传入 part001 的完整路径：
python merge_parts.py "C:\Users\你的用户名\Downloads\04-视频1-2-xxx.mp4.part001"
```

脚本会自动找到同一组的所有 `.part001`、`.part002` …… 按顺序合并成原 `.mp4` 文件，并自动计算 SHA-256 与清单核对。默认保留分片，如需合并后自动删除分片可加参数 `--clean-parts`。

### 方法 3：用 `git clone` 下载指定仓库

```bat
:: 只克隆主项目（正文+图片+习题，约百 MB）
git clone https://github.com/chy6777/network-system-security-book.git

:: 只克隆某一个视频子仓库，然后在仓库目录内合并所有视频分片
git clone https://github.com/chy6777/network-system-security-book-videos-01.git
cd network-system-security-book-videos-01
python merge_parts.py payload --output-dir merged_videos
```

> 合并出的视频会放在 `merged_videos/` 中；也可以不加 `--output-dir`，直接合并到仓库内 `payload/assets/videos/` 下。

---

## 三、为什么这样切分？分片与校验规则

1. **切分阈值**：任何大于 `45 MiB`（47,185,920 字节）的文件按顺序切分为固定大小的块，命名为 `<原文件名>.part001`、`<原文件名>.part002` ……（后缀直接追加在原文件名后面，因此合并时只需去掉 `.part001` 部分）。不大于 45 MiB 的文件原样存放，方便直接通过 Raw 链接下载。
2. **仓库体积控制**：4 个视频仓库按体积均衡分组，每个仓库源数据约 350 MiB，远低于 GitHub 建议的 1 GB 软上限。
3. **不用 Git LFS**：普通 Git 对象即可存储，用户不需要安装 Git LFS，且可以直接用浏览器或 `curl` 下载 Raw 文件。
4. **完整性保障**：`manifest.json` 记录了全部 513 个原始文件的字节大小、原文件 SHA-256、每个分片的 SHA-256 以及它们所在的仓库和路径。所有脚本在下载和合并后都会核对，确保字节级还原。
5. **禁用换行符转换**：各仓库配置了 `.gitattributes`（`* -text`），防止 Windows Git 的 `autocrlf` 修改文本或分片字节。

## 四、辅助文档与脚本索引

- [`docs/VIDEOS.md`](docs/VIDEOS.md)：25 个视频的存放位置、原文件 SHA-256、每个分片的网页下载链接与 Raw 直链
- [`docs/SINGLE-FILE-GUIDE.md`](docs/SINGLE-FILE-GUIDE.md)：单文件下载/单分片下载/校验的详细命令速查
- [`manifest.json`](manifest.json)：完整机器可读清单（513 个文件全部记录）
- [`download_all.py`](download_all.py)：一键拉取多仓库 ZIP、合并分片、还原完整书稿
- [`download_file.py`](download_file.py)：按关键词/路径自动下载单个文件并合并校验
- [`merge_parts.py`](merge_parts.py)：合并本地 `.part001` 等分片并做 SHA-256 校验
- [`DISCLAIMER.md`](DISCLAIMER.md)：版权与免责声明

## 五、常见问题（FAQ）

- **浏览器直接打开 Raw 视频链接在页面里播放了，怎么下载？** 在播放页面右键选择“视频另存为”，或者回到文件的 GitHub 页面点击右上角下载按钮，或使用 `curl -L` 命令下载。
- **下载 `.part002` 时报找不到？** 确认你进入的是文件所在的那个视频仓库分支 `main` 的 `payload/assets/videos/` 目录，或直接使用 [`docs/VIDEOS.md`](docs/VIDEOS.md) 里核对过的链接。
- **可以不下载视频只读正文吗？** 可以。运行 `python download_all.py --no-videos`，或只克隆/下载主仓库，解压后直接打开 `payload/网络系统安全-图文版.html` 即可阅读正文和插图（视频需补齐 `assets/videos/` 后才能离线播放）。
- **平台里的交互组件/思维导图能离线吗？** 与原稿一致：在线交互 iframe 仍需联网登录原教材平台；本地正文、图片、习题文本与已下载视频均可离线查看。详情见原书 [`payload/README.md`](payload/README.md)。

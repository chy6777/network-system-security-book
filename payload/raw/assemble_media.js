const fs = require('fs');
const path = require('path');

const root = path.dirname(__dirname);
const rawDir = __dirname;

const read = (f, dflt) => {
  if (!fs.existsSync(f)) return dflt;
  let s = fs.readFileSync(f, 'utf8');
  try { if (s[0] === '"') s = JSON.parse(s); } catch (e) {}
  try { return typeof s === 'string' ? JSON.parse(s) : s; } catch (e) { return dflt; }
};

const media = read(path.join(rawDir, 'media.json'), []);
const assets = read(path.join(rawDir, 'assets_map.json'), { images: {}, videos: [] });
const videos = read(path.join(rawDir, 'videos.json'), []);
const know = read(path.join(rawDir, 'knowledge_tree.json'), null);

const papersDir = path.join(rawDir, 'papers');
const papers = fs.existsSync(papersDir)
  ? fs.readdirSync(papersDir).filter(f => /^\d+\.json$/.test(f)).sort().map((f, idx) => {
      const p = read(path.join(papersDir, f), {});
      return { no: idx + 1, file: f, ...p };
    })
  : [];
const paperByUuid = new Map();
const paperUuids = ['4aaf05c72d2e4940344bddb95b72c5c9', 'd8b2103a2e3dbf402138dddfbfc212c6', 'edb1ff9e7c811b44ec08967f69b659c2', 'ea2ad01cad7b3a4e6e2954af69cfc4c0', '8d64fd0f8811064fe78bc7f5f8b8896a', '419e403f48d8944aa4f825498eb41aa6', '7dcf7b22d51ef64ab1abd8b12f71e82f', 'e5cc2177c18ea140cc3827e07c71e131', '70d0514d5167274c89da414d2840b20d', 'a21d41ef46c4264ffa09b38e600571cf'];
papers.forEach((p, i) => { p.uuid = paperUuids[i] || ''; p.anchor = 'p' + p.no; paperByUuid.set(p.uuid, p); });

const dedupeTitle = t => {
  let s = String(t || '').replace(/\s+/g, ' ').trim();
  if (s.length > 12) {
    const probe = s.slice(0, 8);
    const idx = s.indexOf(probe, 8);
    if (idx > 4) {
      const a = s.slice(0, idx).trim(), b = s.slice(idx).trim();
      if (a.replace(/\s/g, '') === b.replace(/\s/g, '')) return a;
    }
    const half = Math.floor(s.length / 2);
    for (let d = 0; d < 4; d++) {
      const a = s.slice(0, half - d).trim(), b = s.slice(half - d).trim();
      if (a.length > 4 && a.replace(/\s/g, '') === b.replace(/\s/g, '')) return a;
    }
  }
  return s;
};
const videoLocal = new Map();
(assets.videos || videos).forEach(v => { if (v.local && v.src) videoLocal.set(v.src, v); });
const paperLink = (u, relPrefix) => {
  const m = String(u).match(/paperUuid=([A-Za-z0-9]+)/);
  const p = m && paperByUuid.get(m[1]);
  if (!p) return '';
  return `${relPrefix}media/试卷合集.html#${p.anchor}`;
};

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const norm = s => String(s).replace(/[\s\u3000]/g, '');
const isSymLine = l => /^[\s|⏶⛶▼▲\-—–·•]+$/.test(l);

const imgMap = assets.images || {};
const localImg = u => imgMap[u] || null;

const cleanText = (x, title) => {
  const tNorm = norm(title);
  const lines = String(x).split('\n').map(l => l.replace(/\u00a0/g, ' ').trim()).filter(l => l && !isSymLine(l));
  const out = [];
  for (const l of lines) {
    const ln = norm(l);
    if (ln.length <= 30 && tNorm.includes(ln)) continue;
    out.push(l);
  }
  return out.join('\n').trim();
};

const sections = media.filter(Boolean).sort((a, b) => a.i - b.i);
if (!sections.length) { console.error('no media.json'); process.exit(1); }

const missing = new Set();
const figureHtml = (b, captionHtml, relPrefix) => {
  if (b.h && b.h <= 4) return '';
  const local = localImg(b.src);
  const inline = (b.h && b.h <= 34) || (b.w && b.w <= 34);
  if (!local && /^data:image\/svg/.test(b.src)) {
    return `<p class="formula"><img src="${esc(b.src)}" alt="公式"></p>`;
  }
  const src = local ? relPrefix + local : b.src;
  if (!local) missing.add(b.src);
  if (inline) return `<p class="formula"><img src="${esc(src)}" alt="${esc(captionHtml || '公式')}" loading="lazy"></p>`;
  return `<figure><img src="${esc(src)}" alt="${esc(captionHtml || '')}" loading="lazy">${captionHtml ? `<figcaption>${captionHtml}</figcaption>` : ''}</figure>`;
};
const tableHtml = rows => `<table><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${esc(c).replace(/\n/g, '<br>')}</td>`).join('')}</tr>`).join('')}</tbody></table>`;

const renderSection = (sec, level, relPrefix, forMd) => {
  const segs = sec.path.split('/').filter(Boolean);
  const title = segs[segs.length - 1];
  const out = [];
  out.push({ kind: 'h', level: Math.min(level, 6), text: title, id: 'sec-' + sec.i });

  const blocks = (sec.blocks || []).filter(b => b && b.t);
  let lastText = norm(title);
  let lastImgSrc = '';
  const buf = [];
  const flush = () => {
    if (!buf.length) return;
    const html = buf.join('');
    out.push({ kind: 'html', html });
    buf.length = 0;
  };

  for (let k = 0; k < blocks.length; k++) {
    const b = blocks[k];
    if (b.t === 'h') {
      let x = cleanText(b.x, title);
      if (!x) continue;
      if (norm(x) === lastText) continue;
      if (b.lv <= 3 && norm(title).includes(norm(x))) continue;
      lastText = norm(x);
      flush();
      const lv = Math.min(level + (b.lv >= 5 ? 2 : 1), 6);
      out.push({ kind: 'h', level: lv, text: x });
      continue;
    }
    if (b.t === 'p') {
      let x = cleanText(b.x, title);
      if (!x) continue;
      if (norm(x) === lastText) continue;
      lastText = norm(x);
      buf.push(`<p>${esc(x).replace(/\n/g, '<br>')}</p>`);
      continue;
    }
    if (b.t === 'img') {
      if (b.src === lastImgSrc) continue;
      lastImgSrc = b.src;
      let cap = '';
      const nb = blocks[k + 1];
      if (nb && nb.t === 'p') {
        const cx = cleanText(nb.x, title);
        if (/^(图|表)\s*[0-9一二三四五六七八九十]/.test(cx) && cx.length < 60) { cap = esc(cx); k++; }
      }
      buf.push(figureHtml(b, cap, relPrefix));
      continue;
    }
    if (b.t === 'canvas') {
      const local = b.local || null;
      if (!local) continue;
      buf.push(`<figure><img src="${esc(relPrefix + local)}" alt="知识图谱/思维导图"></figure>`);
      continue;
    }
    if (b.t === 'table') {
      buf.push(tableHtml(b.rows));
      continue;
    }
    if (b.t === 'list') {
      const tag = b.o ? 'ol' : 'ul';
      buf.push(`<${tag}>${b.items.map(i => `<li>${esc(i)}</li>`).join('')}</${tag}>`);
      continue;
    }
    if (b.t === 'video') {
      const vv = videoLocal.get(b.src);
      const local = (vv && vv.local) || (assets.videoMap && assets.videoMap[b.src]);
      const src = local ? relPrefix + local : b.src;
      const poster = vv && vv.posterLocal ? esc(relPrefix + vv.posterLocal) : (local ? '' : (b.poster ? esc(b.poster) : ''));
      buf.push(`<figure class="video"><video controls preload="metadata"${poster ? ` poster="${poster}"` : ''} src="${esc(src)}"></video>${vv ? `<figcaption>${esc(dedupeTitle(vv.title))}</figcaption>` : ''}</figure>`);
      continue;
    }
    if (b.t === 'link') {
      buf.push(`<p class="src-link"><a href="${esc(b.href)}" target="_blank" rel="noreferrer">${esc(b.x || '查看平台原版文档')}</a></p>`);
      continue;
    }
    if (b.t === 'iframe') {
      const u = b.src;
      const pl = paperLink(u, relPrefix);
      const paper = pl ? `<a class="paper-local" href="${esc(pl)}">本地题目文本</a>` : '';
      const label = /paperOnline/.test(u) ? '在线习题（需联网并登录教材平台）' : '在线交互内容（需联网并登录教材平台）';
      buf.push(`<div class="embed"><div class="embed-h">${label}</div><iframe src="${esc(u)}" loading="lazy"></iframe><div class="embed-a">${paper}<a href="${esc(u)}" target="_blank" rel="noreferrer">在新窗口打开</a><code>${esc(u)}</code></div></div>`);
      continue;
    }
  }
  flush();
  return { id: 'sec-' + sec.i, title, path: sec.path, blocks: out, stale: !!sec.stale, words: sec.words };
};

const sectionsOut = sections.map(s => renderSection(s, s.path.split('/').filter(Boolean).length + 1, '', false));

// ---------- 侧边栏目录树 ----------
const buildTree = () => {
  const root = { title: '', depth: 0, children: [], sec: null };
  const byPath = new Map();
  for (const s of sections) {
    const segs = String(s.path).split('/').filter(Boolean);
    let parent = root, acc = '';
    segs.forEach((t, d) => {
      acc = acc ? acc + '/' + t : t;
      let n = byPath.get(acc);
      if (!n) {
        n = { title: t, depth: d + 1, children: [], sec: null };
        byPath.set(acc, n);
        parent.children.push(n);
      }
      if (d === segs.length - 1) n.sec = s;
      parent = n;
    });
  }
  return root;
};
const tree = buildTree();

const treeNodeHtml = n => {
  const hasKids = n.children.length > 0;
  const href = n.sec ? '#sec-' + n.sec.i : '';
  const label = href ? `<a href="${href}">${esc(n.title)}</a>` : `<span class="sb-t">${esc(n.title)}</span>`;
  if (!hasKids) return `<li class="sb-leaf">${label}</li>`;
  const row = `<div class="sb-row">${label}<button class="sb-caret" type="button" aria-label="展开或收起">▾</button></div>`;
  return `<li class="sb-branch">${row}<ul>${n.children.map(treeNodeHtml).join('')}</ul></li>`;
};

const sbScript = `<script>
(function(){
  var sb=document.getElementById('sidebar'),tg=document.getElementById('sbToggle');
  if(!sb)return;
  if(tg)tg.addEventListener('click',function(){sb.classList.toggle('open');});
  sb.addEventListener('click',function(e){
    var c=e.target.closest('.sb-caret');
    if(c){e.preventDefault();var li=c.closest('li');if(li)li.classList.toggle('collapsed');return;}
    var a=e.target.closest('a');
    if(a&&window.innerWidth<=1100)sb.classList.remove('open');
  });
  var links=[].slice.call(sb.querySelectorAll('a[href^="#sec-"]'));
  var byId={};links.forEach(function(a){byId[a.getAttribute('href').slice(1)]=a;});
  var heads=Object.keys(byId).map(function(id){return document.getElementById(id);}).filter(Boolean);
  var last=null,queued=false;
  function mark(){
    queued=false;
    var cur=null;
    for(var i=0;i<heads.length;i++){
      if(heads[i].getBoundingClientRect().top<=120)cur=heads[i];else break;
    }
    if(cur===last)return;
    if(last&&byId[last.id])byId[last.id].classList.remove('active');
    last=cur;
    if(cur&&byId[cur.id]){var a=byId[cur.id];a.classList.add('active');a.scrollIntoView({block:'nearest'});}
  }
  window.addEventListener('scroll',function(){if(!queued){queued=true;requestAnimationFrame(mark);}},{passive:true});
  mark();
})();
</script>`;

const sidebarHtml = (node, headHtml, includeSelf = false) => {
  const items = (includeSelf ? [node] : node.children).map(treeNodeHtml).join('');
  return `<aside class="sidebar" id="sidebar">
<div class="sb-head">${headHtml}</div>
<nav class="sb-nav"><ul class="sb-tree">${items}</ul></nav>
</aside>
<button class="sb-toggle" id="sbToggle" type="button" aria-label="打开目录">目录</button>`;
};

const css = `
:root{--ink:#1f2329;--muted:#6b7280;--line:#e5e7eb;--accent:#2f5ea8;--bg:#eef0f3}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font-family:"Songti SC","SimSun","Source Han Serif SC","Noto Serif CJK SC",serif;font-size:17px;line-height:1.95}
.shell{margin-left:300px;min-height:100vh}
.book{max-width:860px;margin:0 auto;background:#fff;padding:64px 72px 96px;box-shadow:0 2px 24px rgba(0,0,0,.08)}
.sidebar{position:fixed;left:0;top:0;bottom:0;width:300px;z-index:30;background:#f7f8fa;border-right:1px solid var(--line);overflow-y:auto;overscroll-behavior:contain;font-family:"Microsoft YaHei","PingFang SC",sans-serif;font-size:13px;line-height:1.6}
.sb-head{padding:20px 18px 14px;border-bottom:1px solid var(--line);background:#fff}
.sb-book{font-size:15px;font-weight:700;color:var(--ink);letter-spacing:1px}
.sb-sub{font-size:12px;color:var(--muted);margin-top:4px}
.sb-sub a{color:var(--accent);text-decoration:none}
.sb-nav{padding:10px 8px 48px}
.sb-tree,.sb-tree ul{list-style:none;margin:0;padding:0}
.sb-tree ul{padding-left:10px;margin-left:8px;border-left:1px dashed #dde2e9}
.sb-tree li{margin:0}
.sb-tree a,.sb-t{display:block;padding:5px 8px;border-radius:4px;color:#374151;text-decoration:none;font-size:13px;line-height:1.55;word-break:break-word}
.sb-tree a:hover{background:#eaf0fa;color:var(--accent)}
.sb-tree a.active{background:#e3ecfa;color:var(--accent);font-weight:600}
.sb-tree>.sb-branch>.sb-row>a{font-weight:600;color:#1f2937}
.sb-row{display:flex;align-items:flex-start;gap:2px}
.sb-row>a,.sb-row>.sb-t{flex:1;min-width:0}
.sb-caret{flex:none;width:20px;height:22px;margin-top:3px;padding:0;border:0;background:transparent;color:#9aa3af;font-size:11px;line-height:1;cursor:pointer;border-radius:4px}
.sb-caret:hover{background:#e5e9f0;color:#4b5563}
.sb-branch.collapsed>.sb-row>.sb-caret{transform:rotate(-90deg)}
.sb-branch.collapsed>ul{display:none}
.sb-toggle{display:none;position:fixed;left:12px;bottom:16px;z-index:40;padding:9px 14px;border:1px solid #cfd6df;border-radius:20px;background:#fff;color:var(--accent);font-size:13px;box-shadow:0 2px 10px rgba(0,0,0,.12);cursor:pointer}
h1{font-size:30px;text-align:center;margin:0 0 8px;letter-spacing:2px}
.subtitle{text-align:center;color:var(--muted);font-size:14px;margin-bottom:6px}
.notice{background:#f7f9fc;border:1px solid var(--line);border-left:4px solid var(--accent);padding:14px 18px;font-size:13px;color:#4b5563;line-height:1.8;margin:26px 0 40px;text-indent:0}
h2{font-size:24px;margin:56px 0 20px;padding-bottom:10px;border-bottom:1px solid var(--line);font-weight:700}
h3{font-size:20px;margin:38px 0 14px;font-weight:700}
h4{font-size:17px;margin:26px 0 10px;font-weight:700;color:#2b3440}
h5,h6{font-size:16px;margin:20px 0 8px;font-weight:700;color:#374151}
p{text-indent:2em;margin:0 0 14px;text-align:justify}
p.formula{text-indent:0;text-align:center;margin:8px 0}
p.formula img{max-height:2.8em;max-width:90%;vertical-align:middle}
figure{text-align:center;margin:24px 0}
figure img{max-width:100%;height:auto;border-radius:2px}
figcaption{font-size:14px;color:var(--muted);margin-top:8px;text-indent:0}
figure.video video{width:100%;max-height:520px;background:#000}
table{border-collapse:collapse;margin:18px auto;font-size:15px;max-width:100%;display:block;overflow-x:auto}
td{border:1px solid #cfd6df;padding:8px 12px;vertical-align:top}
tr:first-child td{background:#f4f6f9;font-weight:600}
ul,ol{margin:0 0 16px 2em;padding-left:1.2em}
li{margin:4px 0}
.embed{margin:22px 0;border:1px solid var(--line);border-radius:6px;overflow:hidden;background:#fafbfc}
.src-link{margin:10px 0 22px;font-size:13px;text-indent:0}
.src-link a{color:var(--accent)}
.embed-h{font-size:13px;color:#4b5563;background:#f1f4f8;padding:8px 14px;border-bottom:1px solid var(--line);text-indent:0}
.embed iframe{width:100%;height:640px;border:0;background:#fff;display:block}
.embed-a{padding:8px 14px;font-size:12px;color:var(--muted);display:flex;gap:12px;flex-wrap:wrap;align-items:center;text-indent:0}
.embed-a a{color:var(--accent)}
.embed-a .paper-local{font-weight:600}
.embed-a code{font-size:11px;color:#6b7280;word-break:break-all}
.toc{columns:2;column-gap:40px;font-size:14px;line-height:2;text-indent:0}
.toc a{color:var(--ink);text-decoration:none}
.toc a:hover{color:var(--accent)}
@media (max-width:1100px){
.shell{margin-left:0}
.sidebar{transform:translateX(-100%);transition:transform .22s ease;box-shadow:2px 0 18px rgba(0,0,0,.14);width:290px}
.sidebar.open{transform:none}
.sb-toggle{display:block}
.book{max-width:860px}
}
@media (max-width:760px){.book{padding:32px 22px}h2{font-size:21px}}
@media print{.shell{margin-left:0}.sidebar,.sb-toggle{display:none}body{background:#fff}.book{box-shadow:none;max-width:none;padding:0}.embed iframe{display:none}}
`;

const htmlDoc = (titleText, bodyHtml, sidebar = '') => `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(titleText)}</title><style>${css}</style></head>
<body>${sidebar}<div class="shell"><main class="book">${bodyHtml}</main></div>${sidebar ? sbScript : ''}</body></html>`;

const chapters = [];
for (const s of sectionsOut) {
  const top = s.path.split('/').filter(Boolean)[0];
  let g = chapters.find(x => x.top === top);
  if (!g) { g = { top, items: [] }; chapters.push(g); }
  g.items.push(s);
}

const toc = ['<div class="toc">',
  ...chapters.map((g, i) => `<div><a href="#${g.items.find(x => x.path.split('/').filter(Boolean).length === 1)?.id || g.items[0].id}">${esc(g.top)}</a>（${g.items.length} 节）</div>`),
  '<div><a href="media/视频列表.html">配套视频（25 个，可离线播放）</a></div>',
  '<div><a href="media/试卷合集.html">课后习题（10 套，205 题）</a></div>',
  '<div><a href="media/知识树.html">知识树 / 思维导图数据</a></div>',
  '</div>'].join('');

const topItemOf = g => g.items.find(x => x.path.split('/').filter(Boolean).length === 1) || g.items[0];

const renderGroup = (g, idx, relPrefix) => {
  const top = topItemOf(g);
  const parts = [`<h2 id="${top.id}">${esc(g.top)}</h2>`];
  for (const s of g.items) {
    const topTitle = g.top;
    for (const b of s.blocks) {
      if (b.kind === 'h') {
        if (norm(b.text) === norm(topTitle)) continue;
        parts.push(`<h${b.level}${b.id ? ` id="${b.id}"` : ''}>${esc(b.text)}</h${b.level}>`);
      } else parts.push(b.html);
    }
  }
  return parts.join('\n');
};

const fullBody = [
  `<h1>网络系统安全</h1>`,
  `<div class="subtitle">高等教育出版社 · 云创数字教材平台阅读器内容整理</div>`,
  `<div class="subtitle">${sections.length} 节 ｜ 整理日期 2026-11-02</div>`,
  `<div class="notice">本文件由平台阅读器逐节渲染后整理，保留正文顺序、标题层级、正文图片（已下载到本地 assets/）、表格与视频；带有播放器的图片/视频为原书插图与讲解视频。交互练习（习题、实践项目）依赖平台在线环境，页面内嵌原地址，离线打开时请点击「在新窗口打开」并登录。内容版权归高等教育出版社所有，仅限个人学习使用，请勿传播或商用。</div>`,
  `<div class="notice">提示：本 HTML 为完整离线版，图片位于 <code>assets/images</code>，视频位于 <code>assets/videos</code>。若移动文件，请连同 <code>assets</code> 目录一起移动。每节「习题」处附有本地题目文本链接；25 个讲解视频可在 <a href="media/视频列表.html">视频列表</a> 中离线播放。</div>`,
  toc,
  ...chapters.map((g, i) => renderGroup(g, i, '')),
].join('\n');

const fullSidebar = sidebarHtml(tree, `<div class="sb-book">网络系统安全</div><div class="sb-sub">${sections.length} 节 · 图文版 · 点击跳转</div>`);
fs.writeFileSync(path.join(root, '网络系统安全-图文版.html'), htmlDoc('网络系统安全（图文版）', fullBody, fullSidebar), 'utf8');

const htmlDir = path.join(root, 'html');
fs.mkdirSync(htmlDir, { recursive: true });
const secByPath = new Map(sections.map(s => [s.path, s]));
const chapterNodes = new Map(tree.children.map(n => [n.title, n]));
chapters.forEach((g, i) => {
  const top = topItemOf(g);
  const body = [
    `<h1 id="${top.id}">${esc(g.top)}</h1>`,
    `<div class="subtitle">《网络系统安全》· 图文版</div>`,
    `<div class="notice">图片已保存至 <code>../assets/</code>；交互内容需联网并登录平台。</div>`,
    ...g.items.map(s => {
      const raw = secByPath.get(s.path) || sections.find(x => x.path === s.path);
      const rendered = raw ? renderSection(raw, raw.path.split('/').filter(Boolean).length + 1, '../', false) : s;
      const parts = [];
      for (const b of rendered.blocks) {
        if (b.kind === 'h') {
          if (norm(b.text) === norm(g.top)) continue;
          parts.push(`<h${b.level}${b.id ? ` id="${b.id}"` : ''}>${esc(b.text)}</h${b.level}>`);
        } else parts.push(b.html);
      }
      return parts.join('\n');
    }),
  ].join('\n');
  const safe = g.top.replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, '-');
  const node = chapterNodes.get(g.top);
  const sb = node ? sidebarHtml(node, `<div class="sb-book">${esc(g.top)}</div><div class="sb-sub">${g.items.length} 节 · <a href="../网络系统安全-图文版.html">返回全书</a></div>`, true) : '';
  fs.writeFileSync(path.join(htmlDir, String(i + 1).padStart(2, '0') + '-' + safe + '.html'),
    htmlDoc(g.top + '｜网络系统安全', body, sb), 'utf8');
});

// ---------- Markdown 图文版 ----------
const md = [];
md.push('# 网络系统安全（图文版）');
md.push('');
md.push('> 高等教育出版社 · 云创数字教材平台阅读器内容整理');
md.push('>');
md.push('> 正文图片已内嵌（相对路径 `assets/`），交互练习需联网登录平台。');
md.push('>');
md.push('> - 配套视频（25 个，可离线播放）：[media/视频列表.html](media/视频列表.html)');
md.push('> - 课后习题（10 套 / 205 题）：[media/试卷合集.html](media/试卷合集.html)');
md.push('> - 知识树：[media/知识树.html](media/知识树.html)');
md.push('> ');
md.push(`> 全书 ${sections.length} 节，整理日期 2026-11-02。仅限个人学习使用。`);
md.push('');
md.push('---');
md.push('');
const mdToc = [];
const mdEsc = t => String(t).replace(/([\[\]])/g, '\\$1');
const walkToc = (n, depth) => {
  if (n.title) mdToc.push(`${'  '.repeat(depth)}- ${n.sec ? `[${mdEsc(n.title)}](#sec-${n.sec.i})` : mdEsc(n.title)}`);
  n.children.forEach(c => walkToc(c, n.title ? depth + 1 : depth));
};
tree.children.forEach(c => walkToc(c, 0));
md.push('<details>');
md.push(`<summary>完整目录（${sections.length} 节）</summary>`);
md.push('');
md.push(mdToc.join('\n'));
md.push('');
md.push('</details>');
md.push('');
for (const g of chapters) {
  const top = topItemOf(g);
  md.push(`<a id="${top.id}"></a>`);
  md.push('');
  md.push(`# ${g.top}`);
  md.push('');
  for (const s of g.items) {
    for (const b of s.blocks) {
      if (b.kind === 'h') {
        if (norm(b.text) === norm(g.top)) continue;
        if (b.id) { md.push(`<a id="${b.id}"></a>`); md.push(''); }
        md.push(`${'#'.repeat(Math.min(b.level, 6))} ${b.text}`);
        md.push('');
      } else {
        const h = b.html;
        let rest = h;
        const formulas = [...rest.matchAll(/<p class="formula"><img src="([^"]+)"[^>]*><\/p>/g)];
        for (const f of formulas) {
          md.push(`![公式](${f[1]})`);
          md.push('');
          rest = rest.replace(f[0], '');
        }
        const segs = rest.match(/<figure><img src="([^"]+)" alt="[^"]*" loading="lazy">(?:<figcaption>([^<]*)<\/figcaption>)?<\/figure>/g);
        if (segs) {
          for (const f of segs) {
            const m = f.match(/src="([^"]+)"(?:[^>]*)>(?:<figcaption>([^<]*)<\/figcaption>)?/);
            const cap = m[2] ? m[2].replace(/\s+/g, ' ') : '';
            md.push(`![${cap}](${m[1]})`);
            md.push('');
            rest = rest.replace(f, '');
          }
        }
        if (/<table>/.test(rest)) {
          const rows = [...rest.matchAll(/<tr>(.*?)<\/tr>/g)].map(m => [...m[1].matchAll(/<td>(.*?)<\/td>/g)].map(x => x[1].replace(/<br>/g, ' ').replace(/\|/g, '\\|')));
          if (rows.length) {
            md.push('| ' + rows[0].join(' | ') + ' |');
            md.push('|' + rows[0].map(() => ' --- ').join('|') + '|');
            for (const r of rows.slice(1)) md.push('| ' + r.join(' | ') + ' |');
            md.push('');
          }
          rest = rest.replace(/<table>[\s\S]*?<\/table>/g, '');
        }
        const vfigs = [...rest.matchAll(/<figure class="video">[\s\S]*?<\/figure>/g)];
        for (const f of vfigs) {
          const m = f[0].match(/<video[^>]*src="([^"]+)"/);
          if (!m) continue;
          md.push(`[▶ 播放视频](${m[1]})`);
          const cap = f[0].match(/<figcaption>([^<]*)<\/figcaption>/);
          if (cap && cap[1]) md.push(`*${cap[1]}*`);
          md.push('');
          rest = rest.replace(f[0], '');
        }
        const embeds = [...rest.matchAll(/<div class="embed">[\s\S]*?<div class="embed-a">[\s\S]*?<\/div><\/div>/g)];
        for (const e of embeds) {
          const pl = e[0].match(/<a class="paper-local" href="([^"]+)">本地题目文本<\/a>/);
          const m = e[0].match(/<a href="([^"]+)"[^>]*>在新窗口打开<\/a>/);
          if (pl) md.push(`> 本地题目文本：${pl[1]}`);
          if (m) md.push(`> 在线交互内容（需联网登录）：${m[1]}`);
          md.push('');
          rest = rest.replace(e[0], '');
        }
        const srcLinks = [...rest.matchAll(/<p class="src-link"><a href="([^"]+)"[^>]*>([^<]*)<\/a><\/p>/g)];
        for (const m of srcLinks) {
          md.push(`> 原版文档（需登录平台）：[${m[2]}](${m[1]})`);
          md.push('');
          rest = rest.replace(m[0], '');
        }
        const paras = [...rest.matchAll(/<p>(.*?)<\/p>/gs)].map(x => x[1].replace(/<br>/g, '\n'));
        const lis = [...rest.matchAll(/<li>(.*?)<\/li>/gs)].map(x => '- ' + x[1]);
        for (const p of paras) { md.push(p); md.push(''); }
        if (lis.length) { md.push(...lis); md.push(''); }
      }
    }
  }
}
fs.writeFileSync(path.join(root, '网络系统安全-图文版.md'), md.join('\n'), 'utf8');

// ---------- 资源清单 ----------
const mv = [];
mv.push('# 《网络系统安全》媒体与交互资源清单');
mv.push('');
const vlist = assets.videos || videos;
mv.push(`## 视频（${vlist.length} 个，已下载）`);
mv.push('');
mv.push('| # | 标题 | 所属章节 | 本地文件 | 在线地址 |');
mv.push('| --- | --- | --- | --- | --- |');
vlist.forEach((v, i) => {
  mv.push(`| ${i + 1} | ${dedupeTitle(v.title).replace(/\|/g, '／')} | ${(v.page || v.chapter || '').replace(/\|/g, '／')} | ${v.local ? '[' + path.basename(v.local) + '](../' + v.local + ')' : '未下载'} | ${v.mp4 ? v.mp4.split('?')[0] : ''} |`);
});
mv.push('');
mv.push('离线播放页面：[视频列表.html](视频列表.html)');
mv.push('');
mv.push('## 课后习题（10 套 / 205 题）');
mv.push('');
mv.push('| # | 试卷 | 题量 | 在线作答 | 本地题目 |');
mv.push('| --- | --- | --- | --- | --- |');
papers.forEach(p => {
  mv.push(`| ${p.no} | ${p.title} | ${p.questions.length} | ${p.uuid ? 'https://ct.hep.com.cn/paperOnline/index.html#/answerPaper?paperUuid=' + p.uuid + '&plugin=dbook' : ''} | [查看](试卷合集.html#${p.anchor}) |`);
});
mv.push('');
mv.push('在线作答页面为平台原始试卷入口，需登录；本地题目文本由渲染后的试卷页面逐题整理，不含标准答案。');
mv.push('');
mv.push('');
mv.push('## 交互练习 / 试卷（平台内嵌）');
mv.push('');
mv.push('| 章节 | 类型 | 在线地址 |');
mv.push('| --- | --- | --- |');
let iframeCount = 0;
for (const s of sections) {
  for (const b of s.blocks || []) {
    if (b.t === 'iframe') {
      iframeCount++;
      const type = /paperOnline/.test(b.src) ? '在线试卷' : '交互资源';
      mv.push(`| ${s.path.replace(/\|/g, '／')} | ${type} | ${b.src} |`);
    }
  }
}
if (!iframeCount) mv.push('| - | 未检测到 | - |');
mv.push('');
mv.push('## 思维导图 / 知识图谱');
mv.push('');
if (know) {
  const rootNode = know.data || know;
  let n = 0;
  const walk = x => { n++; (x.children || []).forEach(walk); };
  walk(rootNode);
  mv.push(`- 平台知识树可用节点：**${n}** 个（试用账号范围）。`);
  mv.push('- 数据文件：[knowledge_tree.json](raw/knowledge_tree.json)');
  mv.push('- 网页版（由知识树生成）：[知识树.html](media/知识树.html)');
} else {
  mv.push('- 未获取到知识树数据。');
}
mv.push('');
mv.push('> 说明：阅读器右上角的「思维导图 / 知识图谱」面板在试用账号下不渲染，已保存其底层知识树数据；图片/视频均来自原书正文与平台资源。');
mv.push('');
const mediaDir = path.join(root, 'media');
fs.mkdirSync(mediaDir, { recursive: true });
fs.writeFileSync(path.join(mediaDir, '资源清单.md'), mv.join('\n'), 'utf8');

// ---------- 知识树 HTML ----------
if (know) {
  const rootNode = know.data || know;
  const listHtml = [];
  const walk = (x, d) => {
    listHtml.push(`<li class="d${Math.min(d, 6)}"><span class="t">${esc(x.title || '')}</span>${x.chapter ? `<span class="c">${esc(x.chapter.title || '')}</span>` : ''}${(x.children && x.children.length) ? `<ul>${x.children.map(c => walk(c, d + 1) || '').join('')}</ul>` : ''}</li>`);
    return listHtml[listHtml.length - 1];
  };
  const items = [walk(rootNode, 0)].join('');
  const kh = `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><title>知识树｜网络系统安全</title>
<style>body{font-family:"Microsoft YaHei","Songti SC",serif;background:#f5f7fa;color:#1f2329;margin:0;padding:40px}
.card{max-width:980px;margin:0 auto;background:#fff;padding:32px 40px;border-radius:8px;box-shadow:0 2px 16px rgba(0,0,0,.06)}
h1{font-size:22px;margin:0 0 8px}.meta{color:#6b7280;font-size:13px;margin-bottom:24px}
ul{list-style:none;padding-left:26px;border-left:2px dashed #d5dbe4;margin:8px 0}
li{position:relative;margin:10px 0;padding:10px 14px;background:#f7f9fc;border:1px solid #e5e9f0;border-radius:6px;font-size:14px}
li::before{content:"";position:absolute;left:-26px;top:22px;width:20px;border-top:2px dashed #d5dbe4}
li>ul{margin-top:10px}
.t{display:block;line-height:1.7}.c{display:inline-block;margin-top:6px;font-size:12px;color:#2f5ea8;background:#eaf0fa;padding:2px 8px;border-radius:10px}
</style></head><body><div class="card"><h1>知识树（思维导图数据）</h1>
<div class="meta">来源：平台 knowledge/node/tree 接口 · 节点数见资源清单 · 仅个人学习使用</div>
<ul>${items}</ul></div></body></html>`;
  fs.writeFileSync(path.join(mediaDir, '知识树.html'), kh, 'utf8');
}

// ---------- 试卷（本地题目文本） ----------
const paperDir = path.join(mediaDir, '试卷');
fs.mkdirSync(paperDir, { recursive: true });
const paperMd = [];
paperMd.push('# 《网络系统安全》课后习题合集');
paperMd.push('');
paperMd.push('> 由平台在线试卷页面逐题提取，共 ' + papers.length + ' 套、' + papers.reduce((a, p) => a + p.questions.length, 0) + ' 题。');
paperMd.push('> 仅含题干与选项，不含标准答案；在线作答需登录教材平台。');
paperMd.push('');
papers.forEach(p => {
  const online = p.uuid ? `https://ct.hep.com.cn/paperOnline/index.html#/answerPaper?paperUuid=${p.uuid}&plugin=dbook` : '';
  const lines = [`# ${p.title}`, '', `> ${(p.stats || []).join(' · ')}${online ? ` ｜ [在线作答](${online})` : ''}`, ''];
  let lastType = '';
  p.questions.forEach(q => {
    if (q.type && q.type !== lastType) { lines.push(`## ${q.type}`, ''); lastType = q.type; }
    lines.push(`${q.num} ${q.stem}`.trim(), '');
    (q.opts || []).forEach(o => lines.push(`- ${o}`));
    if ((q.opts || []).length) lines.push('');
  });
  const safe = p.title.replace(/[\\/:*?"<>|\s]+/g, '-');
  const fname = String(p.no).padStart(2, '0') + '-' + safe + '.md';
  fs.writeFileSync(path.join(paperDir, fname), lines.join('\n'), 'utf8');
  p.mdFile = 'media/试卷/' + fname;
  paperMd.push(...lines, '---', '');
});
fs.writeFileSync(path.join(mediaDir, '试卷合集.md'), paperMd.join('\n'), 'utf8');

const paperCards = papers.map(p => {
  const online = p.uuid ? `https://ct.hep.com.cn/paperOnline/index.html#/answerPaper?paperUuid=${p.uuid}&plugin=dbook` : '';
  const qs = [];
  let lastType = '';
  p.questions.forEach(q => {
    if (q.type && q.type !== lastType) { qs.push(`<h3>${esc(q.type)}</h3>`); lastType = q.type; }
    qs.push(`<div class="q"><div class="qn">${esc(q.num)}</div><div class="qb"><div class="stem">${esc(q.stem)}</div>${(q.opts || []).length ? `<div class="opts">${q.opts.map(o => `<div>${esc(o)}</div>`).join('')}</div>` : ''}</div></div>`);
  });
  return `<section class="paper" id="${p.anchor}"><h2>${esc(p.title)}</h2><div class="meta">${esc((p.stats || []).join(' · '))}${online ? ` ｜ <a href="${esc(online)}" target="_blank" rel="noreferrer">在线作答</a>` : ''}</div>${qs.join('')}</section>`;
}).join('');
const paperHtml = `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>课后习题合集｜网络系统安全</title>
<style>:root{--ink:#1f2329;--muted:#6b7280;--line:#e5e7eb;--accent:#2f5ea8}
*{box-sizing:border-box}body{margin:0;background:#eef0f3;color:var(--ink);font-family:"Songti SC","SimSun","Source Han Serif SC",serif;font-size:16px;line-height:1.85}
.book{max-width:860px;margin:0 auto;background:#fff;padding:56px 68px 88px;box-shadow:0 2px 24px rgba(0,0,0,.08)}
h1{font-size:28px;text-align:center;margin:0 0 10px}.sub{text-align:center;color:var(--muted);font-size:13px;margin-bottom:30px}
nav{background:#f7f9fc;border:1px solid var(--line);padding:12px 18px;border-radius:6px;font-size:14px;margin-bottom:30px}
nav a{color:var(--accent);margin-right:14px;text-decoration:none}
.paper{margin:44px 0 60px;border-top:1px solid var(--line);padding-top:24px}
.paper h2{font-size:22px;margin:0 0 6px}.meta{color:var(--muted);font-size:13px;margin-bottom:18px}.meta a{color:var(--accent)}
h3{font-size:17px;margin:26px 0 12px;color:#2b3440}.q{display:flex;gap:10px;margin:14px 0}.qn{min-width:2.2em;font-weight:600}
.stem{text-align:justify}.opts{margin-top:6px;color:#374151}.opts div{margin:3px 0;padding-left:1.2em;text-indent:-1.2em}
@media print{body{background:#fff}.book{box-shadow:none;padding:0}}
</style></head><body><main class="book"><h1>《网络系统安全》课后习题合集</h1><div class="sub">${papers.length} 套 · ${papers.reduce((a, p) => a + p.questions.length, 0)} 题 · 不含答案 · 仅限个人学习使用</div>
<nav>${papers.map(p => `<a href="#${p.anchor}">${esc(p.title)}</a>`).join('')}</nav>${paperCards}</main></body></html>`;
fs.writeFileSync(path.join(mediaDir, '试卷合集.html'), paperHtml, 'utf8');

// ---------- 视频列表 ----------
const videoCards = vlist.map((v, i) => {
  const local = v.local ? '../' + v.local : '';
  const poster = v.posterLocal ? ` poster="../${v.posterLocal}"` : '';
  return `<div class="v"><div class="vh"><b>${String(i + 1).padStart(2, '0')}</b> ${esc(dedupeTitle(v.title))}</div><div class="vp">${esc(v.page || '')}</div>${local ? `<video controls preload="metadata"${poster} src="${esc(local)}"></video>` : '<div class="miss">未下载</div>'}</div>`;
}).join('');
const videoHtml = `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>配套视频｜网络系统安全</title>
<style>body{margin:0;background:#eef0f3;color:#1f2329;font-family:"Microsoft YaHei",sans-serif}
.wrap{max-width:1000px;margin:0 auto;padding:40px 20px 80px}h1{font-size:26px;text-align:center;margin:0 0 6px}
.sub{text-align:center;color:#6b7280;font-size:13px;margin-bottom:28px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(440px,1fr));gap:20px}
.v{background:#fff;border:1px solid #e5e7eb;border-radius:8px;padding:14px 16px 16px;box-shadow:0 1px 8px rgba(0,0,0,.04)}
.vh{font-size:15px;line-height:1.6}.vh b{color:#2f5ea8;margin-right:6px}
.vp{color:#6b7280;font-size:12px;margin:4px 0 10px}.vp:empty{display:none}
video{width:100%;max-height:300px;background:#000;border-radius:4px}.miss{color:#b91c1c;font-size:13px}
@media(max-width:520px){.grid{grid-template-columns:1fr}}</style></head>
<body><div class="wrap"><h1>《网络系统安全》配套视频</h1><div class="sub">${vlist.length} 个视频 · 已下载到本地 · 仅限个人学习使用</div><div class="grid">${videoCards}</div></div></body></html>`;
fs.writeFileSync(path.join(mediaDir, '视频列表.html'), videoHtml, 'utf8');

console.log('sections:', sections.length);
console.log('iframes:', iframeCount);
console.log('papers:', papers.length, 'questions:', papers.reduce((a, p) => a + p.questions.length, 0));
console.log('missing local images:', missing.size);
console.log('videos:', (assets.videos || videos).length, 'downloaded:', (assets.videos || []).filter(v => v.local).length);
console.log('outputs: 网络系统安全-图文版.html / .md, html/, media/');

const fs = require('fs');
const path = require('path');

const rawDir = __dirname;
const outDir = path.dirname(rawDir);

const finalDump = path.join(rawDir, 'final_dump.md');
let combined = '';
if (fs.existsSync(finalDump) && fs.statSync(finalDump).size > 1000) {
  combined = JSON.parse(fs.readFileSync(finalDump, 'utf8'));
  console.log('source: final_dump.md');
} else {
  const files = fs.readdirSync(rawDir).filter(f => /^crawl_\d+\.md$/.test(f)).sort();
  for (const f of files) {
    combined += JSON.parse(fs.readFileSync(path.join(rawDir, f), 'utf8')) + '\n';
  }
  console.log('source: crawl_*.md (' + files.length + ' files)');
}

// Split into nodes by our heading marker "# /..."
const parts = combined.split(/(?=^# \/)/m).filter(p => p.trim());
const nodes = [];
for (const p of parts) {
  const m = p.match(/^# (\/[^\n]+)\n/);
  if (!m) continue;
  const pth = m[1].trim();
  let body = p.slice(m[0].length).replace(/\n---\n?$/, '').trim();
  const segs = pth.split('/').filter(Boolean);
  const title = segs[segs.length - 1];
  const depth = segs.length;

  // Strip leading lines that just repeat the section title/number
  const titleNorm = title.replace(/\s+/g, '');
  let lines = body.split('\n');
  let stripped = 0;
  while (stripped < 3 && lines.length) {
    const line = lines[0].trim();
    if (!line) { lines.shift(); continue; }
    const ln = line.replace(/\s+/g, '');
    if (ln.length > 0 && ln.length <= 40 && titleNorm.includes(ln)) { lines.shift(); stripped++; continue; }
    break;
  }
  body = lines.join('\n').trim();
  body = body.replace(/(?:\s*\n\s*-{3,}\s*)+$/, '').trim();
  body = body.split('\n')
    .filter(l => !/^\s*(?:-{3,}|[\u2190-\u27BF\u2B00-\u2BFF\u25A0-\u25FF\s]+)\s*$/.test(l))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (body.length <= 40 && !/[。！？；]/.test(body)) body = '';
  nodes.push({ path: pth, segs, title, depth, body });
}

// Full book
const lines = [];
lines.push('# 网络系统安全');
lines.push('');
lines.push('> **网络系统安全** ｜ 高等教育出版社');
lines.push('> ');
lines.push('> 本文档由云创数字教材平台（ehep.com.cn）阅读器内容整理，仅限个人学习使用，请勿传播或用于商业用途。');
lines.push('> ');
lines.push(`> 全书 ${nodes.length} 节，整理日期 2026-11-02。`);
lines.push('');
for (const n of nodes) {
  const level = Math.min(n.depth + 1, 6);
  lines.push(`${'#'.repeat(level)} ${n.title}`);
  lines.push('');
  if (n.body) { lines.push(n.body); lines.push(''); }
}

fs.writeFileSync(path.join(outDir, '网络系统安全-全文.md'), lines.join('\n'), 'utf8');

// Per top-level chapter files
const chaptersDir = path.join(outDir, 'chapters');
if (!fs.existsSync(chaptersDir)) fs.mkdirSync(chaptersDir);
for (const f of fs.readdirSync(chaptersDir)) fs.unlinkSync(path.join(chaptersDir, f));

const groups = [];
for (const n of nodes) {
  const top = n.segs[0];
  let g = groups.find(x => x.top === top);
  if (!g) { g = { top, items: [] }; groups.push(g); }
  g.items.push(n);
}
groups.forEach((g, i) => {
  const out = [`# ${g.top}`, ''];
  for (const n of g.items) {
    if (n.title !== g.top) {
      const level = Math.min(n.depth, 6);
      out.push(`${'#'.repeat(level)} ${n.title}`);
      out.push('');
    }
    if (n.body) { out.push(n.body); out.push(''); }
  }
  const safe = g.top.replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, '-');
  const fname = String(i + 1).padStart(2, '0') + '-' + safe + '.md';
  fs.writeFileSync(path.join(chaptersDir, fname), out.join('\n'), 'utf8');
});

// README index
const totalChars = nodes.reduce((a, n) => a + n.body.length, 0);
const readme = [
  '# 《网络系统安全》电子书稿',
  '',
  '来源：高等教育出版社 云创数字教材平台（https://ehep.com.cn），个人学习用备份。',
  '',
  `- 全书：**${nodes.length}** 节，正文约 **${(totalChars / 10000).toFixed(1)} 万字**`,
  `- 全文：[网络系统安全-全文.md](网络系统安全-全文.md)`,
  '- 分章：[chapters/](chapters/)',
  '',
  '## 说明',
  '',
  '- 只保留文字内容；图片、视频、思维导图、知识图谱等富媒体未包含。',
  '- 「习题」「实践项目」「Level」等节点在原平台中是交互组件，本身文字很少，属正常现象。',
  '- 内容版权归高等教育出版社所有，本稿仅供个人学习查阅，请勿传播或商用。',
  '',
  '## 目录',
  ''
];
groups.forEach((g, i) => {
  const safe = g.top.replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, '-');
  const fname = String(i + 1).padStart(2, '0') + '-' + safe + '.md';
  readme.push(`${i + 1}. [${g.top}](chapters/${fname}) — ${g.items.length} 节`);
});
readme.push('');
fs.writeFileSync(path.join(outDir, 'README.md'), readme.join('\n'), 'utf8');

console.log('nodes:', nodes.length);
console.log('chars:', totalChars);
console.log('groups:', groups.map(g => g.top + '(' + g.items.length + ')').join(' | '));
console.log('sample titles:', nodes.slice(0, 3).map(n => n.title).join(' / '), '...', nodes.slice(-3).map(n => n.title).join(' / '));

const dups = [];
for (let i = 1; i < nodes.length; i++) {
  const a = nodes[i - 1].body, b = nodes[i].body;
  if (a.length > 30 && a === b) dups.push(nodes[i - 1].path + ' == ' + nodes[i].path);
}
console.log('adjacent-duplicate bodies:', dups.length, dups.slice(0, 10));
console.log('empty bodies:', nodes.filter(n => !n.body).length);
console.log('paths with FAILED marker:', nodes.filter(n => /FAILED|NOFIRE/.test(n.body)).length);

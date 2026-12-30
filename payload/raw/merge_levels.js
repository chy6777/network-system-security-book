const fs = require('fs');
const path = require('path');
const ROOT = __dirname;
const mediaPath = path.join(ROOT, 'media.json');
const media = JSON.parse(fs.readFileSync(mediaPath, 'utf8'));
const content = JSON.parse(fs.readFileSync(path.join(ROOT, 'level_content.json'), 'utf8'));
const queue = JSON.parse(fs.readFileSync(path.join(ROOT, 'level_queue.json'), 'utf8'));
const previewIds = JSON.parse(fs.readFileSync(path.join(ROOT, 'level_preview_ids.json'), 'utf8'));
const bySection = new Map(queue.map(e => [e.sectionId, e]));

const backup = path.join(ROOT, 'media_before_levels.json');
if (!fs.existsSync(backup)) fs.copyFileSync(mediaPath, backup);

let updated = 0;
for (const sec of media) {
  const c = content[sec.id];
  if (!c) continue;
  const q = bySection.get(sec.id) || {};
  const label = (sec.title.match(/Level\s*\d+/i) || ['Level'])[0];
  const newTitle = label + ' · ' + c.title;
  const segs = String(sec.path).split('/');
  segs[segs.length - 1] = newTitle;
  sec.title = newTitle;
  sec.path = segs.join('/');
  const blocks = c.blocks.slice();
  if (blocks.length && blocks[0].t === 'h' && blocks[0].x === c.title) blocks.shift();
  const href = (q.previewId || previewIds[c.rid])
    ? `https://urc.hep.com.cn/app/preview?previewId=${q.previewId || previewIds[c.rid]}&flag=false&isShowDocMap=false`
    : '';
  sec.blocks = [
    ...(href ? [{ t: 'link', href, x: '查看平台原版文档（含插图与表格版式，需登录）' }] : []),
    ...blocks,
  ];
  sec.textLen = sec.blocks.reduce((s, b) => s + (b.x ? b.x.length : 0), 0);
  sec.words = Math.round(sec.textLen * 0.6);
  sec.found = true;
  sec.stale = false;
  updated++;
}
fs.writeFileSync(mediaPath, JSON.stringify(media, null, 1));
console.log('updated', updated, 'sections');

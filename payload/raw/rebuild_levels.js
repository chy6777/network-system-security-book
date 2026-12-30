const fs = require('fs');
const path = require('path');
const ROOT = __dirname;
const queue = require(path.join(ROOT, 'level_queue.json'));

const BLANK = /^[\s\uE000-\uF8FF\uFFFD\u0000-\u001F]*$/;

function groupLines(blocks) {
  const bs = [];
  blocks.forEach((b, idx) => {
    if (!b || typeof b.t !== 'string' || BLANK.test(b.t)) return;
    const r = b.r || { x: 0, y: 0, w: 0, h: 0 };
    bs.push({ t: b.t, x: r.x, y: r.y, w: r.w, h: r.h, idx });
  });
  bs.sort((a, b) => a.y - b.y || a.x - b.x);
  const lines = [];
  for (const b of bs) {
    let best = null;
    let bestD = 100;
    const tol = [...b.t].length <= 2 ? 10 : (b.h && b.h < 9 ? 8 : 5);
    for (const l of lines) {
      const d = Math.abs(l.y - b.y);
      const lt = l.bs.some(x => /^Level\s*\d/i.test(x.t)) ? 12 : tol;
      if (d <= lt && d < bestD) { bestD = d; best = l; }
    }
    if (best) {
      best.bs.push(b);
      best.y = (best.y * best.n + b.y) / (best.n + 1);
      best.n += 1;
    } else lines.push({ y: b.y, n: 1, bs: [b] });
  }
  for (const l of lines) {
    l.bs.sort((a, b) => a.x - b.x);
    l.y = l.bs.reduce((s, b) => s + b.y, 0) / l.bs.length;
    l.left = l.bs[0].x;
    l.right = Math.max(...l.bs.map(b => b.x + b.w));
    l.h = Math.max(...l.bs.map(b => b.h));
    let text = '';
    let plain = '';
    let prevEnd = null;
    const isTitle = l.bs.some(b => /^Level\s*\d/i.test(b.t));
    const gaps = [];
    for (const b of l.bs) {
      if (prevEnd != null) gaps.push(b.x - prevEnd);
      prevEnd = b.x + b.w;
    }
    const tableish = gaps.filter(g => g >= 18).length >= 2;
    prevEnd = null;
    for (const b of l.bs) {
      if (prevEnd != null) {
        const gap = b.x - prevEnd;
        if (!isTitle && (tableish ? gap >= 18 : gap > 45)) text += ' | ';
        else if (gap >= 3.5 && !isTitle) text += ' ';
        if (gap >= 3.5) plain += ' ';
      }
      text += b.t;
      plain += b.t;
      prevEnd = b.x + b.w;
    }
    l.text = text.replace(/\s+/g, ' ').trim();
    l.plain = plain.replace(/\s+/g, ' ').trim();
    // bullet marker: blank glyph was filtered, so detect a short original gap
    l.bullet = false;
    const raw = blocks.filter(x => x && x.r && Math.abs(x.r.y - l.y) <= 5 && BLANK.test(x.t || ''));
    if (raw.some(x => x.r && x.r.w <= 12 && x.r.x < l.left + 6)) l.bullet = true;
  }
  return lines.filter(l => l.text);
}

const RE_H = [
  /^Level\s*\d+/i,
  /^[一二三四五六七八九十]+[、.．]/,
  /^（[一二三四五六七八九十]+）/,
  /^\d{1,2}(?:\.\d{1,2}){1,2}(?:[、.．]\s*|\s+)\S/,
  /^\d{1,2}[、．]\s*\S/,
  /^【[^】]{2,20}】$/,
  /^任务[一二三四五六七八九十\d]/,
];
const RE_CAP = /^(图|表)\s*\d/;

function tidy(s) {
  return s
    .replace(/\s+([，。、；：！？）】」』%])/g, '$1')
    .replace(/\s+([（【「『])/g, '$1')
    .replace(/([，。、；：！？])\s+/g, '$1')
    .replace(/([（【「『])\s+/g, '$1')
    .replace(/、\s+/g, '、')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function isHeading(t) {
  if (t.length > 48) return false;
  if (RE_CAP.test(t)) return false;
  if (/^\d{1,3}(?:\.\d{1,3}){2,}/.test(t)) return false;
  if (/^\d{1,2}\.\s*\S/.test(t)) return t.length <= 20;
  return RE_H.some(re => re.test(t));
}

function reconstructDoc(doc) {
  const blocks = [];
  let carry = null; // paragraph carried across pages
  let prevLine = null;
  let docTitle = '';
  doc.pages.forEach((pg, pi) => {
    const maxY = Math.max(0, ...pg.blocks.map(b => (b.r ? b.r.y : 0)));
    let lines = groupLines(pg.blocks).filter(l => {
      if (pi > 0 && /^\d{1,3}$/.test(l.text) && (l.y < 60 || l.y > maxY - 25)) return false;
      return true;
    });
    if (!lines.length) { prevLine = null; return; }
    const margin = modeLeft(lines);
    lines.forEach((l, li) => {
      const indented = (prevLine ? l.left - prevLine.left : l.left - margin) >= 12;
      const heading = isHeading(l.text);
      const caption = RE_CAP.test(l.text) && l.text.length < 80;
      const levelMatch = /^Level\s*(\d+)[\s:：]*(.*)$/i.exec(l.plain);
      if (levelMatch) {
        const rest = levelMatch[2].trim();
        const title = rest || l.plain || l.text;
        if (!docTitle) docTitle = title;
        flushCarry();
        blocks.push({ t: 'h', lv: 3, x: tidy(title) });
        prevLine = l;
        return;
      }
      const glyph = /^[⚫●•·▪■◦○\u25CF\u25AA\u2022]\s*/.exec(l.text);
      if (glyph) {
        flushCarry();
        carry = '• ' + l.text.slice(glyph[0].length);
        prevLine = l;
        return;
      }
      if (heading) {
        flushCarry();
        blocks.push({ t: 'h', lv: /^【/.test(l.text) ? 4 : 3, x: tidy(l.text) });
        prevLine = l;
        return;
      }
      if (caption) {
        flushCarry();
        blocks.push({ t: 'p', x: tidy(l.text), cap: true });
        prevLine = l;
        return;
      }
      if (l.bullet) {
        flushCarry();
        carry = '• ' + l.text.replace(/^[-•·]\s*/, '');
        prevLine = l;
        return;
      }
      if (carry) {
        const listCarry = /^(•\s*|\d{1,2}[、.．]\s*)/.test(carry);
        const gapOk = prevLine ? (l.y - prevLine.y) <= (listCarry ? 34 : 25) || pi > 0 : true;
        const leftOk = prevLine ? l.left <= prevLine.left + (listCarry ? 40 : 10) : true;
        const cont = !/ \| /.test(carry) && !/ \| /.test(l.text) && gapOk && leftOk && (!indented || listCarry) && prevLine && prevLine.right > margin + 430 && !/[。！？!?]$/.test(carry);
        if (cont) {
          const a = carry.slice(-1), b = l.text.charAt(0);
          carry += (/[A-Za-z0-9)]$/.test(a) && /^[A-Za-z0-9(]/.test(b)) ? ' ' + l.text : l.text;
          prevLine = l;
          return;
        }
        flushCarry();
      }
      carry = l.text;
      prevLine = l;
    });
  });
  flushCarry();
  function flushCarry() {
    if (carry) {
      const x = tidy(carry);
      if (x) blocks.push({ t: 'p', x });
      carry = null;
    }
  }
  return { docTitle, blocks };
}

function modeLeft(lines) {
  const m = new Map();
  lines.forEach(l => {
    const k = Math.round(l.left / 4) * 4;
    m.set(k, (m.get(k) || 0) + 1);
  });
  let best = 121, n = -1;
  for (const [k, v] of m) if (v > n) { n = v; best = k; }
  return best;
}

const out = {};
const stats = [];
queue.forEach((e, i) => {
  const f = path.join(ROOT, 'levels_extract_' + e.rid + '.json');
  if (!fs.existsSync(f)) { stats.push({ i, sectionId: e.sectionId, err: 'missing extract' }); return; }
  const doc = JSON.parse(fs.readFileSync(f, 'utf8'));
  const r = reconstructDoc(doc);
  const chars = r.blocks.reduce((s, b) => s + b.x.length, 0);
  out[e.sectionId] = { rid: e.rid, title: r.docTitle, previewId: e.previewId, blocks: r.blocks };
  stats.push({ i, sectionId: e.sectionId, rid: e.rid, pages: doc.N, blocks: r.blocks.length, chars, title: r.docTitle });
});

fs.writeFileSync(path.join(ROOT, 'level_content.json'), JSON.stringify(out, null, 1));
fs.writeFileSync(path.join(ROOT, 'level_content_stats.json'), JSON.stringify(stats, null, 1));
console.log('docs', Object.keys(out).length);
stats.forEach(s => console.log(s.i, s.sectionId, s.rid, 'p=' + s.pages, 'b=' + s.blocks, 'c=' + s.chars, s.title || s.err || ''));

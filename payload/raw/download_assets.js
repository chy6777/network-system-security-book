const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const root = path.dirname(__dirname);
const rawDir = __dirname;
const imgDir = path.join(root, 'assets', 'images');
const vidDir = path.join(root, 'assets', 'videos');
const posterDir = path.join(root, 'assets', 'posters');
for (const d of [imgDir, vidDir, posterDir]) fs.mkdirSync(d, { recursive: true });

const readJson = (f, dflt) => {
  if (!fs.existsSync(f)) return dflt;
  let s = fs.readFileSync(f, 'utf8');
  try { if (s[0] === '"') s = JSON.parse(s); } catch (e) {}
  try { return typeof s === 'string' ? JSON.parse(s) : s; } catch (e) { return dflt; }
};

const media = readJson(path.join(rawDir, 'media.json'), []);
const videos = readJson(path.join(rawDir, 'videos.json'), []);

const keyOf = (url) => {
  const m = url.match(/[?&]id=([A-Za-z0-9]+)/);
  if (m) return m[1];
  const base = url.split('?')[0].split('/').pop() || '';
  const ext = path.extname(base).replace('.', '');
  const h = crypto.createHash('md5').update(url).digest('hex').slice(0, 10);
  return (base.replace(/\.[^.]+$/, '') || 'img').slice(0, 40).replace(/[^\w-]/g, '_') + '_' + h;
};

const extFor = (ct, url) => {
  if (/jpeg/.test(ct)) return 'jpg';
  if (/png/.test(ct)) return 'png';
  if (/gif/.test(ct)) return 'gif';
  if (/webp/.test(ct)) return 'webp';
  if (/svg/.test(ct)) return 'svg';
  if (/mp4/.test(ct)) return 'mp4';
  const e = path.extname(url.split('?')[0]).replace('.', '');
  return e || 'bin';
};

const fetchTo = async (url, dir, key, tries = 3) => {
  for (let t = 0; t < tries; t++) {
    try {
      const r = await fetch(url, { redirect: 'follow', headers: { referer: 'https://ehep.com.cn/' } });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const buf = Buffer.from(await r.arrayBuffer());
      if (!buf.length) throw new Error('empty');
      const ext = extFor(r.headers.get('content-type') || '', url);
      const file = path.join(dir, key + '.' + ext);
      fs.writeFileSync(file, buf);
      return { file: path.relative(root, file).replace(/\\/g, '/'), bytes: buf.length };
    } catch (e) {
      if (t === tries - 1) return { error: String(e.message || e).slice(0, 80) };
      await new Promise(r => setTimeout(r, 800 * (t + 1)));
    }
  }
};

(async () => {
  const imgMap = {};
  const urlSet = new Set();
  const contentVideos = new Set();
  let canvasCount = 0;
  for (const sec of media) {
    if (!sec || !Array.isArray(sec.blocks)) continue;
    for (const b of sec.blocks) {
      if (b.t === 'img' && b.src && !/^data:/.test(b.src)) urlSet.add(b.src);
      if (b.t === 'video' && b.src && !/^data:/.test(b.src)) contentVideos.add(b.src);
      if (b.t === 'canvas' && b.data && b.data.startsWith('data:image/png;base64,')) {
        const file = path.join(imgDir, `canvas_${String(sec.i).padStart(3, '0')}_${canvasCount++}.png`);
        fs.writeFileSync(file, Buffer.from(b.data.split(',')[1], 'base64'));
        b.local = path.relative(root, file).replace(/\\/g, '/');
        delete b.data;
      }
    }
  }
  const posterSet = new Set(videos.map(v => v.poster).filter(Boolean));

  console.log('unique images:', urlSet.size, 'posters:', posterSet.size, 'videos:', videos.length, 'canvases:', canvasCount);

  const urls = [...urlSet];
  let idx = 0, ok = 0, fail = [];
  const worker = async () => {
    while (idx < urls.length) {
      const u = urls[idx++];
      const r = await fetchTo(u, imgDir, keyOf(u));
      if (r.file) { imgMap[u] = r.file; ok++; }
      else fail.push({ u, e: r.error });
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  console.log('images ok:', ok, 'fail:', fail.length);
  if (fail.length) console.log(fail.slice(0, 8));

  const videoMap = {};
  const listed = new Set(videos.map(v => v.src).filter(Boolean));
  let cv = 0;
  for (const u of contentVideos) {
    if (listed.has(u)) continue;
    cv++;
    const r = await fetchTo(u, vidDir, 'section-' + String(cv).padStart(3, '0'));
    if (r.file) { videoMap[u] = r.file; console.log('content video', cv, r.file, (r.bytes / 1048576).toFixed(1) + 'MB'); }
    else console.log('content video fail', u.slice(0, 80), r.error);
  }

  const vids = [];
  for (let i = 0; i < videos.length; i++) {
    const v = videos[i];
    const slug = String(i + 1).padStart(2, '0');
    let out = { ...v, local: null, posterLocal: null };
    if (v.mp4) {
      const r = await fetchTo(v.mp4, vidDir, slug + '-' + (v.slug || 'video'));
      if (r.file) { out.local = r.file; out.bytes = r.bytes; videoMap[v.src] = r.file; } else out.error = r.error;
    }
    if (v.poster) {
      const r = await fetchTo(v.poster, posterDir, slug + '-poster');
      if (r.file) out.posterLocal = r.file;
    }
    vids.push(out);
    if (out.local) console.log('video', slug, v.title.slice(0, 24), (out.bytes / 1048576).toFixed(1) + 'MB');
  }

  fs.writeFileSync(path.join(rawDir, 'assets_map.json'), JSON.stringify({ images: imgMap, videoMap, videos: vids }, null, 1));
  console.log('saved assets_map.json');
})();

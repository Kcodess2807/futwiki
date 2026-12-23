// Prepares the museum hall: node scripts/hall-photo.cjs <8k tonemapped jpg of Poly Haven "Music Hall 02"> <1k hdr> <folder holding node_modules/playwright-core>
// Paints out the framed photographs of real people on the end walls, then saves two sizes.
const fs = require('fs'), path = require('path'), http = require('http');
const [src, hdr, lib] = process.argv.slice(2), OUT = path.join(__dirname, '../public/museum');
const { chromium } = require(path.resolve(lib, 'node_modules/playwright-core'));
// Rectangles in pixels of the 8192-wide photo. The wall behind is smooth, so each column is filled from the paint above and below it.
const COVER = [[1868, 1806, 700, 226], [5680, 1868, 690, 176]];

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': q.url === '/' ? 'text/html' : 'image/jpeg' }); r.end(q.url === '/' ? '<html></html>' : fs.readFileSync(src)); }).listen(0);
  const b = await chromium.launch({ channel: 'chrome', headless: true }), p = await b.newPage();
  await p.goto(`http://localhost:${srv.address().port}/`);
  const files = await p.evaluate(async (COVER) => {
    const bm = await createImageBitmap(await (await fetch('/img')).blob()), c = document.createElement('canvas'); c.width = 8192; c.height = 4096;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(bm, 0, 0, 8192, 4096);
    for (const [x, y, w, h] of COVER) {
      const im = g.getImageData(x - 24, y - 12, w + 48, h + 24), W = w + 48, H = h + 24;
      const mean = (row, i) => { const s = [0, 0, 0]; let n = 0; for (let k = Math.max(0, i - 20); k <= Math.min(W - 1, i + 20); k++) for (let r = row; r < row + 8; r++) { for (let q = 0; q < 3; q++) s[q] += im.data[(r * W + k) * 4 + q]; n++; } return s.map((v) => v / n); };
      const top = Array.from({ length: W }, (_, i) => mean(0, i)), low = Array.from({ length: W }, (_, i) => mean(H - 8, i));
      for (let j = 8; j < H - 8; j++) for (let i = 0; i < W; i++) { const t = (j - 8) / (H - 16), grain = (Math.random() - 0.5) * 5; for (let q = 0; q < 3; q++) im.data[(j * W + i) * 4 + q] = top[i][q] * (1 - t) + low[i][q] * t + grain; }
      g.putImageData(im, x - 24, y - 12);
    }
    const small = (w, q) => { const o = document.createElement('canvas'); o.width = w; o.height = w / 2; const k = o.getContext('2d'); k.imageSmoothingQuality = 'high'; k.drawImage(c, 0, 0, w, w / 2); return o.toDataURL('image/webp', q); };
    return { 'hall-8k.webp': small(8192, 0.8), 'hall-4k.webp': small(4096, 0.82) };
  }, COVER);
  for (const [name, data] of Object.entries(files)) { fs.writeFileSync(path.join(OUT, name), Buffer.from(data.split(',')[1], 'base64')); console.log(name, (fs.statSync(path.join(OUT, name)).size / 1e6).toFixed(2) + ' MB'); }
  fs.copyFileSync(hdr, path.join(OUT, 'light-1k.hdr'));
  await Promise.race([b.close(), new Promise((r) => setTimeout(r, 3000))]); process.exit(0);
})();

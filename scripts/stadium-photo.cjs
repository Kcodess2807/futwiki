// Prepares the stadium photo the scene stands in. Run once; the output in public/stadium is committed.
//   node scripts/stadium-photo.cjs <orlando_stadium 8k tonemapped .jpg> <folder holding node_modules/playwright-core>
// Source: "Orlando Stadium" by Poly Haven, CC0, https://polyhaven.com/a/orlando_stadium (see docs/assets.md).
// It uses Chrome to decode and encode, so nothing has to be installed in the project.
const fs = require('fs'), path = require('path'), http = require('http');
const [src, tools] = process.argv.slice(2);
const { chromium } = require(path.join(tools, 'node_modules/playwright-core'));
const OUT = path.join(__dirname, '../public/stadium');
// A club's crests and name hang on the main stand. This atlas shows no club marks, so they are painted over.
// [x, y, radius] or [x0, y0, x1, y1], in pixels of the 8192 x 4096 photo.
const COVER = [
  [3759, 1996, 24], [3811, 1981, 16], [3974, 2083, 20], [4175, 2083, 20], [4386, 2001, 24], [4337, 1983, 16],
  [3722, 1883, 4424, 1907], [3676, 1805, 4474, 1832], [3840, 1951, 4332, 1968],
];
(async () => {
  const srv = http.createServer((rq, rs) => { if (rq.url === '/') { rs.writeHead(200, { 'content-type': 'text/html' }); return rs.end('<html></html>'); } const d = fs.readFileSync(src); rs.writeHead(200, { 'content-type': 'image/jpeg', 'content-length': d.length }); rs.end(d); }).listen(0);
  const b = await chromium.launch({ channel: 'chrome', headless: true }), p = await b.newPage(); p.on('console', (m) => console.log(m.text()));
  await p.goto(`http://localhost:${srv.address().port}/`);
  const files = await p.evaluate(async (COVER) => {
    const bm = await createImageBitmap(await (await fetch('/img')).blob()), W = bm.width, H = bm.height;
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(bm, 0, 0);
    const tone = (x, y) => { const d = g.getImageData(x - 3, y - 3, 6, 6).data; let r = 0, gr = 0, bl = 0; for (let i = 0; i < d.length; i += 4) { r += d[i]; gr += d[i + 1]; bl += d[i + 2]; } return `rgb(${r / 36},${gr / 36},${bl / 36})`; };
    g.filter = 'blur(1.5px)';
    for (const s of COVER) {
      if (s.length === 3) { g.fillStyle = tone(s[0] + s[2] + 9, s[1]); g.beginPath(); g.arc(s[0], s[1], s[2], 0, 7); g.fill(); }
      else { g.fillStyle = tone(s[0] - 8, (s[1] + s[3]) >> 1); g.fillRect(s[0], s[1], s[2] - s[0], s[3] - s[1]); }
    }
    g.filter = 'none';
    // An advertising ribbon runs along the far stands. Follow its blue band outwards from a known point and repaint it in its own blue, without the lettering.
    const band = g.getImageData(0, 1780, W, 160), at = (x, y) => ((y * W) + ((x + W) % W)) * 4;
    const follow = (dir) => {
      let mid = 1821 - 1780, lost = 0, n = 0, paint = [40, 70, 150];
      for (let x = 8100; lost < 160 && n < W; x += dir, n++) {
        let sum = 0, hits = 0, tone = [0, 0, 0];
        for (let y = Math.max(0, Math.round(mid) - 17); y < Math.min(160, Math.round(mid) + 17); y++) {
          const i = at(x, y), r = band.data[i], gr = band.data[i + 1], bl = band.data[i + 2];
          if (bl > r + 18 && bl > 60) { sum += y; hits++; tone[0] += r; tone[1] += gr; tone[2] += bl; }
        }
        if (hits < 4) { if (++lost > 45) continue; } // a logo or a letter: keep painting across it
        else { lost = 0; mid += (sum / hits - mid) * 0.08; paint = paint.map((p, k) => p + (tone[k] / hits - p) * 0.03); }
        g.fillStyle = `rgb(${paint})`; g.fillRect((x + W) % W, 1780 + Math.round(mid) - 13, 1, 26);
      }
      return n;
    };
    console.log('ribbon repainted over', follow(1) + follow(-1), 'columns');
    const small = (w, q) => { const o = document.createElement('canvas'); o.width = w; o.height = w / 2; const k = o.getContext('2d'); k.imageSmoothingQuality = 'high'; k.drawImage(c, 0, 0, w, w / 2); return o.toDataURL('image/webp', q); };
    // A patch of the real turf near the camera, seen from above, keeps the grass crisp where the photo is stretched thin.
    const N = 512, L = 4, h = 1.6, px = g.getImageData(0, H / 2, W, H / 2).data, o = document.createElement('canvas'); o.width = o.height = N; const k = o.getContext('2d'), im = k.createImageData(N, N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = 2.5 + (i / N) * L, z = 1.5 + (j / N) * L, u = Math.atan2(z, x) / (2 * Math.PI) + 0.5, v = Math.atan(h / Math.hypot(x, z)) / Math.PI; // v: how far below the horizon
      const sx = Math.min(W - 1, Math.round(u * W)), sy = Math.min(H / 2 - 1, Math.round(v * H)), a = (sy * W + sx) * 4, t = (j * N + i) * 4;
      im.data[t] = px[a]; im.data[t + 1] = px[a + 1]; im.data[t + 2] = px[a + 2]; im.data[t + 3] = 255;
    }
    k.putImageData(im, 0, 0);
    // Keep only the fine grain: divide by a blurred copy, so grey means "leave the photo as it is".
    const soft = document.createElement('canvas'); soft.width = soft.height = N; const sg = soft.getContext('2d'); sg.filter = 'blur(28px)'; sg.drawImage(o, 0, 0); sg.filter = 'none';
    const A = k.getImageData(40, 40, N - 80, N - 80), B = sg.getImageData(40, 40, N - 80, N - 80); let mean = [0, 0, 0];
    for (let i = 0; i < A.data.length; i += 4) for (let ch = 0; ch < 3; ch++) { mean[ch] += A.data[i + ch]; A.data[i + ch] = Math.max(0, Math.min(255, (A.data[i + ch] / Math.max(1, B.data[i + ch])) * 128)); }
    const d = document.createElement('canvas'); d.width = d.height = N - 80; d.getContext('2d').putImageData(A, 0, 0);
    const raw = document.createElement('canvas'); raw.width = raw.height = N; raw.getContext('2d').drawImage(o, 0, 0);
    return { 'pitch-8k.webp': small(8192, 0.8), 'pitch-4k.webp': small(4096, 0.82), 'pitch-2k.webp': small(2048, 0.7), 'grass.webp': d.toDataURL('image/webp', 0.9), 'check-turf.png': raw.toDataURL('image/png'), mean: mean.map((m) => Math.round(m / (A.data.length / 4))) };
  }, COVER);
  for (const [name, data] of Object.entries(files)) {
    if (name === 'mean') { console.log('mean turf colour', data); continue; }
    const to = name.startsWith('check') ? path.join(path.dirname(src), name) : path.join(OUT, name);
    fs.writeFileSync(to, Buffer.from(data.split(',')[1], 'base64')); console.log(name, (fs.statSync(to).size / 1e6).toFixed(2) + ' MB');
  }
  await Promise.race([b.close(), new Promise((r) => setTimeout(r, 3000))]); process.exit(0);
})();

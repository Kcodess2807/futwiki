// Prepares the Earth: node scripts/earth-photo.cjs <day 21600x10800> <night 43200x21600> <folder holding node_modules/sharp>
// Sources, both NASA and public domain: Land_shallow_topo_2048.jpg and BlackMarble20161km.jpg on Wikimedia Commons.
// The night picture keeps only brightness, minus the faint blue of the ground. "box" files are sharper cut-outs for the countries with clubs.
const path = require('path'), [day, night, lib] = process.argv.slice(2), sharp = require(path.resolve(lib, 'node_modules/sharp')), OUT = path.join(__dirname, '../public/earth/');
require('fs').mkdirSync(OUT, { recursive: true }); sharp.cache(false); sharp.concurrency(4);
const o = { limitInputPixels: false, sequentialRead: true }, LIT = [[0.55, 0.35, 0.1], [0.55, 0.35, 0.1], [0.55, 0.35, 0.1]];
const BOXES = { europe: [-14, 35, 34, 25], usa: [-126, 23, 62, 30], south: [-74, -42, 40, 42] }; // west, south, width, height in degrees; keep in step with src/planet/views.ts
const cut = ([w, s, dw, dh], per) => ({ left: Math.round((w + 180) * per), top: Math.round((90 - s - dh) * per), width: dw * per, height: dh * per });
const save = async (src, box, per, size, q, name) => { let i = sharp(src, o); if (box) i = i.extract(cut(box, per)); i = i.resize(...size, { fit: 'fill' }); if (src === night) i = i.recomb(LIT); const r = await i.webp({ quality: q }).toFile(OUT + name + '.webp'); console.log(name, r.width, r.height, Math.round(r.size / 1024) + ' KB'); };
(async () => {
  await save(day, null, 0, [6144, 3072], 72, 'day'); await save(day, null, 0, [3072, 1536], 72, 'day-small');
  await save(night, null, 0, [8192, 4096], 72, 'night'); await save(night, null, 0, [4096, 2048], 72, 'night-small');
  for (const [k, b] of Object.entries(BOXES)) { const w = 3072, h = Math.round((w * b[3]) / b[2] / 2) * 2; await save(day, b, 60, [w * 0.75, Math.round(h * 0.75)], 74, k + '-day'); await save(night, b, 120, [w, h], 76, k + '-night'); }
})();

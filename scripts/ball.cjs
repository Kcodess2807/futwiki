// Prepares the ball: node scripts/ball.cjs <folder with football_2k.gltf, its .bin and textures from polyhaven.com/a/football> <folder holding node_modules/sharp>
// Keeps the inflated ball, whitens the worn leather and darkens the twelve pentagons, which the scan has in the same white.
const fs = require("fs"), path = require("path"), [, , from, tools] = process.argv, sharp = require(path.resolve(tools, "node_modules/sharp")), OUT = path.join(__dirname, "../public/ball/");
const g = JSON.parse(fs.readFileSync(path.join(from, "football_2k.gltf"))), bin = fs.readFileSync(path.join(from, "football.bin")), prim = g.meshes[1].primitives[0];
const read = (i, T, n) => { const a = g.accessors[i], v = g.bufferViews[a.bufferView], o = (v.byteOffset || 0) + (a.byteOffset || 0); return new T(bin.buffer.slice(bin.byteOffset + o, bin.byteOffset + o + a.count * n * T.BYTES_PER_ELEMENT)); };
const pos = read(prim.attributes.POSITION, Float32Array, 3), nor = read(prim.attributes.NORMAL, Float32Array, 3), uv = read(prim.attributes.TEXCOORD_0, Float32Array, 2), idx = read(prim.indices, Uint16Array, 1), N = 1024;
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const { data } = await sharp(path.join(from, "football_diff_2k.jpg")).resize(N, N).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const soft = await sharp(data, { raw: { width: N, height: N, channels: 3 } }).blur(14).raw().toBuffer(); // to tell thin dark seams from broad dark stains
  // which point of the ball each pixel of the picture lies on
  const dir = new Float32Array(N * N * 3), hit = new Uint8Array(N * N);
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]], P = [a, b, c].map((i) => [uv[i * 2] * N, uv[i * 2 + 1] * N]), area = (P[1][0] - P[0][0]) * (P[2][1] - P[0][1]) - (P[2][0] - P[0][0]) * (P[1][1] - P[0][1]); if (!area) continue;
    const xs = P.map((p) => p[0]), ys = P.map((p) => p[1]);
    for (let y = Math.max(0, Math.floor(Math.min(...ys)) - 1); y <= Math.min(N - 1, Math.max(...ys) + 1); y++) for (let x = Math.max(0, Math.floor(Math.min(...xs)) - 1); x <= Math.min(N - 1, Math.max(...xs) + 1); x++) {
      const w1 = ((x + .5 - P[0][0]) * (P[2][1] - P[0][1]) - (P[2][0] - P[0][0]) * (y + .5 - P[0][1])) / area, w2 = ((P[1][0] - P[0][0]) * (y + .5 - P[0][1]) - (x + .5 - P[0][0]) * (P[1][1] - P[0][1])) / area, w0 = 1 - w1 - w2, e = -0.12; if (w0 < e || w1 < e || w2 < e) continue;
      const v = [0, 1, 2].map((k) => pos[a * 3 + k] * w0 + pos[b * 3 + k] * w1 + pos[c * 3 + k] * w2), l = Math.hypot(...v), i = y * N + x; if (hit[i] && Math.min(w0, w1, w2) < 0) continue; dir.set(v.map((q) => q / l), i * 3); hit[i] = 1;
    }
  }
  // a perfect ball, turned until its seams lie on the dark seams of the photograph
  const G = (1 + Math.sqrt(5)) / 2, L = Math.hypot(1, G), pent = [], hex = []; for (const s of [1, -1]) for (const t of [1, -1]) pent.push([0, s / L, t * G / L], [s / L, t * G / L, 0], [t * G / L, 0, s / L]);
  // This ball has 42 panels, not the usual 32: twelve five-sided ones and, between every two neighbours, one of thirty six-sided ones.
  pent.forEach((p, i) => pent.forEach((q, k) => { if (k > i && p[0] * q[0] + p[1] * q[1] + p[2] * q[2] > .4) { const c = [0, 1, 2].map((m) => p[m] + q[m]), l = Math.hypot(...c); hex.push(c.map((m) => m / l)); } })); if (hex.length !== 30) throw new Error("hexagons " + hex.length);
  const faces = [...pent, ...hex.map((p) => p.map((v) => v / .9916))], ALL = faces.length;
  const face = (d, M) => { const x = M[0] * d[0] + M[1] * d[1] + M[2] * d[2], y = M[3] * d[0] + M[4] * d[1] + M[5] * d[2], z = M[6] * d[0] + M[7] * d[1] + M[8] * d[2]; let a = -9, b = -9, at = 0; for (let f = 0; f < ALL; f++) { const q = faces[f], v = x * q[0] + y * q[1] + z * q[2]; if (v > a) { b = a; a = v; at = f; } else if (v > b) b = v; } return [at, a - b]; };
  const pts = []; for (let i = 0; i < N * N; i += 61) if (hit[i]) pts.push([[dir[i * 3], dir[i * 3 + 1], dir[i * 3 + 2]], Math.max(-60, Math.min(20, data[i * 3 + 1] - soft[i * 3 + 1]))]);
  const mean = pts.reduce((s, p) => s + p[1], 0) / pts.length, turn = (q) => { const l = Math.hypot(...q), [w, x, y, z] = q.map((v) => v / l); return [1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y), 2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x), 2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)]; };
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - .5, score = (q, w, every = 1) => { const M = turn(q); let s = 0; for (let i = 0; i < pts.length; i += every) { const [d, v] = pts[i], e = face(d, M)[1]; if (e < w) s += (mean - v) * (1 - e / w); } return s; };
  // the middles of the twelve five-sided panels, read off the picture by eye (in 1500ths of its width); the seams then settle the last few degrees
  const FIVE = [[98, 410], [462, 230], [393, 612], [762, 415], [1135, 275], [825, 675], [1130, 855], [462, 865], [80, 1055], [762, 1050], [395, 1245], [1205, 1230]].map(([x, y]) => { const i = Math.floor(y / 1500 * N) * N + Math.floor(x / 1500 * N); return [dir[i * 3], dir[i * 3 + 1], dir[i * 3 + 2]]; });
  const lies = (q) => { const m = turn(q); return FIVE.reduce((s, d) => { const v = [0, 3, 6].map((k) => m[k] * d[0] + m[k + 1] * d[1] + m[k + 2] * d[2]); return s + Math.max(...pent.map((p) => p[0] * v[0] + p[1] * v[1] + p[2] * v[2])) / 12; }, 0); };
  const climb = (q, r, n, by) => { let s = by(q); for (let k = 0; k < n; k++, r *= .985) { const l = Math.hypot(...q), t = q.map((v) => v / l + rnd() * r), v = by(t); if (v > s) { s = v; q = t; } } return [s, q]; };
  let [fit, q] = Array.from({ length: 40 }, () => climb([rnd(), rnd(), rnd(), rnd()], .5, 400, lies)).sort((a, b) => b[0] - a[0])[0]; if (fit < .99) throw new Error("the panels do not fit: " + fit);
  q = climb(q, .03, 300, (t) => score(t, .03))[1]; console.log("panels fit", fit.toFixed(4), "after the seams", lies(q).toFixed(4)); const M = turn(q);
  for (let i = 0; i < N * N; i++) {
    const c = [data[i * 3], data[i * 3 + 1], data[i * 3 + 2]], g0 = c[0] * .5 + c[1] * .4 + c[2] * .1; let v = Math.min(1, Math.max(0, (g0 - 42) / 128)) ** .8 * 236, tint = [1, .985, .95];
    if (hit[i]) { const [at, e] = face([dir[i * 3], dir[i * 3 + 1], dir[i * 3 + 2]], M); const clean = Math.min(1, Math.max(0, (e - .01) / .03)); v += Math.max(0, 208 - v) * .82 * clean; /* stains fade, seams stay */ if (at < 12) { const k = Math.min(1, Math.max(0, e / .02)); v = v * (1 - k) + (14 + v * .09) * k; } }
    for (let k = 0; k < 3; k++) data[i * 3 + k] = v * tint[k];
  }
  await sharp(data, { raw: { width: N, height: N, channels: 3 } }).webp({ quality: 86 }).toFile(OUT + "leather.webp");
  await sharp(path.join(from, "football_nor_gl_2k.jpg")).resize(N, N).webp({ quality: 88 }).toFile(OUT + "bumps.webp");
  const f = new Float32Array(pos.length + nor.length + uv.length); f.set(pos.map((v) => v / .1105)); f.set(nor, pos.length); f.set(uv, pos.length + nor.length); fs.writeFileSync(OUT + "ball.bin", Buffer.concat([Buffer.from(new Uint32Array([pos.length / 3]).buffer), Buffer.from(f.buffer), Buffer.from(idx.buffer)]));
  for (const x of fs.readdirSync(OUT)) console.log(x, fs.statSync(OUT + x).size);
})();

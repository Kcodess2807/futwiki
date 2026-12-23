// The objects themselves: leather balls, metal cups, cloth shirts, flags. All generated here, so nothing copies a real product.
import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { ink, monogram } from "../club";

const texture = (t: THREE.Texture, srgb: boolean, repeat = 0) => {
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); }
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
};
export const canvas = (w: number, h: number) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d")!] as const; };
export const canvasTexture = (c: HTMLCanvasElement, srgb = true, repeat = 0) => texture(new THREE.CanvasTexture(c), srgb, repeat);
/** The same random numbers on every visit. */
export const dice = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/** The classic ball: 12 pentagons and 20 hexagons. Alpha marks the pentagons, which take the colour; the second map holds the stitched seams. */
export function ballMaps() {
  const ico = new THREE.IcosahedronGeometry(1, 0).getAttribute("position");
  const pent: THREE.Vector3[] = [], hex: THREE.Vector3[] = [];
  for (let i = 0; i < ico.count; i += 3) {
    const v = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(ico, i + k));
    hex.push(v[0].clone().add(v[1]).add(v[2]).normalize());
    for (const p of v) if (!pent.some((q) => q.distanceTo(p) < 0.01)) pent.push(p.clone().normalize());
  }
  const faces = [...pent.map((p) => [p.x / 0.9393, p.y / 0.9393, p.z / 0.9393]), ...hex.map((p) => [p.x / 0.9149, p.y / 0.9149, p.z / 0.9149])];
  const W = 1024, H = 512, colour = new Uint8Array(W * H * 4), bump = new Uint8Array(W * H * 4), rnd = dice(3);
  for (let y = 0; y < H; y++) {
    const th = (1 - y / H) * Math.PI, st = Math.sin(th), dy = Math.cos(th);
    for (let x = 0; x < W; x++) {
      const phi = (x / W) * Math.PI * 2, dx = -Math.cos(phi) * st, dz = Math.sin(phi) * st;
      let a = -9, b = -9, at = 0;
      for (let f = 0; f < 32; f++) {
        const q = faces[f], v = dx * q[0] + dy * q[1] + dz * q[2];
        if (v > a) { b = a; a = v; at = f; } else if (v > b) b = v;
      }
      const edge = a - b, seam = Math.min(1, edge / 0.016), puff = Math.min(1, edge / 0.16), i = (y * W + x) * 4;
      const grain = rnd() * 6, dirt = 1 - 0.05 * rnd();
      const c = (90 + 158 * Math.min(1, edge / 0.007)) * dirt;
      colour.set([c, c, c * 0.985, at < 12 ? 255 : 0], i);
      const h = 60 + 120 * seam ** 0.6 + 65 * puff ** 0.5 + grain;
      bump.set([h, h, h, 255], i);
    }
  }
  const wrap = (d: Uint8Array<ArrayBuffer>, srgb: boolean) => { const t = texture(new THREE.DataTexture(d, W, H), srgb); t.wrapS = THREE.RepeatWrapping; return t; };
  return { map: wrap(colour, true), bump: wrap(bump, false) };
}

/** Knitted polyester, close up. */
export function knitTexture() {
  const [c, g] = canvas(64, 64);
  g.fillStyle = "#808080"; g.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    g.fillStyle = "#c8c8c8"; g.beginPath(); g.ellipse(x * 8 + 2 + (y % 2) * 4, y * 8 + 4, 1.7, 3.4, 0.5, 0, 7); g.fill();
    g.fillStyle = "#3c3c3c"; g.beginPath(); g.arc(x * 8 + 6 - (y % 2) * 4, y * 8 + 4, 1.1, 0, 7); g.fill();
  }
  return canvasTexture(c, false, 9);
}

const smooth = (pts: number[][], n = 60) => new THREE.SplineCurve(pts.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(n);
/** An original two-handled cup. It does not copy any real trophy. */
export function cupGeometry() {
  const bowl = new THREE.LatheGeometry(smooth([[0.1, -0.42], [0.13, -0.3], [0.2, -0.2], [0.42, -0.06], [0.6, 0.2], [0.66, 0.5], [0.64, 0.78], [0.7, 0.98]]), 48);
  const lip = new THREE.TorusGeometry(0.7, 0.028, 10, 48).rotateX(Math.PI / 2).translate(0, 0.98, 0);
  const inside = new THREE.LatheGeometry(smooth([[0.69, 0.98], [0.61, 0.76], [0.56, 0.3], [0.3, 0.02], [0, -0.04]], 24), 48);
  const knot = new THREE.SphereGeometry(0.17, 24, 14).scale(1, 0.7, 1).translate(0, -0.46, 0);
  const foot = new THREE.LatheGeometry([[0.09, -0.4], [0.1, -0.6], [0.2, -0.68], [0.36, -0.72], [0.36, -0.78], [0.42, -0.78], [0.42, -0.98], [0, -0.98]].map(([x, y]) => new THREE.Vector2(x, y)), 48);
  const handles = [1, -1].map((s) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0.62, 0.74], [0.88, 0.84], [1.04, 0.6], [0.92, 0.28], [0.66, 0.06], [0.44, -0.04]].map(([x, y]) => new THREE.Vector3(x * s, y, 0))), 36, 0.045, 10));
  return mergeGeometries([bowl, lip, inside, knot, foot, ...handles])!;
}

/** A model stadium for each league: outer shell, seats, roof ring and a green pitch, coloured by vertex. */
export function arenaGeometry() {
  const ring = (pts: number[][], hex: string) => paint(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 56).toNonIndexed(), hex);
  const parts = [
    ring([[0, -0.3], [0.56, -0.3]], "#2f7a3b"), ring([[0.56, -0.3], [0.58, -0.22], [0.86, 0.02], [0.86, 0.09], [1.12, 0.36]], "#5b6b86"),
    ring([[1.22, -0.42], [1.27, 0.1], [1.2, 0.5]], "#dfe5ee"), ring([[1.2, 0.5], [0.8, 0.56]], "#f6f8fb"), ring([[0.8, 0.53], [1.2, 0.47]], "#39445c"),
    ...Array.from({ length: 28 }, (_, i) => paint(new THREE.BoxGeometry(0.025, 0.95, 0.05).translate(1.27, 0.03, 0).rotateY((i / 28) * Math.PI * 2).toNonIndexed(), "#9fb0c8")),
  ];
  for (const p of parts) p.computeVertexNormals();
  return mergeGeometries(parts)!.scale(1.2, 1, 0.9);
}
export function paint(g: THREE.BufferGeometry, hex: string) {
  const c = new THREE.Color(hex), n = g.getAttribute("position").count;
  return g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(n * 3).map((_, i) => [c.r, c.g, c.b][i % 3]), 3));
}

// ---- shirts: cloth hung on an invisible body, as in a shop window ----
const mix = (stops: number[][], v: number) => { // smooth interpolation through [v, value]
  const k = Math.max(1, stops.findIndex(([at]) => at >= v)), [a, x] = stops[k - 1], [b, y] = stops[k], t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return x + (y - x) * t * t * (3 - 2 * t);
};
const WIDTH = [[0, 0.6], [0.25, 0.565], [0.6, 0.6], [0.82, 0.62], [0.93, 0.46], [1, 0.2]];
const DEPTH = [[0, 0.27], [0.4, 0.25], [0.7, 0.32], [0.88, 0.25], [1, 0.17]];
const RISE = [[0, -0.95], [0.82, 0.6], [0.93, 0.8], [1, 0.87]];
const tube = (rows: number, cols: number, f: (v: number, a: number) => [number, number, number]) => {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) {
    pos.push(...f(r / rows, (c / cols) * Math.PI * 2)); uv.push((c / cols) * 2, r / rows);
    if (r && c) { const i = r * (cols + 1) + c; idx.push(i, i - cols - 2, i - 1, i, i - cols - 1, i - cols - 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.computeVertexNormals();
  return g;
};
/** Folds: long soft ones down the body, sharper ones pulling from the armpits. */
const fold = (v: number, a: number) => 0.02 * Math.sin(a * 5 + v * 4) * (1 - v) ** 1.2 + 0.013 * Math.sin(a * 11 - v * 9) * (1 - v) + 0.012 * Math.sin(v * 26 + Math.cos(a) * 7) * Math.sin(Math.PI * v) * Math.abs(Math.cos(a));
export const shirtGeometry = () => tube(32, 48, (v, a) => {
  const w = mix(WIDTH, v), d = mix(DEPTH, v), f = 1 + fold(v, a) * 1.6, front = Math.sin(a);
  return [Math.cos(a) * w * f, mix(RISE, v) - (v > 0.93 ? (v - 0.93) * (front > 0 ? 2.1 : 0.2) * Math.abs(front) : 0) + 0.012 * Math.sin(a * 5) * (1 - v) ** 4, Math.sign(front) * Math.abs(front) ** 0.8 * d * f];
});
/** Sleeves, collar and hem band take the second colour. */
export function sleeveGeometry() {
  const arms = [1, -1].map((s) => {
    const from = new THREE.Vector3(0.46 * s, 0.56, 0), to = new THREE.Vector3(1.03 * s, 0.05, 0.05), along = to.clone().sub(from).normalize(), side = new THREE.Vector3(-along.y, along.x, 0);
    const g = tube(12, 24, (v, a) => {
      const r = 0.245 - 0.02 * v, p = from.clone().lerp(to, v).addScaledVector(side, Math.cos(a) * r * (1 + 0.05 * Math.sin(v * 15 + a * 2))).add(new THREE.Vector3(0, 0, Math.sin(a) * r * 0.86 * (1 + 0.05 * Math.sin(v * 12 + a * 3))));
      return [p.x, p.y, p.z];
    });
    return g;
  });
  const collar = tube(5, 48, (v, a) => { const f = Math.sin(a), r = 0.205 + 0.02 * Math.sin(v * Math.PI); return [Math.cos(a) * r, 0.82 + v * 0.09 - (f > 0 ? 0.14 * f : 0), f * (0.175 + 0.02 * Math.sin(v * Math.PI))]; });
  return mergeGeometries([...arms, collar])!;
}
/** Initials printed on the curve of the chest. */
export function chestGeometry() {
  const g = new THREE.PlaneGeometry(0.82, 0.82, 16, 1), p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) p.setZ(i, 0.31 * (1 - (p.getX(i) / 0.62) ** 2) ** 0.4 + 0.03);
  g.computeVertexNormals();
  return g;
}
export function monogramTexture(name: string, cloth?: string) {
  const [c, g] = canvas(256, 256), text = monogram(name);
  g.fillStyle = ink(cloth);
  g.font = `800 ${text.length > 2 ? 150 : 190}px "Sofia Sans Extra Condensed Variable", "Sofia Sans Extra Condensed", sans-serif`;
  g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(text, 128, 136);
  return canvasTexture(c);
}

// ---- flags ----
export const FLAG_COLS = 15;
/** Every country's cloth on one sheet: its confederation's colour with its three-letter code. */
export function flagSheet(flags: { code: string; colour: string }[]) {
  const W = 136, H = 90, rows = Math.ceil(flags.length / FLAG_COLS), [c, g] = canvas(W * FLAG_COLS, H * rows);
  g.textAlign = "center"; g.textBaseline = "middle"; g.font = '800 68px "Sofia Sans Extra Condensed Variable", sans-serif';
  flags.forEach((f, i) => {
    const x = (i % FLAG_COLS) * W, y = Math.floor(i / FLAG_COLS) * H;
    g.fillStyle = "#f4f6f2"; g.fillRect(x, y, W, H);
    g.fillStyle = f.colour; g.fillRect(x, y, W, H * 0.16); g.fillRect(x, y + H * 0.84, W, H * 0.16);
    g.fillStyle = "#121826"; g.fillText(f.code, x + W / 2, y + H * 0.53);
  });
  return { map: canvasTexture(c), rows };
}
export function clothGeometry() {
  const g = new THREE.PlaneGeometry(1.5, 1, 28, 10), p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const u = (p.getX(i) + 0.75) / 1.5;
    p.setZ(i, u * (Math.sin(u * 8 + p.getY(i) * 1.4) * 0.13)); p.setY(i, p.getY(i) - u * u * 0.13);
  }
  g.computeVertexNormals();
  return g.translate(0.78, 0.5, 0);
}
export const poleGeometry = () => mergeGeometries([mergeVertices(new THREE.CylinderGeometry(0.035, 0.035, 2.1, 12)), mergeVertices(new THREE.SphereGeometry(0.07, 12, 8).translate(0, 1.08, 0))])!;

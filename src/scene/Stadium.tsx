// The ground the atlas hangs over: a floodlit pitch inside a dark bowl of stands.
import { useMemo } from "react";
import * as THREE from "three";

const HALF_L = 120, HALF_W = 78; // 105 x 68 m, scaled
const M = (HALF_L * 2) / 105; // scene units per metre

function pitchTexture() {
  const c = document.createElement("canvas");
  const S = 16; // pixels per metre
  const L = 105 * S, W = 68 * S, B = 5 * S;
  c.width = L + B * 2; c.height = W + B * 2;
  const g = c.getContext("2d")!;
  g.fillStyle = "#1a4d34"; g.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < 18; i++) {
    g.fillStyle = i % 2 ? "#1f5a3c" : "#276b47";
    g.fillRect(B + (i * L) / 18, 0, L / 18 + 1, c.height);
  }
  g.translate(B, B);
  g.strokeStyle = g.fillStyle = "rgba(238,243,236,.82)";
  g.lineWidth = 0.22 * S;
  const arc = (x: number, y: number, r: number, a = 0, b = Math.PI * 2) => { g.beginPath(); g.arc(x * S, y * S, r * S, a, b); g.stroke(); };
  const dot = (x: number, y: number) => { g.beginPath(); g.arc(x * S, y * S, 0.3 * S, 0, 7); g.fill(); };
  g.strokeRect(0, 0, L, W);
  g.beginPath(); g.moveTo(L / 2, 0); g.lineTo(L / 2, W); g.stroke();
  arc(52.5, 34, 9.15); dot(52.5, 34);
  const D = Math.acos(5.5 / 9.15);
  for (const right of [false, true]) {
    const x = (v: number) => (right ? 105 - v : v);
    for (const [d, w] of [[16.5, 40.32], [5.5, 18.32]]) g.strokeRect(Math.min(x(0), x(d)) * S, (34 - w / 2) * S, d * S, w * S);
    dot(x(11), 34);
    arc(x(11), 34, 9.15, right ? Math.PI - D : -D, right ? Math.PI + D : D);
    for (const y of [0, 68]) {
      const a = right ? (y ? Math.PI : Math.PI / 2) : y ? -Math.PI / 2 : 0;
      arc(x(0), y, 1, a, a + Math.PI / 2);
    }
  }
  // Pools of floodlight: bright in the middle, falling off to the corners.
  const pool = g.createRadialGradient(L / 2, W / 2, W * 0.1, L / 2, W / 2, L * 0.62);
  pool.addColorStop(0, "rgba(255,240,205,.13)"); pool.addColorStop(0.45, "rgba(16,24,43,0)"); pool.addColorStop(1, "rgba(16,24,43,.62)");
  g.fillStyle = pool; g.fillRect(-B, -B, c.width, c.height);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

/** A rounded rectangle around the pitch, pushed out by d. */
const bowl = (t: number, d: number): [number, number] => {
  const p = (v: number) => Math.sign(v) * Math.abs(v) ** 0.5;
  return [p(Math.cos(t)) * (HALF_L + 14 + d), p(Math.sin(t)) * (HALF_W + 12 + d)];
};
const TIERS: [number, number, string][] = [ // out, up, colour
  [0, 0, "#0c1424"], [0, 5, "#22304f"], [34, 24, "#18233d"], [34, 29, "#0d1528"],
  [38, 29, "#26355a"], [72, 58, "#141d35"], [72, 66, "#0b1221"], [80, 66, "#0b1221"],
];

function standsGeometry() {
  const N = 160, pos: number[] = [], col: number[] = [], idx: number[] = [];
  const c = new THREE.Color();
  TIERS.forEach(([d, y, hex], row) => {
    c.set(hex);
    for (let i = 0; i <= N; i++) {
      const [x, z] = bowl((i / N) * Math.PI * 2, d);
      pos.push(x, y, z); col.push(c.r, c.g, c.b);
      if (row && i < N) { const a = (row - 1) * (N + 1) + i, b = a + N + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

function crowdGeometry() {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; // same crowd every visit
  const tones = ["#46567f", "#6b7aa0", "#8b7a5c", "#3d5c57", "#a9b3c9"].map((h) => new THREE.Color(h));
  const pos: number[] = [], col: number[] = [];
  for (let i = 0; i < 7000; i++) {
    const upper = rnd() > 0.45, k = rnd();
    const [x, z] = bowl(rnd() * Math.PI * 2, upper ? 39 + k * 32 : 1 + k * 32);
    pos.push(x, (upper ? 30.5 + k * 27 : 6.5 + k * 18), z);
    const c = tones[(rnd() * tones.length) | 0], b = 0.35 + rnd() * 0.65;
    col.push(c.r * b, c.g * b, c.b * b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  return g;
}

function glowTexture() {
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const g = c.getContext("2d")!, r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, "rgba(255,240,205,1)"); r.addColorStop(0.12, "rgba(255,233,184,.55)");
  r.addColorStop(0.4, "rgba(190,205,255,.12)"); r.addColorStop(1, "rgba(160,180,255,0)");
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

/** A string of lamps along the roof edge. */
function lampGeometry() {
  const pos: number[] = [];
  for (let i = 0; i < 72; i++) {
    const [x, z] = bowl((i / 72) * Math.PI * 2, 72);
    pos.push(x, 67, z);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  return g;
}

const BANKS: [number, number][] = [[-104, -148], [104, -148], [-104, 148], [104, 148]];

export function Stadium() {
  const [pitch, stands, crowd, glow, lamps] = useMemo(() => [pitchTexture(), standsGeometry(), crowdGeometry(), glowTexture(), lampGeometry()], []);
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} raycast={() => null}>
        <planeGeometry args={[HALF_L * 2 + 10 * M, HALF_W * 2 + 10 * M]} />
        <meshBasicMaterial map={pitch} />
      </mesh>
      <mesh geometry={stands} raycast={() => null}>
        <meshBasicMaterial vertexColors side={THREE.DoubleSide} />
      </mesh>
      <points geometry={crowd} raycast={() => null}>
        <pointsMaterial vertexColors map={glow} size={2.6} sizeAttenuation transparent depthWrite={false} />
      </points>
      <points geometry={lamps} raycast={() => null}>
        <pointsMaterial map={glow} size={15} sizeAttenuation transparent blending={THREE.AdditiveBlending} depthWrite={false} fog={false} />
      </points>
      {BANKS.map(([x, z]) => (
        <group key={`${x}${z}`} position={[x, 0, z]}>
          <sprite position-y={76} scale={[92, 92, 1]} raycast={() => null}>
            <spriteMaterial map={glow} blending={THREE.AdditiveBlending} depthWrite={false} fog={false} />
          </sprite>
        </group>
      ))}
    </group>
  );
}

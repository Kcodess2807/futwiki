// A floodlit stadium at night: mown grass, two stepped tiers full of people, a steel roof, ad boards, goals.
// Everything faces the pitch and is invisible from behind, so the camera can stand anywhere without a wall in its way.
import { useFrame } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { canvas, canvasTexture, dice, paint } from "./shapes";
import { LITE, reducedMotion } from "./quality";

const HALF_L = 120, HALF_W = 78; // 105 x 68 m, scaled
const M = (HALF_L * 2) / 105; // scene units per metre
const APRON = 9; // metres of grass and track around the lines

/** The mown pitch with its markings, worn a little where games are decided. */
function pitchTexture() {
  const S = 18, L = 105 * S, W = 68 * S, B = APRON * S, [c, g] = canvas(L + B * 2, W + B * 2), rnd = dice(11);
  g.fillStyle = "#30492a"; g.fillRect(0, 0, c.width, c.height);
  g.translate(B, B);
  for (let i = 0; i < 18; i++) { g.fillStyle = i % 2 ? "#38562a" : "#4a6c33"; g.fillRect((i * L) / 18, -3 * S, L / 18 + 1, W + 6 * S); }
  // Uneven colour, as on any real lawn.
  for (let i = 0; i < 900; i++) {
    const x = rnd() * L, y = rnd() * W, r = (1 + rnd() * 5) * S, p = g.createRadialGradient(x, y, 0, x, y, r), t = rnd() > 0.5 ? "120,140,50" : "14,34,12";
    p.addColorStop(0, `rgba(${t},.07)`); p.addColorStop(1, `rgba(${t},0)`); g.fillStyle = p; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (const [x, y, r] of [[3, 34, 6], [102, 34, 6], [11, 34, 2], [94, 34, 2], [52.5, 34, 3]]) for (let i = 0; i < 260; i++) {
    const a = rnd() * 7, d = rnd() ** 0.7 * r * S;
    g.fillStyle = `rgba(108,92,52,${0.05 + rnd() * 0.08})`; g.beginPath(); g.ellipse(x * S + Math.cos(a) * d, y * S + Math.sin(a) * d, 3 + rnd() * 9, 2 + rnd() * 5, a, 0, 7); g.fill();
  }
  g.strokeStyle = g.fillStyle = "rgba(240,244,236,.9)"; g.lineWidth = 0.17 * S;
  const arc = (x: number, y: number, r: number, a = 0, b = Math.PI * 2) => { g.beginPath(); g.arc(x * S, y * S, r * S, a, b); g.stroke(); };
  const dot = (x: number, y: number) => { g.beginPath(); g.arc(x * S, y * S, 0.22 * S, 0, 7); g.fill(); };
  g.strokeRect(0, 0, L, W);
  g.beginPath(); g.moveTo(L / 2, 0); g.lineTo(L / 2, W); g.stroke();
  arc(52.5, 34, 9.15); dot(52.5, 34);
  const D = Math.acos(5.5 / 9.15);
  for (const right of [false, true]) {
    const x = (v: number) => (right ? 105 - v : v);
    for (const [d, w] of [[16.5, 40.32], [5.5, 18.32]]) g.strokeRect(Math.min(x(0), x(d)) * S, (34 - w / 2) * S, d * S, w * S);
    dot(x(11), 34);
    arc(x(11), 34, 9.15, right ? Math.PI - D : -D, right ? Math.PI + D : D);
    for (const y of [0, 68]) { const a = right ? (y ? Math.PI : Math.PI / 2) : y ? -Math.PI / 2 : 0; arc(x(0), y, 1, a, a + Math.PI / 2); }
  }
  return canvasTexture(c);
}

/** A square of turf seen from above: thousands of blades, each a slightly different green. Tiles without a seam. */
function bladeTexture() {
  const N = 512, [c, g] = canvas(N, N), rnd = dice(5);
  g.fillStyle = "#5c5c5c"; g.fillRect(0, 0, N, N); g.lineCap = "round";
  for (let i = 0; i < 15000; i++) {
    const x = rnd() * N, y = rnd() * N, a = rnd() * 6.3, l = 5 + rnd() * 13, v = 60 + rnd() * 170;
    g.strokeStyle = `rgba(${v},${v},${v},.75)`; g.lineWidth = 0.8 + rnd() * 1.3;
    for (const ox of [0, x > N - 20 ? -N : N]) for (const oy of [0, y > N - 20 ? -N : N]) { g.beginPath(); g.moveTo(x + ox, y + oy); g.lineTo(x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l); g.stroke(); }
  }
  return canvasTexture(c, false, 1);
}

function Pitch() {
  const material = useMemo(() => {
    const blades = bladeTexture(), bump = blades.clone(); bump.repeat.set(70, 48);
    const m = new THREE.MeshStandardMaterial({ map: pitchTexture(), bumpMap: bump, bumpScale: 2.2, roughness: 0.82, envMapIntensity: 0.35 });
    m.onBeforeCompile = (s) => {
      s.uniforms.blades = { value: blades };
      s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D blades;")
        .replace("#include <map_fragment>", `#include <map_fragment>
          vec2 turf = vMapUv * vec2(1.45, 1.0);
          float near = texture2D(blades, turf * 47.0).r, far = texture2D(blades, turf * 9.0 + 0.37).r;
          diffuseColor.rgb *= 0.32 + 0.8 * near + 0.4 * far;`);
    };
    return m;
  }, []);
  return (
    <mesh rotation-x={-Math.PI / 2} receiveShadow raycast={() => null} material={material}>
      <planeGeometry args={[HALF_L * 2 + APRON * 2 * M, HALF_W * 2 + APRON * 2 * M]} />
    </mesh>
  );
}

/** A rounded rectangle around the pitch, pushed out by d. */
const oval = (t: number, d: number): [number, number] => {
  const p = (v: number) => Math.sign(v) * Math.abs(v) ** 0.42;
  return [p(Math.cos(t)) * (HALF_L + 24 + d), p(Math.sin(t)) * (HALF_W + 22 + d)];
};
/** Points spread evenly along the oval, with the way each one faces. */
function around(d: number, step: number) {
  const N = 900, pts = Array.from({ length: N + 1 }, (_, i) => oval((i / N) * Math.PI * 2, d)), out: { x: number; z: number; turn: number }[] = [];
  let left = 0;
  for (let i = 1; i <= N; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i], len = Math.hypot(bx - ax, bz - az);
    for (; left <= len; left += step) out.push({ x: ax + ((bx - ax) * left) / len, z: az + ((bz - az) * left) / len, turn: Math.atan2(-(bz - az), bx - ax) });
    left -= len;
  }
  return out;
}
/** A band swept round the oval through (out, up) points. Normals point at the pitch. */
function sweep(profile: [number, number][], tile = 1) {
  const N = 220, pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let r = 1; r < profile.length; r++) {
    const base = pos.length / 3;
    let run = 0, last = oval(0, 0);
    for (let i = 0; i <= N; i++) {
      const t = (i / N) * Math.PI * 2, here = oval(t, 0);
      run += Math.hypot(here[0] - last[0], here[1] - last[1]); last = here;
      for (const [k, [d, y]] of [profile[r - 1], profile[r]].entries()) { const [x, z] = oval(t, d); pos.push(x, y, z); uv.push(run / tile, k); }
      if (i) { const b = base + i * 2; idx.push(b - 2, b, b - 1, b, b + 1, b - 1); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

const ROW = 1.75, STEP = 1.05; // a row's depth and rise in the lower tier
const LOWER = Array.from({ length: 20 }, (_, i) => ({ d: 5 + i * ROW, y: 5 + i * STEP }));
const UPPER = Array.from({ length: 22 }, (_, i) => ({ d: 43 + i * ROW, y: 35 + i * STEP * 1.5 }));
const stairs = (rows: { d: number; y: number }[]) => rows.flatMap(({ d, y }, i): [number, number][] => { const up = (rows[1].y - rows[0].y); return [[d, y - (i ? 0 : up)], [d, y], [d + ROW, y]]; });

/** Eight people on one sheet. Alpha marks the shirt, which takes the colour. */
function peopleTexture() {
  const W = 64, H = 96, [c, g] = canvas(W * 8, H), rnd = dice(21), skins = ["#e8b893", "#c98f63", "#8a5a3a", "#5d3b27", "#f0c9a8", "#a9744c", "#dba57c", "#73482e"], hair = ["#241a14", "#120d0a", "#5a3a20", "#a8864f", "#3a3a3e", "#17110d"];
  for (let i = 0; i < 8; i++) {
    const x = i * W + W / 2, up = i === 3;
    g.fillStyle = "#ffffff"; g.beginPath(); g.roundRect(x - 19, 38, 38, 58, 11); g.fill(); // shirt
    g.strokeStyle = "#ffffff"; g.lineWidth = 11; g.lineCap = "round";
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(x + s * 15, 46); g.lineTo(x + s * 24, up ? 24 : 66); if (up) g.lineTo(x + s * 20, 8); g.stroke(); }
    g.fillStyle = skins[i]; g.fillRect(x - 5, 30, 10, 11);
    if (up) for (const s of [-1, 1]) { g.beginPath(); g.arc(x + s * 20, 7, 5.5, 0, 7); g.fill(); }
    g.beginPath(); g.ellipse(x, 23, 10.5, 13, 0, 0, 7); g.fill();
    g.fillStyle = hair[(rnd() * hair.length) | 0]; g.beginPath(); g.ellipse(x, 17, 11.5, 9.5, 0, Math.PI, 0); g.fill();
  }
  return canvasTexture(c);
}

function Crowd({ density }: { density: number }) {
  const { mesh, people } = useMemo(() => {
    const rnd = dice(7), tones = ["#a33a36", "#c9ccd0", "#2c4275", "#20242e", "#b39a52", "#5c6472", "#2f5c48", "#a8a69e", "#5e2a31", "#48689a", "#343945", "#7f8794", "#262c3a", "#4a5262"].map((h) => new THREE.Color(h));
    const seats = [...LOWER, ...UPPER].flatMap(({ d, y }) => around(d + 0.75, 1.42 / density).map((p) => ({ ...p, y }))).filter(() => rnd() > 0.07);
    const material = new THREE.MeshLambertMaterial({ map: peopleTexture(), alphaTest: 0.5 });
    material.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute float who; varying float vShade; varying vec2 vLocal;")
        .replace("#include <uv_vertex>", "#include <uv_vertex>\nvMapUv = vec2((uv.x + who) / 8.0, uv.y); vLocal = uv;");
      // The shirt is painted white on the sheet: whatever has no hue of its own takes the colour, soft edges included.
      s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vLocal;")
        .replace("#include <color_fragment>", "vec3 tone = sampledDiffuseColor.rgb;\nfloat cloth = 1.0 - smoothstep(0.02, 0.09, max(tone.r, max(tone.g, tone.b)) - min(tone.r, min(tone.g, tone.b)));\ndiffuseColor.rgb *= mix(vec3(1.0), vColor.rgb, cloth) * (0.12 + 0.36 * vLocal.y);");
    };
    const geometry = new THREE.PlaneGeometry(1.5, 2.25).translate(0, 0.95, 0), mesh = new THREE.InstancedMesh(geometry, material, seats.length), o = new THREE.Object3D(), c = new THREE.Color();
    const who = new Float32Array(seats.length);
    seats.forEach((s, i) => {
      o.position.set(s.x, s.y + rnd() * 0.25, s.z); o.rotation.y = s.turn + (rnd() - 0.5) * 0.5; o.scale.setScalar(0.92 + rnd() * 0.16); o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix); mesh.setColorAt(i, c.copy(tones[(rnd() * tones.length) | 0]).multiplyScalar((0.6 + rnd() * 0.5) * (s.y > 34 ? 0.72 : 1))); who[i] = (rnd() * 8) | 0;
    });
    geometry.setAttribute("who", new THREE.InstancedBufferAttribute(who, 1));
    mesh.frustumCulled = false; mesh.raycast = () => {};
    return { mesh, people: seats };
  }, [density]);
  useEffect(() => () => { mesh.geometry.dispose(); mesh.dispose(); }, [mesh]);

  // Phone cameras going off in the stands.
  const flashes = useRef<THREE.InstancedMesh>(null), state = useMemo(() => Array.from({ length: 26 }, () => ({ at: 0, life: Math.random() * 6 })), []), o = useMemo(() => new THREE.Object3D(), []);
  useFrame(({ camera }, dt) => {
    if (!flashes.current || reducedMotion.matches) return;
    state.forEach((f, i) => {
      if ((f.life -= dt) < 0) { f.life = 1.5 + Math.random() * 7; f.at = (Math.random() * people.length) | 0; }
      const p = people[f.at]; o.position.set(p.x, p.y + 1.6, p.z); o.quaternion.copy(camera.quaternion); o.scale.setScalar(f.life < 0.12 ? 1.6 : 0); o.updateMatrix(); flashes.current!.setMatrixAt(i, o.matrix);
    });
    flashes.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <primitive object={mesh} />
      {!reducedMotion.matches && <instancedMesh ref={flashes} args={[undefined, undefined, 26]} frustumCulled={false} raycast={() => null}><circleGeometry args={[0.45, 10]} /><meshBasicMaterial color={[7, 7.4, 8]} /></instancedMesh>}
    </>
  );
}

/** LED boards along the touchline. Our own name only, no brands. */
function Boards() {
  const map = useMemo(() => {
    const [c, g] = canvas(4096, 96);
    const words = [["FOOTBALL ATLAS", "#0c3b26", "#f3f6ef"], ["FROM FIFA TO YOUR CLUB", "#f3f6ef", "#10151f"], ["ONE GAME, 211 COUNTRIES", "#c9252b", "#ffffff"], ["FOOTBALL ATLAS", "#10151f", "#ffd45e"]];
    g.textAlign = "center"; g.textBaseline = "middle"; g.font = '800 74px "Sofia Sans Extra Condensed Variable", sans-serif';
    words.forEach(([t, bg, fg], i) => { g.fillStyle = bg; g.fillRect(i * 1024, 0, 1024, 96); g.fillStyle = fg; g.fillText(t, i * 1024 + 512, 52); });
    const t = canvasTexture(c, true, 1);
    return t;
  }, []);
  useFrame((_, dt) => { if (!reducedMotion.matches) map.offset.x += dt * 0.012; });
  const sides: [number, number, number, number][] = [[0, -(HALF_W + 14), 0, HALF_L * 2 + 14], [HALF_L + 15, 0, -Math.PI / 2, HALF_W * 2 + 14], [0, HALF_W + 14, Math.PI, HALF_L * 2 + 14], [-(HALF_L + 15), 0, Math.PI / 2, HALF_W * 2 + 14]];
  return <>{sides.map(([x, z, turn, len]) => <Board key={turn} x={x} z={z} turn={turn} len={len} map={map} />)}</>;
}
function Board({ x, z, turn, len, map }: { x: number; z: number; turn: number; len: number; map: THREE.Texture }) {
  const geometry = useMemo(() => { const g = new THREE.PlaneGeometry(len, 4.2), uv = g.getAttribute("uv"); for (let i = 0; i < uv.count; i++) uv.setX(i, (uv.getX(i) * len) / 178); return g; }, [len]);
  return <mesh geometry={geometry} position={[x, 2.1, z]} rotation-y={turn} raycast={() => null}><meshBasicMaterial map={map} color={[1.25, 1.25, 1.25]} /></mesh>;
}

function goalGeometry() {
  const r = 0.16 * M / 2, w = 7.32 * M, h = 2.44 * M, d = 2.2 * M, post = (x: number) => new THREE.CylinderGeometry(r, r, h, 12).translate(0, h / 2, x);
  return { frame: mergeGeometries([post(-w / 2), post(w / 2), new THREE.CylinderGeometry(r, r, w + r * 2, 12).rotateX(Math.PI / 2).translate(0, h, 0)])!, w, h, d };
}
function Goals() {
  const { frame, w, h, d } = useMemo(goalGeometry, []);
  const net = useMemo(() => {
    const [c, g] = canvas(64, 64);
    g.strokeStyle = "rgba(245,248,250,.95)"; g.lineWidth = 5; g.strokeRect(0, 0, 64, 64);
    return canvasTexture(c, true, 1);
  }, []);
  const cloth = useMemo(() => {
    const plane = (a: number, b: number) => { const g = new THREE.PlaneGeometry(a, b), uv = g.getAttribute("uv"); for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * a / 0.55, uv.getY(i) * b / 0.55); return g; };
    return mergeGeometries([plane(w, Math.hypot(h, d * 0.45)).rotateX(-0.36).rotateY(-Math.PI / 2).translate(d * 0.78, h / 2, 0), plane(w, d * 0.55).rotateX(-Math.PI / 2).rotateY(-Math.PI / 2).translate(d * 0.28, h, 0),
      plane(d, h).translate(d / 2, h / 2, w / 2), plane(d, h).translate(d / 2, h / 2, -w / 2)])!;
  }, [w, h, d]);
  return <>{[1, -1].map((s) => (
    <group key={s} position={[HALF_L * s, 0, 0]} rotation-y={s > 0 ? 0 : Math.PI}>
      <mesh geometry={frame} castShadow raycast={() => null}><meshStandardMaterial color="#ffffff" roughness={0.35} /></mesh>
      <mesh geometry={cloth} raycast={() => null}><meshStandardMaterial map={net} transparent side={THREE.DoubleSide} depthWrite={false} /></mesh>
    </group>
  ))}</>;
}

function glowTexture() {
  const [c, g] = canvas(128, 128), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(0.08, "rgba(240,246,255,.5)"); r.addColorStop(0.3, "rgba(205,222,255,.12)"); r.addColorStop(1, "rgba(180,205,255,0)");
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  return canvasTexture(c);
}

/** Steel roof with ribs, and long rows of lamps along its front edge. */
function Roof() {
  const parts = useMemo(() => {
    const under = sweep([[90, 78], [36, 88]]), edge = sweep([[36, 92], [36, 87]]);
    const ribs = around(62, 13).map((p) => paint(new THREE.BoxGeometry(0.7, 2.6, 56).rotateX(-0.19).translate(0, 81, 0).applyMatrix4(new THREE.Matrix4().makeRotationY(p.turn).setPosition(p.x, 0, p.z)), "#aab4c4"));
    const lamps = around(37, 3.4).filter((_, i) => i % 9 < 6);
    return { under, edge, ribs: mergeGeometries(ribs)!, lamps };
  }, []);
  const lampMesh = useMemo(() => {
    const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(2.7, 1.7), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 3.7, 4.2) }), parts.lamps.length * 2), o = new THREE.Object3D();
    parts.lamps.forEach((p, i) => [0, 1].forEach((k) => { o.position.set(p.x, 86 - k * 2.1, p.z); o.rotation.set(0, p.turn, 0); o.rotateX(0.5); o.updateMatrix(); m.setMatrixAt(i * 2 + k, o.matrix); }));
    m.frustumCulled = false; m.raycast = () => {};
    return m;
  }, [parts]);
  const glow = useMemo(glowTexture, []);
  return (
    <group>
      <mesh geometry={parts.under} raycast={() => null}><meshStandardMaterial color="#39435a" metalness={0.5} roughness={0.55} /></mesh>
      <mesh geometry={parts.edge} raycast={() => null}><meshStandardMaterial color="#1a2130" metalness={0.6} roughness={0.4} /></mesh>
      <mesh geometry={parts.ribs} raycast={() => null}><meshStandardMaterial vertexColors metalness={0.6} roughness={0.45} /></mesh>
      <primitive object={lampMesh} />
      {parts.lamps.filter((_, i) => i % 12 === 3).map((p, i) => (
        <sprite key={i} position={[p.x, 85, p.z]} scale={[34, 34, 1]} raycast={() => null}><spriteMaterial map={glow} blending={THREE.AdditiveBlending} depthWrite={false} opacity={LITE ? 0.3 : 0.13} fog={false} /></sprite>
      ))}
    </group>
  );
}

function Stands() {
  const { steps, walls, seats } = useMemo(() => {
    const [c, g] = canvas(64, 64); // a row of folded seats, repeated
    g.fillStyle = "#141a28"; g.fillRect(0, 0, 64, 64); g.fillStyle = "#27365c"; g.beginPath(); g.roundRect(7, 8, 50, 44, 9); g.fill(); g.fillStyle = "#1c2847"; g.fillRect(12, 32, 40, 14);
    return {
      steps: mergeGeometries([sweep(stairs(LOWER), 1.42), sweep(stairs(UPPER), 1.42)])!,
      walls: mergeGeometries([sweep([[2, 0], [2, 4.6], [5, 4.6]]), sweep([[40, 25.5], [40, 29.5], [38, 29.8], [38, 35], [43, 35]]), sweep([[82, 70], [82, 92]])])!, seats: canvasTexture(c, true, 1),
    };
  }, []);
  return (
    <>
      <mesh geometry={steps} raycast={() => null}><meshStandardMaterial map={seats} roughness={0.8} /></mesh>
      <mesh geometry={walls} raycast={() => null}><meshStandardMaterial color="#5a6474" roughness={0.75} /></mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={-0.15} receiveShadow raycast={() => null}><planeGeometry args={[620, 520]} /><meshStandardMaterial color="#23282f" roughness={0.9} /></mesh>
    </>
  );
}

/** Cuts the stand on the camera's side; Scene moves it. Only the bowl uses it: cutting per pixel is slow on built-in graphics. */
export const NEAR_SIDE = new THREE.Plane(new THREE.Vector3(0, 0, -1), 1e4);

export function Stadium({ density }: { density: number }) {
  const bowl = useRef<THREE.Group>(null);
  useLayoutEffect(() => bowl.current!.traverse((o) => {
    const m = (o as THREE.Mesh).material;
    if (m) for (const one of [m].flat()) one.clippingPlanes = [NEAR_SIDE];
  }), [density]);
  return <><Pitch /><Goals /><group ref={bowl}><Stands /><Crowd density={density} /><Boards /><Roof /></group></>;
}

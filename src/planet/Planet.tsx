// The whole game on one planet: a real Earth (NASA), a beam of light on every country and club, and one camera that flies between them.
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Mark } from "../marks";
import type { PlacedNode } from "../nav";
import type { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { glowPass } from "../scene/glow";
import { LITE, reducedMotion as still } from "../scene/quality";
import { graph, openMuseum, select, useAtlas } from "../store";
import type { Confed, Id } from "../types";
import photos from "../../data/photos.json";
import { GROUNDS } from "../grounds";
import { Pass, type Play } from "./Pass";
import { above, apart, BOXES, boxAt, championOf, CONTINENT, into, nearLon, PLAYERS, routeOf, viewAt, type Spot, type View } from "./views";

export const GLOW: Record<Confed, string> = { uefa: "#5b9bff", conmebol: "#ffd034", concacaf: "#ff6a4d", caf: "#35d07a", afc: "#c77dff", ofc: "#38dff0" };
const R = 10, FOV = 32, rad = Math.PI / 180;
const at = ([lon, lat]: Spot, r = R, out = new THREE.Vector3()) => { const p = (90 - lat) * rad, t = (lon + 180) * rad; return out.set(-r * Math.sin(p) * Math.cos(t), r * Math.cos(p), r * Math.sin(p) * Math.sin(t)); };

/* ---------- every point on the planet ---------- */
const POINTS = graph.nodes.filter((n) => n.at), taken = new Set<string>();
/** Two clubs can share one ground: the second beam stands just beside the first. */
const SPOT = new Map<Id, Spot>(POINTS.map((n) => { let [x, y] = n.at!; while (taken.has(`${x.toFixed(3)},${y.toFixed(3)}`)) x += 0.03; taken.add(`${x.toFixed(3)},${y.toFixed(3)}`); return [n.id, [x, y]]; }));
const colourOf = (n: PlacedNode) => {
  if (n.kind === "association") return new THREE.Color(GLOW[n.confederation]);
  const c = new THREE.Color(n.kind === "club" ? n.colours?.value[0] ?? "#ffffff" : "#ffffff"), h = { h: 0, s: 0, l: 0 }; c.getHSL(h);
  return h.l < 0.42 ? c.setHSL(h.h, h.s < 0.08 ? h.s : Math.max(0.55, h.s), 0.5) : c; // a beam of light cannot be navy or black
};
const crowd = new Map(POINTS.map((n) => [n.id, Math.min(...POINTS.filter((m) => m !== n && m.kind === n.kind).map((m) => apart(m.at!, n.at!)))]));
/** Which names win when there is no room for all: the ten countries told in depth, then those with space around them; for clubs, the most titles. */
const weight = (n: PlacedNode) => (n.kind === "association" ? (n.depth === "full" ? 100 : 0) + crowd.get(n.id)! : n.kind === "club" ? n.titles?.value ?? 0 : 0);

/* ---------- the Earth ---------- */
const VERT = `varying vec2 vUv; varying vec3 vN; varying vec3 vP; void main() { vUv = uv; vN = normalize(normal); vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const END = `\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n`; // on lines of their own, or they are not filled in
const EARTH = `uniform sampler2D day, night, dayBox, nightBox; uniform vec4 box; uniform vec3 sun; uniform float amb, li, boxOn, on; varying vec2 vUv; varying vec3 vN, vP;
void main() { vec3 N = normalize(vN), V = normalize(cameraPosition - vP); float lit = smoothstep(-.12, .55, dot(N, sun));
  vec3 d = texture2D(day, vUv).rgb; float n = texture2D(night, vUv).r;
  vec2 b = (vUv - box.xy) / box.zw, e = smoothstep(0., .06, min(b, 1. - b)); float k = e.x * e.y * boxOn; vec2 c0 = clamp(b, 0., 1.);
  d = mix(d, textureGrad(dayBox, c0, dFdx(vUv) / box.zw, dFdy(vUv) / box.zw).rgb, k); n = mix(n, textureGrad(nightBox, c0, dFdx(vUv) / box.zw, dFdy(vUv) / box.zw).r, k);
  float sea = smoothstep(.02, .12, d.b - max(d.r, d.g) * .92), g = dot(d, vec3(.3, .55, .15));
  vec3 base = mix(mix(vec3(g), d, .62) * vec3(1.05, 1.02, 1.), vec3(.006, .024, .062), sea), c = base * (amb * vec3(.55, .75, 1.25) + lit * vec3(.8, .72, .64));
  c += pow(max(0., dot(reflect(-sun, N), V)), 34.) * sea * lit * vec3(1., .8, .5) * .4;
  float l = max(0., pow(n, 2.2) - .035); c += pow(l, 1.15) * vec3(1., .66, .3) * li * (1. - lit * .92);
  float f = pow(1. - max(0., dot(N, V)), 3.2); c += f * mix(vec3(.05, .13, .4), vec3(.25, .55, 1.2), lit);
  gl_FragColor = vec4(c * on, 1.); ${END} }`;
const AIR = `uniform vec3 sun; varying vec3 vN, vP; void main() { vec3 V = normalize(cameraPosition - vP); float d = -dot(normalize(vN), V), a = pow(clamp(d / .26, 0., 1.), 2.6), l = smoothstep(-.5, .8, dot(normalize(vN), sun)); gl_FragColor = vec4(mix(vec3(.05, .12, .5), vec3(.35, .62, 1.25), l) * a * (.35 + l), 1.); ${END} }`;
const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); blank.needsUpdate = true;
const cache = new Map<string, Promise<THREE.Texture>>();
const sheet = (file: string) => {
  if (!cache.has(file)) cache.set(file, (async () => {
    const r = await fetch(`${import.meta.env.BASE_URL}earth/${file}.webp`); if (!r.ok) throw new Error(`${file}: ${r.status}`);
    const t = new THREE.Texture(await createImageBitmap(await r.blob(), { imageOrientation: "flipY", colorSpaceConversion: "none" })); t.flipY = false; t.anisotropy = 8;
    if (file.startsWith("night")) t.format = THREE.RedFormat; /* brightness only: a quarter of the memory */ else t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true; return t;
  })());
  return cache.get(file)!;
};
const SMALL = innerWidth < 720 || matchMedia("(pointer: coarse)").matches;

/* ---------- the camera: springs that can be sent somewhere else at any moment ---------- */
const eye = { lon: 14, lat: 10, far: Math.log(40), back: 0, aim: 0, ox: 0, oy: 0 }, speed: Record<keyof typeof eye, number> = { lon: 0, lat: 0, far: 0, back: 0, aim: 0, ox: 0, oy: 0 };
/** What the visitor adds by dragging and scrolling, on top of the place they are at. */
const hand = { lon: 0, lat: 0, zoom: 1, held: false, over: false };
const spring = (k: keyof typeof eye, goal: number, dt: number, time: number) => {
  if (still.matches) { eye[k] = goal; speed[k] = 0; return; }
  const w = 2 / time, x = w * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x), d = eye[k] - goal, t = (speed[k] + w * d) * dt; speed[k] = (speed[k] - w * t) * e; eye[k] = goal + (d + t) * e;
};

const BEAM = `attribute vec3 tone; attribute vec3 size; uniform float dist; varying float vY; varying vec3 vC; varying vec2 vQ; void main() { vY = position.y; vQ = position.xz; vC = tone * size.z; vec3 p = position * vec3(size.y * dist + .0012, size.x * dist, size.y * dist + .0012); gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(p, 1.); }`;
const POOL = BEAM.replace("size.y * dist + .0012, size.x * dist, size.y * dist + .0012", "(size.y * dist + .0012) * 9., 0., (size.y * dist + .0012) * 9.");
const glowing = (vertexShader: string, body: string, extra = {}) => new THREE.ShaderMaterial({ uniforms: { dist: { value: 1 }, time: { value: 0 }, ...extra }, vertexShader, fragmentShader: `varying float vY; varying vec3 vC; varying vec2 vQ; varying vec2 vUv; uniform float time; void main() { ${body} ${END} }`, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });

const LABEL = new Map<string, { w: number; h: number; on: boolean }>();
const tip = new THREE.Vector3(), towards = new THREE.Vector3();

const panelAt = new THREE.Vector2(), ballAt = new THREE.Vector3(), corner = new THREE.Vector3();
function Scene({ view, place, labels, card, star: figure, play, landing, asleep }: { play: Play; landing: React.RefObject<HTMLElement | null>; asleep: boolean; view: View; place: Id | null; labels: React.RefObject<HTMLElement | null>; card: boolean; star: boolean }) {
  const { gl, scene, camera, size } = useThree(), cam = camera as THREE.PerspectiveCamera, tall = size.width / size.height < 0.8;
  const earth = useMemo(() => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: EARTH, uniforms: { day: { value: blank }, night: { value: blank }, dayBox: { value: blank }, nightBox: { value: blank }, box: { value: new THREE.Vector4(0, 0, 1, 1) }, boxOn: { value: 0 }, sun: { value: new THREE.Vector3(1, 0, 0) }, amb: { value: 0.1 }, li: { value: 5 }, on: { value: 0 } } }), []);
  const air = useMemo(() => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: AIR, uniforms: { sun: earth.uniforms.sun }, side: THREE.BackSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), []);
  const stars = useMemo(() => { const v = new THREE.Vector3(), p: number[] = []; for (let i = 0; i < 2200; i++) p.push(...v.randomDirection().multiplyScalar(150)); return new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); }, []);
  const parts = useMemo(() => {
    const n = POINTS.length, sizes = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3), tone = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3), up = new THREE.Vector3(0, 1, 0);
    const beam = new THREE.CylinderGeometry(0.55, 1, 1, 8, 1, true).translate(0, 0.5, 0), pool = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    const meshes = [new THREE.InstancedMesh(beam, glowing(BEAM, "float a = pow(clamp(1. - vY, 0., 1.), 1.6) * (.75 + .5 * smoothstep(.25, 0., vY)); gl_FragColor = vec4(vC * a * 2.4, 1.);"), n), new THREE.InstancedMesh(pool, glowing(POOL, "float r = length(vQ), a = pow(max(0., 1. - r), 3.) * 1.1 + smoothstep(.06, 0., abs(r - .5)) * .16; gl_FragColor = vec4(vC * a, 1.);"), n)];
    POINTS.forEach((p, i) => { const v = at(SPOT.get(p.id)!, R + 0.0006), m = new THREE.Matrix4().compose(v, new THREE.Quaternion().setFromUnitVectors(up, v.clone().normalize()), new THREE.Vector3(1, 1, 1)); for (const k of meshes) k.setMatrixAt(i, m); colourOf(p).toArray(tone.array as Float32Array, i * 3); });
    for (const k of meshes) { k.geometry.setAttribute("size", sizes); k.geometry.setAttribute("tone", tone); k.frustumCulled = false; k.raycast = () => {}; }
    return { meshes, sizes };
  }, []);
  const glow = useMemo(() => {
    if (LITE) return null; // built-in graphics go without the glow pass
    const c = glowPass(gl, scene, cam, 0.5, 0.45, 0.7); return { c, b: c.passes[1] as UnrealBloomPass };
  }, []);
  useEffect(() => { glow?.c.setPixelRatio(gl.getPixelRatio()); glow?.c.setSize(size.width, size.height); LABEL.clear(); }, [size, glow]);
  useEffect(() => { document.fonts.ready.then(() => LABEL.clear()); return () => { glow?.c.dispose(); }; }, []);

  // The Earth arrives small at once and sharp a moment later.
  useEffect(() => { let live = true; const put = (k: "day" | "night", f: string) => sheet(f).then((t) => { if (live) { gl.initTexture(t); earth.uniforms[k].value = t; } });
    Promise.all([put("day", "day-small"), put("night", "night-small")]).then(() => { earth.userData.ready = true; if (!SMALL && gl.capabilities.maxTextureSize >= 8192) return Promise.all([put("day", "day"), put("night", "night")]); }).catch((e) => console.warn("The Earth did not load.", e)); return () => { live = false; }; }, []);
  const box = view.dist < 7 ? boxAt(view.aim) : null, boxNow = useRef<string | null>(null);
  useEffect(() => { if (!box) return; let live = true;
    Promise.all([sheet(`${box}-day`), sheet(`${box}-night`)]).then(async ([d, n]) => { for (const t of [d, n]) { await new Promise(requestAnimationFrame); gl.initTexture(t); } /* one per frame, so the flight does not stutter */ if (!live) return; const [w, s, dw, dh] = BOXES[box], u = earth.uniforms; if (boxNow.current !== box) u.boxOn.value = 0; u.dayBox.value = d; u.nightBox.value = n; u.box.value.set((w + 180) / 360, (s + 90) / 180, dw / 360, dh / 180); boxNow.current = box; }, (e) => console.warn("A closer map did not load.", e));
    return () => { live = false; }; }, [box]);

  useEffect(() => { const t = setTimeout(() => { for (const f of ["europe-day", "europe-night"]) void sheet(f).catch(() => {}); const flags = new Image(); flags.src = `${import.meta.env.BASE_URL}flags-small.webp`; void flags.decode().catch(() => {}); }, 4000); return () => clearTimeout(t); }, []); // most journeys go to Europe: have its closer map ready
  const touched = useRef(9), spot = useMemo(() => (id: Id, high: number) => at(SPOT.get(id)!, R + high), []); // seconds since the visitor last held the planet
  const rank = useMemo(() => new Map(view.lit.map((n, i) => [n.id, i])), [view]);
  useMemo(() => { // opened by a link: start above the place, not on the other side of the world
    if (!place) return; Object.assign(eye, { lon: view.aim[0] - 12, lat: view.aim[1] * 0.8, far: Math.log(Math.max(9, view.dist * 1.8)), back: view.back, aim: view.back ? R : 0 });
  }, []);
  useEffect(() => { hand.lon = hand.lat = 0; hand.zoom = 1; LABEL.clear(); }, [view]);
  const arcs = useMemo(() => {
    const material = new THREE.ShaderMaterial({ uniforms: { time: { value: 0 } }, vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      fragmentShader: `uniform float time; varying vec2 vUv; void main() { float grown = smoothstep(vUv.x - .02, vUv.x, time * .9 - .5), p = fract(vUv.x - time * .22), a = .3 + 1.5 * smoothstep(.86, 1., p); gl_FragColor = vec4(vec3(1., .82, .5) * a * grown, 1.); ${END} }` });
    const group = new THREE.Group();
    for (const [a, b] of view.links) { const p = at(SPOT.get(a.id)!, R + 0.001), q = at(SPOT.get(b.id)!, R + 0.001), chord = p.distanceTo(q); if (chord < 1e-3) continue; group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(p, p.clone().add(q).normalize().multiplyScalar(R + chord * 0.55), q), 48, view.dist * 0.0011, 5), material)); }
    return { group, material };
  }, [view]);
  useEffect(() => () => { arcs.group.children.forEach((m) => (m as THREE.Mesh).geometry.dispose()); arcs.material.dispose(); }, [arcs]);

  useFrame((_, step) => {
    const dt = Math.min(step, 0.05), u = earth.uniforms, home = view.kind === "world" || (view.kind === "clubs" && view.back === 0), hovered = useAtlas.getState().hovered;
    touched.current = hand.held ? 0 : touched.current + dt;
    if (view.kind === "world" && play.stops.length && ballAt.lengthSq() && touched.current > 5) { // the planet turns after the ball
      const lon = Math.atan2(ballAt.z, -ballAt.x) / rad - 180, lat = Math.asin(ballAt.y / ballAt.length()) / rad, k = still.matches ? 1 : Math.min(1, dt * 2.6);
      hand.lon += (nearLon(lon, view.aim[0] + hand.lon) - view.aim[0] - hand.lon) * k; hand.lat += ((lat - view.aim[1]) * 0.6 - hand.lat) * k;
    } else if (home && !hand.held && !hand.over && !still.matches) hand.lon += dt * 1.4;
    // Far to go: rise first, then come down on the new place.
    const goal: Spot = [nearLon(view.aim[0], eye.lon - hand.lon) + hand.lon, Math.max(-72, Math.min(72, view.aim[1] + hand.lat))], left = apart([eye.lon, eye.lat], goal), dist = view.dist * hand.zoom * (figure && !home && !tall ? 1.18 : 1) * (tall ? (home ? 2.1 : view.kind === "countries" ? 1.8 : 1.5) : 1);
    const T = 0.62; spring("lon", goal[0], dt, hand.held ? 0.12 : T); spring("lat", goal[1], dt, hand.held ? 0.12 : T);
    spring("far", Math.log(Math.max(dist, Math.min(17, left * 0.26))), dt, T); spring("back", view.back, dt, T); spring("aim", home ? 0 : R, dt, T);
    spring("ox", tall ? 0 : card ? -0.14 : figure ? -0.03 : home ? 0.19 : 0.13, dt, T); spring("oy", tall ? (card ? -0.24 : -0.17) : home ? 0 : -0.04, dt, T);
    const d = Math.exp(eye.far), near = Math.min(1, Math.max(0, 1 - eye.far / Math.log(23.5)));
    at([eye.lon, eye.lat - eye.back], R + d, cam.position); cam.up.set(0, 1, 0); cam.lookAt(at([eye.lon, eye.lat], eye.aim, tip)); cam.near = Math.min(0.5, d * 0.05);
    cam.setViewOffset(size.width, size.height, -eye.ox * size.width, -eye.oy * size.height, size.width, size.height); cam.updateMatrixWorld();
    at([eye.lon - 100, 14 + eye.lat * 0.2], 1, u.sun.value); u.amb.value = 0.12 + 0.24 * near; u.li.value = 6 - 3.7 * near;
    if (earth.userData.ready) u.on.value = still.matches ? 1 : Math.min(1, u.on.value + dt * 1.6);
    u.boxOn.value += ((box && box === boxNow.current ? 1 : 0) - u.boxOn.value) * Math.min(1, dt * 4);

    const s = parts.sizes.array as Float32Array, k = still.matches ? 1 : Math.min(1, dt * 5), far = view.kind === "world" || view.kind === "countries";
    POINTS.forEach((n, i) => {
      const r = rank.get(n.id), lit = r !== undefined, star = r === 0 && (view.kind === "club" || (n.id === place)), hot = hovered === n.id || (view.kind === "world" && !!hovered && n.parent === hovered);
      const h = lit ? (view.kind === "world" ? 0.036 : view.kind === "countries" ? 0.055 : home ? 0.04 : 0.09) * (star ? 1.7 : 1) * (hot ? 1.35 : 1) : n.kind === "association" && far ? 0.018 : 0, w = lit ? (far ? 0.0015 : 0.0019) * (star ? 1.5 : 1) : 0.0009, a = lit ? (hot || star ? 1.7 : 1) : h ? 0.35 : 0;
      s[i * 3] += (h - s[i * 3]) * k; s[i * 3 + 1] += (w - s[i * 3 + 1]) * k; s[i * 3 + 2] += (a - s[i * 3 + 2]) * k;
    });
    parts.sizes.needsUpdate = true; for (const m of parts.meshes) (m.material as THREE.ShaderMaterial).uniforms.dist.value = d;
    arcs.material.uniforms.time.value = still.matches ? 2 : arcs.material.uniforms.time.value + dt;

    // What the receiver has to show stands above the ball.
    const panel = landing.current; if (panel && view.kind === "world") panelAt.set(panel.offsetLeft, panel.offsetTop); else if (panel) {
      corner.copy(ballAt).project(cam); const w = panel.offsetWidth, h = panel.offsetHeight, left = tall ? 20 : size.width * 0.36;
      const x = Math.min(size.width - w / 2 - 24, Math.max(left + w / 2, ((corner.x + 1) * size.width) / 2)), ball = ((1 - corner.y) * size.height) / 2, gap = size.height * (tall ? 0.045 : 0.075), under = ball - gap - h < (tall ? 104 : 80), y = under ? ball + gap + h : ball - gap; panel.dataset.under = under ? "1" : "0"; panel.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`; panelAt.set(x - w / 2, y - h);
    }

    // The names stand at the tips of the beams. Where two would overlap, the more important one stays.
    const root = labels.current; if (root) {
      const used: [number, number, number, number][] = panel?.dataset.on === "1" ? [[panelAt.x, panelAt.y, panelAt.x + panel.offsetWidth, panelAt.y + panel.offsetHeight]] : [], items = [...root.children] as HTMLElement[], horizon = (R * R) / (R + d);
      const list = items.map((e, i) => { const id = e.dataset.id!, seen = LABEL.get(id); return { e, i, id, first: hovered === id || e === document.activeElement ? 2 : seen?.on ? 1 : 0 }; });
      const main = list.filter((l) => l.first === 2), rest = list.filter((l) => l.first < 2);
      for (const { e, id, first } of [...main, ...rest]) {
        let m = LABEL.get(id); if (!m) LABEL.set(id, (m = { w: e.offsetWidth, h: e.offsetHeight, on: false }));
        const c = CONTINENT[id.replace("conf:", "") as Confed], spot = c ? c.at : SPOT.get(id)!, high = c ? 0.02 : s[POINTS_AT.get(id)! * 3];
        at(spot, R + high * d, tip); const front = at(spot, 1, towards).dot(cam.position) * R / (R + d) > horizon * (c ? 1.18 : 1.01); tip.project(cam);
        const x = ((tip.x + 1) * size.width) / 2, y = ((1 - tip.y) * size.height) / 2, pad = first ? 2 : 7, b: [number, number, number, number] = [x - m.w / 2 - pad, y - m.h - pad, x + m.w / 2 + pad, y + pad];
        const fits = front && x - m.w / 2 > 6 && x + m.w / 2 < size.width - 6 && y - m.h > (tall ? 104 : 78) && y < size.height * (tall ? 0.62 : 0.985) && !used.some((o) => o[0] < b[2] && o[2] > b[0] && o[1] < b[3] && o[3] > b[1]) && !(card && !tall && b[2] > size.width - 440) && (first === 2 || (card || !blocked(b, size, tall, home || figure)) && !(figure && !card && !tall && b[2] > size.width * 0.72));
        const on = fits || first === 2; if (on) used.push(b); if (on !== m.on || !e.dataset.on) { m.on = on; e.dataset.on = on ? "1" : "0"; }
        e.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
      }
    }
    if (glow) { glow.b.strength = 0.6 - 0.32 * near; glow.b.threshold = 0.62 + 0.14 * near; glow.c.render(dt); }
  }, glow ? 1 : 0);

  return <>
    <mesh material={earth} raycast={() => null}><sphereGeometry args={[R, SMALL ? 160 : 256, SMALL ? 120 : 192]} /></mesh>
    <mesh material={air} raycast={() => null}><sphereGeometry args={[R * 1.035, 96, 64]} /></mesh>
    <points geometry={stars} raycast={() => null}><pointsMaterial size={0.28} color="#9db4e8" transparent opacity={0.55} depthWrite={false} /></points>
    {parts.meshes.map((m, i) => <primitive key={i} object={m} />)}
    <primitive object={arcs.group} />
    {play.stops.length > 0 && !card && <Pass key={place ?? "world"} play={play} spot={spot} size={view.dist * (view.kind === "world" ? 0.034 : 0.028)} card={landing} where={ballAt} />}
    <Hands view={view} place={place} kick={play.kick} photo={asleep} />
  </>;
}
const POINTS_AT = new Map(POINTS.map((n, i) => [n.id, i]));
/** The words at the lower left keep their corner free of names. */
const blocked = (b: number[], size: { width: number; height: number }, tall: boolean, home: boolean) => !tall && b[0] < size.width * (home ? 0.4 : 0.34) && b[3] > size.height * 0.46;

/** Dragging turns the planet, the wheel or two fingers zoom, and zooming on goes in or out one level. */
function Hands({ view, place, kick, photo }: { view: View; place: Id | null; kick: () => void; photo: boolean /* the club's ground fills the screen */ }) {
  const { gl, camera, size } = useThree(), now = useRef({ view, place, kick, photo }); now.current = { view, place, kick, photo };
  useEffect(() => {
    const el = gl.domElement.closest<HTMLElement>(".journey")!, fingers = new Map<number, { x: number; y: number }>(); let moved = 0, spread = 0, spent = false, quiet = 0, run = 0;
    const nearest = (x: number, y: number, within: number) => {
      const horizon = (R * R) / camera.position.length(); let best: PlacedNode | null = null, least = within;
      for (const n of now.current.view.lit) { at(SPOT.get(n.id)!, 1, towards); if (towards.dot(camera.position) * R / camera.position.length() < horizon) continue; at(SPOT.get(n.id)!, R, tip).project(camera); const d = Math.hypot(((tip.x + 1) * size.width) / 2 - x, ((1 - tip.y) * size.height) / 2 - y); if (d < least) { least = d; best = n; } }
      return best;
    };
    const canvas = (e: Event) => (e.target as Element).tagName === "CANVAS" || (e.target as Element).classList.contains("journey");
    const zoom = (by: number, x: number, y: number) => {
      if (spent) return; const { view: v, place: p } = now.current;
      const low = v.kind === "clubs" ? 0.3 : v.kind === "club" ? 0.6 : 0.55;
      hand.zoom *= Math.exp(by);
      if (hand.zoom > 1.32) { hand.zoom = 1.32; if (p) { spent = true; select(above(graph, p)); } }
      else if (hand.zoom < low) { hand.zoom = low; const n = v.kind === "club" ? null : nearest(x, y, size.width); if (n && n.id !== p) { spent = true; select(into(p, n, graph)); } }
      if (!p) hand.zoom = Math.min(1.05, hand.zoom);
    };
    const wheel = (e: WheelEvent) => { if ((e.target as Element).closest(".card, .credits[open]")) return; if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && (e.target as Element).closest(".clubs")) return; e.preventDefault();
      const by = e.deltaY * (e.deltaMode ? 0.03 : 0.0013), { place: p, photo: here, kick: pass } = now.current; run += by;
      if (here && p) { if (!spent && Math.abs(run) > 0.1) { spent = true; if (run > 0) openMuseum(p); else select(above(graph, p)); } } // from a club's ground, scrolling on leads into the museum
      else if (!p && run > 0.1) { if (!spent) { spent = true; pass(); } } // on the world it passes the ball
      else zoom(by, e.clientX, e.clientY);
      clearTimeout(quiet); quiet = window.setTimeout(() => { spent = false; run = 0; }, 220); };
    const hover = (id: Id | null) => { if (useAtlas.getState().hovered !== id) useAtlas.setState({ hovered: id }); el.style.cursor = id ? "pointer" : ""; };
    const down = (e: PointerEvent) => { if (!canvas(e) || e.button) return; fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); el.setPointerCapture(e.pointerId); hand.held = true; if (fingers.size === 1) moved = 0; else moved = 99; spread = 0; spent = false; };
    const move = (e: PointerEvent) => {
      const f = fingers.get(e.pointerId);
      if (!f) { if (e.pointerType !== "mouse") return; hand.over = canvas(e) ? !!nearest(e.clientX, e.clientY, 60) : !!(e.target as Element).closest(".names"); if (canvas(e)) { const n = nearest(e.clientX, e.clientY, 30); hover(n ? into(now.current.place, n, graph) : null); } return; }
      const dx = e.clientX - f.x, dy = e.clientY - f.y; f.x = e.clientX; f.y = e.clientY;
      if (fingers.size > 1) { const [a, b] = [...fingers.values()], s = Math.hypot(a.x - b.x, a.y - b.y); if (spread) zoom(Math.log(spread / s) * 1.3, (a.x + b.x) / 2, (a.y + b.y) / 2); spread = s; return; }
      moved += Math.abs(dx) + Math.abs(dy); if (moved < 6) return;
      const { view: v } = now.current, turn = (Math.exp(eye.far) * 3.28) / size.height, room = v.kind === "world" || v.back === 0 ? Infinity : v.dist * 2.6;
      hand.lon = Math.max(-room, Math.min(room, hand.lon - dx * turn / Math.max(0.35, Math.cos(eye.lat * rad)))); hand.lat = Math.max(-Math.min(room, 62), Math.min(Math.min(room, 62), hand.lat + dy * turn));
    };
    const up = (e: PointerEvent) => { if (!fingers.delete(e.pointerId)) return; spread = 0; if (fingers.size) return; hand.held = false; if (moved < 6 && e.type === "pointerup") { const n = nearest(e.clientX, e.clientY, now.current.view.kind === "world" ? 70 : 34); if (n && n.id !== now.current.place) { hover(null); select(into(now.current.place, n, graph)); } } };
    const key = (e: KeyboardEvent) => { if ((e.target as Element).closest("input, .card, .credits, .clubs")) return; const v = now.current.view, by = v.kind === "world" ? 14 : v.dist * 0.5, d = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] } as Record<string, number[]>)[e.key]; if (d) { e.preventDefault(); hand.lon += d[0] * by; hand.lat = Math.max(-60, Math.min(60, hand.lat + d[1] * by)); } else if (e.key === "+" || e.key === "=") zoom(-0.25, size.width / 2, size.height / 2); else if (e.key === "-") zoom(0.25, 0, 0); else return; spent = false; };
    el.addEventListener("wheel", wheel, { passive: false }); el.addEventListener("pointerdown", down); el.addEventListener("pointermove", move); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up); addEventListener("keydown", key);
    return () => { clearTimeout(quiet); hand.held = hand.over = false; el.style.cursor = ""; el.removeEventListener("wheel", wheel); el.removeEventListener("pointerdown", down); el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up); removeEventListener("keydown", key); };
  }, [size]);
  return null;
}

/** The names on the planet are real buttons, so a keyboard or a screen reader can use them; reaching one by keyboard turns the planet to it. */
function Names({ view, place, box }: { view: View; place: Id | null; box: React.RefObject<HTMLElement | null> }) {
  const world = view.kind === "world", list = useMemo(() => (world ? [] : view.lit.map((n, i) => [i === 0 && n.id === place ? 1e6 : weight(n), n] as const).sort((a, b) => b[0] - a[0]).map((x) => x[1])), [view]);
  const face = (spot: Spot) => (e: React.FocusEvent) => { if (!e.currentTarget.matches(":focus-visible")) return; hand.lon = nearLon(spot[0], view.aim[0]) - view.aim[0]; hand.lat = spot[1] - view.aim[1]; };
  const point = (id: Id) => ({ onPointerEnter: () => useAtlas.setState({ hovered: id }), onPointerLeave: () => useAtlas.setState({ hovered: null }) });
  return (
    <nav className={`names ${view.kind}`} ref={box} aria-label={world ? "Continents" : view.kind === "countries" ? "Countries on the map" : "Clubs on the map"}>
      {world ? (Object.keys(CONTINENT) as Confed[]).map((c) => <button key={c} data-id={`conf:${c}`} style={{ "--c": GLOW[c] } as React.CSSProperties} onFocus={face(CONTINENT[c].at)} {...point(`conf:${c}`)} onClick={() => select(`conf:${c}`)}>{CONTINENT[c].name}</button>)
        : list.map((n) => <button key={n.id} data-id={n.id} className={n.id === place ? "here" : undefined} aria-current={n.id === place ? "page" : undefined} style={{ "--c": `#${colourOf(n).getHexString()}` } as React.CSSProperties} onFocus={face(SPOT.get(n.id)!)} {...point(n.id)} onClick={() => select(n.id)}><Mark node={n} logos={false} />{n.name}</button>)}
    </nav>
  );
}

const FIGURE = new Map(PLAYERS), base = import.meta.env.BASE_URL, words = (n: number, one: string, many: string) => `${n.toLocaleString("en-GB")} ${n === 1 ? one : many}`;
/** Whoever has the ball: on the world a player, elsewhere a club's ground with the shortest possible overview. */
function Receiver({ id, world, box, hold }: { id: Id; world: boolean; box: React.RefObject<HTMLButtonElement | null>; hold: (on: boolean) => void }) {
  const n = graph.byId.get(id)!, stay = { onPointerEnter: () => hold(true), onPointerLeave: () => hold(false), onFocus: () => hold(true), onBlur: () => hold(false) };
  if (world) {
    const file = FIGURE.get(id)!, name = photos.find((p) => p.id === file)!.shows.split(",")[0];
    return <button ref={box} className="receiver person" onClick={() => select(id)} {...stay}><img src={`${base}photos/${file}.webp`} alt="" draggable={false} /><span><b>{name}</b><Mark node={n} logos={false} />{n.name}</span></button>;
  }
  const champion = n.kind === "association" ? championOf(graph, id) : undefined, club = champion?.club ?? n, ground = GROUNDS[club.id]; if (club.kind !== "club" || !ground) return null;
  const facts = champion ? [`${champion.league.name} champions: ${club.name}`] : [club.titles?.value ? words(club.titles.value, "league title", "league titles") : null, club.founded && `since ${club.founded.value}`, club.stadium?.value.capacity && words(club.stadium.value.capacity, "seat", "seats")].filter(Boolean);
  return <button ref={box} className="receiver ground-card" style={{ "--c": `#${colourOf(club).getHexString()}` } as React.CSSProperties} onClick={() => select(id)} {...stay}><img src={`${base}photos/grounds/${ground.file}.webp`} alt="" draggable={false} /><span><b>{n.name}</b>{facts.join(", ")}</span></button>;
}

export function Planet({ place, card, star, asleep }: { place: Id | null; card: boolean; star: boolean /* a person or trophy stands on the right */; asleep: boolean /* fully covered by a photograph */ }) {
  const view = useMemo(() => viewAt(graph, place), [place]), names = useRef<HTMLElement>(null), landing = useRef<HTMLButtonElement>(null), world = view.kind === "world";
  const stops = useMemo(() => (world && place ? [] : routeOf(graph, view, (id) => !!GROUNDS[id])), [view]), [turn, setTurn] = useState<{ view: View; at: number; from: number | null }>({ view, at: 0, from: null }), [hold, setHold] = useState(false), { at, from } = turn.view === view ? turn : { at: 0, from: null };
  useEffect(() => setHold(false), [view, at]);
  const play: Play = { stops, at, from, hold, kick: () => setTurn({ view, from: at, at: (at + 1) % Math.max(1, stops.length) }) };
  return <>
    <Canvas frameloop={asleep ? "never" : "always"} dpr={[1, LITE ? 1.5 : 2]} camera={{ fov: FOV, near: 0.05, far: 400, position: [0, 0, 40] }} gl={{ antialias: LITE, powerPreference: "high-performance" }} aria-hidden="true"><color attach="background" args={["#02040b"]} /><Scene view={view} place={place} labels={names} card={card} star={star} play={play} landing={landing} asleep={asleep} /></Canvas>
    <Names view={view} place={place} box={names} />
    {!card && !asleep && view.kind !== "club" && stops[at] && <Receiver key={stops[at]} id={stops[at]} world={world} box={landing} hold={setHold} />}
  </>;
}

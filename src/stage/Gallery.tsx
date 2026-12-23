// A club's museum as a building to walk through: drag to look, click the floor to go there, click a thing to see it close.
import { Environment, Lightformer } from "@react-three/drei";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { ink } from "../club";
import { GLORY, GROUNDS } from "../grounds";
import { cups, type Cup, type Stop } from "../museum";
import { useBall } from "../scene/ball";
import { cupGeometry } from "../scene/cup";
import { glowPass } from "../scene/glow";
import { LITE, reducedMotion as still } from "../scene/quality";
import { graph, openMuseum } from "../store";
import { cutout, label, lightOf, tidy } from "./Hall";
import { DOOR, HIGH, inside, LINTEL, planOf, roomAt, WIDE, wayTo, type Bay, type Plan } from "./plan";
import { font } from "./World";

const EYE = 1.65, LAMPS = 12, WARM = "vec3(1., .87, .7)";
const coloursOf = (id: string) => { const n = graph.byId.get(id); return (n?.kind === "club" && n.colours?.value) || ["#3a4250", "#c9ced6"]; };
const nameOf = (id: string) => graph.byId.get(id)?.name ?? id;
const photoOf = (id: string) => (GROUNDS[id] ? `grounds/${GROUNDS[id]!.file}` : undefined);
/** The walls wear the club's colour, deep enough to let the exhibits shine. */
const paint = (id: string) => { const c = new THREE.Color(coloursOf(id)[0]), l = { h: 0, s: 0, l: 0 }; c.getHSL(l); return c.setHSL(l.h, Math.min(0.72, l.s), THREE.MathUtils.clamp(l.l * 0.42, 0.07, 0.36)); };

/* ---------- pictures ---------- */
const made = new Map<string, Promise<THREE.Texture>>();
const keep = (key: string, make: () => Promise<HTMLCanvasElement>) => { if (!made.has(key)) made.set(key, make().then((c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; })); return made.get(key)!; };
const image = async (file: string) => { const i = new Image(); i.src = `${import.meta.env.BASE_URL}${file}.webp`; await i.decode(); return i; };
const photo = (file: string, ratio: number) => keep(`photo ${file} ${ratio}`, async () => { const i = await image(`photos/${file}`), c = document.createElement("canvas"); c.width = Math.min(1400, Math.round(i.width)); c.height = Math.round(c.width / ratio); const s = Math.max(c.width / i.width, c.height / i.height); c.getContext("2d")!.drawImage(i, (c.width - i.width * s) / 2, (c.height - i.height * s) / 2, i.width * s, i.height * s); return c; });
/** A knitted fan scarf in the club's colours. With two clubs it is the half-and-half scarf sold at a derby. */
const scarf = (ids: string[], text: string) => keep(`scarf ${ids} ${text}`, async () => {
  document.fonts.add(await font.load()); const c = document.createElement("canvas"), g = c.getContext("2d")!, W = (c.width = 1600), H = (c.height = 330), end = 60;
  ids.forEach((id, k) => { const [a, b = ink(a) === "#FFFFFF" ? "#ffffff" : "#1a1d26"] = coloursOf(id), w = W / ids.length, x = k * w; g.fillStyle = a; g.fillRect(x, 0, w, H); g.fillStyle = b; for (const s of [0, 1]) if (ids.length === 1 || s === k) for (let i = 0; i < 3; i++) g.fillRect(s ? W - end - 60 - i * 62 : end + 28 + i * 62, 0, 32, H); });
  const size = (n: number) => { g.font = `850 ${n}px "Archivo Wide"`; g.letterSpacing = `${n * -0.03}px`; }; g.textAlign = "center"; g.textBaseline = "middle"; const words = ids.length > 1 ? ids.map(nameOf) : [text];
  words.forEach((t, k) => { const room = ids.length > 1 ? W / 2 - 300 : W - 560; size(190); const w = g.measureText(t).width; size(Math.min(190, (190 * room) / w)); g.fillStyle = ink(coloursOf(ids[k])[0]); g.fillText(t, ids.length > 1 ? W * (k ? 0.68 : 0.32) - (k ? 0 : 0) : W / 2, H / 2 + 8); });
  g.globalAlpha = 0.13; g.lineWidth = 2; for (let x = 0; x < W; x += 9) { g.strokeStyle = x % 18 ? "#000" : "#fff"; g.beginPath(); for (let y = 0; y <= H; y += 8) g.lineTo(x + (y % 16 ? 4 : 0), y); g.stroke(); } g.globalAlpha = 1; // the stitches
  g.globalCompositeOperation = "destination-out"; for (const s of [0, W - end]) for (let y = 0; y < H; y += 11) g.fillRect(s, y + 6, end, 5); return c; // the fringe
});

/* ---------- light: every surface works out for itself how the lamps fall on it, so there are many lamps and no cost ---------- */
type Lamp = { from: THREE.Vector3; to: THREE.Vector3; power: number };
const surface = (lamps: Lamp[], body: string, uniforms: Record<string, THREE.IUniform> = {}, transparent = false) => new THREE.ShaderMaterial({
  transparent, depthWrite: !transparent,
  uniforms: { lamp: { value: Array.from({ length: LAMPS }, (_, i) => { const l = lamps[i]; return l ? new THREE.Vector4(l.from.x, l.from.y, l.from.z, l.power) : new THREE.Vector4(); }) }, aim: { value: Array.from({ length: LAMPS }, (_, i) => (lamps[i] ? lamps[i].to.clone().sub(lamps[i].from).normalize() : new THREE.Vector3(0, -1, 0))) }, ...uniforms },
  vertexShader: "varying vec3 p; varying vec3 n; varying vec3 seen; void main() { p = position; n = normal; vec4 w = modelMatrix * vec4(position, 1.); seen = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }",
  fragmentShader: `uniform vec4 lamp[${LAMPS}]; uniform vec3 aim[${LAMPS}]; varying vec3 p; varying vec3 n; varying vec3 seen;
    float hash(vec2 v) { return fract(sin(dot(v, vec2(12.99, 78.23))) * 43758.5); }
    float grain(vec2 v) { vec2 i = floor(v), f = fract(v); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
    vec3 light() { vec3 e = vec3(.13, .135, .16) + vec3(.1) * max(0., n.y) + vec3(.05) * (p.y / ${HIGH.toFixed(1)}); for (int i = 0; i < ${LAMPS}; i++) { if (lamp[i].w <= 0.) continue; vec3 l = lamp[i].xyz - p; float d = length(l); l /= d; e += ${WARM} * lamp[i].w * smoothstep(.72, .97, dot(-l, aim[i])) * (.25 + .75 * max(0., dot(n, l))) / (.6 + d * d * .09); } return e; }
    ${uniforms.skin ? "uniform vec3 skin; uniform vec3 band;" : ""} ${uniforms.wood ? "uniform sampler2D wood;" : ""}
    void main() { ${body}
      #include <colorspace_fragment>
    }`,
});
const slab = (x: number, y: number, z: number, w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

const Mirror = createContext(false);
/** A flat picture. In the floor's mirror it is drawn solid, so the floor can lie over it. */
function Pic({ map, w, h, at, frame, round = false, bright = 1 }: { map: () => Promise<THREE.Texture>; w?: number; h: number; at: [number, number, number]; frame?: THREE.Color; round?: boolean; bright?: number }) {
  const gl = useThree((s) => s.gl), below = useContext(Mirror), [t, setT] = useState<THREE.Texture>();
  useEffect(() => { let live = true; map().then((t) => { if (live) { gl.initTexture(t); setT(t); } }, (e) => console.warn("An exhibit did not load.", e)); return () => { live = false; }; }, []);
  if (!t) return null; const i = t.image as HTMLCanvasElement, wide = w ?? (h * i.width) / i.height, b = 0.07;
  return <group position={at}>
    {frame && <><mesh position-z={-0.035}><boxGeometry args={[wide + b * 2, h + b * 2, 0.06]} /><meshBasicMaterial color="#0b0b0e" /></mesh><mesh position-z={-0.05}><planeGeometry args={[wide + b * 2 + 0.06, h + b * 2 + 0.06]} /><meshBasicMaterial color={frame} toneMapped={false} /></mesh></>}
    <mesh rotation-y={round ? 0 : 0}><planeGeometry args={[wide, h]} /><meshBasicMaterial map={t} color={new THREE.Color().setScalar(bright)} transparent={!frame && !below} alphaTest={below ? 0.5 : 0.02} toneMapped={false} side={THREE.DoubleSide} /></mesh>
  </group>;
}
const Words = ({ lines, h, at }: { lines: [string, number][]; h: number; at: [number, number, number] }) => useContext(Mirror) ? null : <Pic map={() => label(lines)} h={h} at={at} />;
const SCARF = (() => { const g = new THREE.PlaneGeometry(1, 0.206, 60, 4), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setZ(i, 0.012 + Math.sin(x * 21) * 0.006 + Math.sin(x * 9 + 1) * 0.008); p.setY(i, p.getY(i) - Math.cos(x * Math.PI) * 0.016); } return g; })();
function Scarf({ ids, text, w, at }: { ids: string[]; text: string; w: number; at: [number, number, number] }) {
  const [t, setT] = useState<THREE.Texture>(); useEffect(() => { let live = true; scarf(ids, text).then((t) => live && setT(t), () => {}); return () => { live = false; }; }, []);
  return t ? <mesh geometry={SCARF} position={at} scale={w}><meshBasicMaterial map={t} alphaTest={0.5} side={THREE.DoubleSide} toneMapped={false} color="#e9e4dc" /></mesh> : null;
}

/* ---------- trophies ---------- */
const CUP = cupGeometry(), NECK = 1.99;
export interface Held { name: string; note: string; metal: string; photo?: string; ball?: boolean }
const Metal = ({ colour }: { colour: string }) => <meshStandardMaterial color={colour} metalness={1} roughness={0.2} envMapIntensity={1.15} side={THREE.DoubleSide} />;
interface Hands { take: (c: Held) => void; held: Held | null; visit: (bay: number) => void; hover: (on: boolean) => void }
const Touch = createContext<Hands>(null!);
/** What a visitor can do with a thing: point at it, and click it. Nothing in the mirror can be touched. */
const touch = (hands: Hands, below: boolean, act: () => void) => below ? {} : { onClick: (e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); if (e.delta < 7) act(); }, onPointerOver: (e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); hands.hover(true); }, onPointerOut: () => hands.hover(false) };
function Shelf({ list, from, gap }: { list: Cup[]; from: number; gap: number }) {
  const hands = useContext(Touch), below = useContext(Mirror), tall = Math.min(1.15, gap * 1.15);
  return <>{list.map((c, i) => <group key={c.name} position={[from + i * gap, 0, 0.55]}>
    <mesh position-y={0.42}><boxGeometry args={[gap * 0.62, 0.84, 0.5]} /><meshStandardMaterial color="#15161b" roughness={0.45} metalness={0.2} /></mesh>
    {!(hands.held?.name === c.name && hands.held.note === c.note) && <group {...touch(hands, below, () => hands.take(c))}>{c.photo ? <Pic map={() => cutout(c.photo!)} h={tall} at={[0, 0.84 + tall / 2, 0]} /> : <mesh geometry={CUP} position-y={0.84 + tall / 2} scale={tall / NECK} rotation-y={0.35}><Metal colour={c.metal} /></mesh>}</group>}
    <Words lines={[[c.name, 84], ...(c.note ? [[c.note, 66] as [string, number]] : [])]} h={gap * 0.2} at={[0, 0.5, 0.262]} />
  </group>)}</>;
}

/** The kind of ball the first clubs played with: the same scanned ball in its unwashed brown leather. */
function OldBall({ r }: { r: number }) {
  const ball = useBall(), [skin, setSkin] = useState<THREE.Texture>();
  useEffect(() => { let live = true; keep("old leather", async () => { const i = await image("ball/old"), c = document.createElement("canvas"); c.width = i.width; c.height = i.height; c.getContext("2d")!.drawImage(i, 0, 0); return c; }).then((t) => { t.flipY = false; t.needsUpdate = true; if (live) setSkin(t); }, () => {}); return () => { live = false; }; }, []);
  if (!ball || !skin) return null; return <mesh geometry={ball.geometry} scale={r} rotation={[0.4, 0.7, 0]}><meshStandardMaterial map={skin} normalMap={ball.material.normalMap} roughness={0.7} /></mesh>;
}

/* ---------- what hangs in a bay; x runs along the wall, z comes out of it ---------- */
function Exhibit({ bay, index, stops, club }: { bay: Bay; index: number; stops: Stop[]; club: string }) {
  const hands = useContext(Touch), below = useContext(Mirror), stop = stops[bay.stops[0]], e = stop.exhibit, light = lightOf(club), near = touch(hands, below, () => hands.visit(index));
  const title = <Words lines={[[stop.title, 104]]} h={1.05} at={[-1.5, 1.32, 0.02]} />;
  switch (e.kind) {
    case "shirt": { const first = bay.stops[0] === 0, old: Held = { name: "An old leather ball", note: "For most of football's life a ball was brown leather, stitched by hand, and heavy when wet.", metal: "", ball: true }; return <>
      <group {...near}><Scarf ids={[club]} text={first && e.year ? e.year : nameOf(club)} w={5} at={[0, 2.62, 0.03]} />{!first && <Words lines={[[stop.title, 104]]} h={1.35} at={[0, 1.3, 0.02]} />}</group>
      {first && <group position-z={0.7}><mesh position-y={0.42}><boxGeometry args={[0.8, 0.84, 0.6]} /><meshStandardMaterial color="#15161b" roughness={0.45} metalness={0.2} /></mesh>{!hands.held?.ball && <group position-y={1.13} {...touch(hands, below, () => hands.take(old))}><OldBall r={0.29} /></group>}<Words lines={[["An old leather ball", 90]]} h={0.2} at={[0, 0.52, 0.31]} /></group>}
    </>; }
    case "cups": { const list = cups(e.cups), old = stop.photo ? GLORY[stop.photo] : undefined, gap = Math.min(1.25, 3.3 / Math.max(1, list.length)); return <>
      <group {...near}>{old ? <><Pic map={() => photo(old.file, 1.5)} w={4.05} h={2.7} at={[-1.5, 2.02, 0.08]} frame={light} /><Words lines={[[e.year, 120], [old.shows, 46]]} h={0.92} at={[-1.5, 0.98, 0.1]} /></> : <><Scarf ids={[club]} text={e.year} w={4.3} at={[-1.5, 2.55, 0.03]} />{title}</>}</group>
      <Shelf list={list} from={0.9 + gap / 2 + (list.length === 1 ? 0.6 : 0)} gap={gap} />
    </>; }
    case "duel": { const known = !!graph.byId.get(e.other), theirs = lightOf(e.other), file = photoOf(e.other), most = e.wins ? Math.max(...e.wins, e.draws ?? 0) : 1; return <>
      <group {...near} position-x={-1.45}>
        <mesh position={[0, 1.6, 0.012]}><planeGeometry args={[3.5, 3.2]} /><meshBasicMaterial color={theirs.clone().multiplyScalar(LITE || theirs.g > 0.8 ? 1 : 1.7)} toneMapped={false} /></mesh>
        <mesh position={[0, 1.56, 0.02]}><planeGeometry args={[3.34, 3.12]} /><meshBasicMaterial color={paint(e.other)} /></mesh>
        {file && <Pic map={() => photo(file, 3.34 / 3.12)} w={3.34} h={3.12} at={[0, 1.56, 0.03]} bright={0.85} />}
        <Words lines={[[nameOf(e.other), 120], ...(known ? [["walk in to their museum", 50] as [string, number]] : [])]} h={0.92} at={[0, 0.72, 0.06]} />
      </group>
      {e.wins ? [[club, e.wins[0], "wins"], ["", e.draws ?? 0, "draws"], [e.other, e.wins[1], "wins"]].map(([id, n, word], k) => { const h = 0.15 + (2.05 * +n) / most, c = id ? lightOf(String(id)) : new THREE.Color("#8b93a3"); return <group key={k} position={[1.15 + k * 0.98, 0, 0.35]}>
        <mesh position-y={h / 2}><boxGeometry args={[0.6, h, 0.36]} /><meshStandardMaterial color={c} emissive={c} emissiveIntensity={0.45} roughness={0.35} /></mesh>
        <Words lines={[[String(n), 150], [id ? nameOf(String(id)) : String(word), 52]]} h={0.52} at={[0, h + 0.3, 0.1]} /></group>; })
        : <Scarf ids={[club, e.other]} text="" w={3.3} at={[2.15, 2.3, 0.03]} />}
    </>; }
    case "shirts": { const cols = e.ids.length > 4 ? 3 : Math.min(2, e.ids.length), w = Math.min(e.ids.length === 1 ? 4.4 : 3.1, 6.6 / cols), rows = Math.ceil(e.ids.length / cols); return <>{e.ids.map((id, i) => { const file = photoOf(id), y = 1.95 + ((rows - 1) / 2 - Math.floor(i / cols)) * (w / 1.6 + 0.35); return <group key={id} position={[((i % cols) - (cols - 1) / 2) * (w + 0.3), y, 0]} {...touch(hands, below, () => openMuseum(id))}>
      {file ? <Pic map={() => photo(file, 1.6)} w={w} h={w / 1.6} at={[0, 0, 0.08]} frame={lightOf(id)} /> : <mesh position-z={0.03}><planeGeometry args={[w, w / 1.6]} /><meshBasicMaterial color={paint(id)} /></mesh>}
      <Words lines={[[nameOf(id), 120]]} h={w * 0.27} at={[0, -w * 0.24, 0.1]} /></group>; })}</>; }
    case "season": { const list = cups(e.names, true), gap = Math.min(1.7, 6.8 / list.length); return <><Words lines={[[stop.title, 104]]} h={1.4} at={[0, 2.62, 0.02]} /><Shelf list={list} from={-((list.length - 1) / 2) * gap} gap={gap} /></>; }
  }
}

/** One gold cup for every league title, on shelves either side of the way out. */
function Titles({ count, z }: { count: number; z: number }) {
  const hands = useContext(Touch), below = useContext(Mirror), ref = useRef<THREE.InstancedMesh>(null), side = (WIDE - DOOR) / 2, spots = useMemo(() => Array.from({ length: count }, (_, i) => { const row = Math.floor(i / 10), k = i % 10, left = k < 5; return new THREE.Vector3((left ? -1 : 1) * (DOOR / 2 + 0.62 + (left ? k : k - 5) * 0.86), 1.05 + row * 0.98, z + 0.36); }), [count, z]), rows = Math.ceil(count / 10);
  useEffect(() => { const m = new THREE.Matrix4(); spots.forEach((s, i) => ref.current!.setMatrixAt(i, m.compose(s, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.3 + (i % 3) * 0.2), new THREE.Vector3().setScalar(0.74 / NECK)))); ref.current!.instanceMatrix.needsUpdate = true; ref.current!.computeBoundingSphere(); }, [spots]);
  return <><instancedMesh ref={ref} args={[CUP, undefined, count]} {...touch(hands, below, () => hands.take({ name: "League title", note: count === 1 ? "The only one so far" : `One of ${count}`, metal: "#F0B838" }))}><Metal colour="#F0B838" /></instancedMesh>
    {[-1, 1].flatMap((s) => Array.from({ length: rows }, (_, r) => <mesh key={`${s}${r}`} position={[s * (DOOR / 2 + side / 2), 0.655 + r * 0.98, z + 0.3]}><boxGeometry args={[side - 0.3, 0.05, 0.5]} /><meshBasicMaterial color="#2a2018" /></mesh>))}
    {[-1, 1].flatMap((s) => Array.from({ length: rows }, (_, r) => <mesh key={`l${s}${r}`} position={[s * (DOOR / 2 + side / 2), 0.62 + r * 0.98, z + 0.555]}><planeGeometry args={[side - 0.3, 0.014]} /><meshBasicMaterial color={new THREE.Color("#ffd9a0").multiplyScalar(1.3)} toneMapped={false} /></mesh>))}</>;
}

/* ---------- a goal, a ball and a training dummy that will not stand still ---------- */
const GOAL = { x: 5.1, half: 2.5, high: 2.2, spot: -1.2 };
const NET = (() => { const v: number[] = [], { half, high } = GOAL; for (let i = 0; i <= 20; i++) { const z = -half + (i / 20) * half * 2; v.push(1.1, 0, z, 0.55, high, z); } for (let i = 0; i <= 9; i++) { const k = i / 9; v.push(1.1 - 0.55 * k, high * k, -half, 1.1 - 0.55 * k, high * k, half); for (const z of [-half, half]) v.push(0, high * k, z, 1.1 - 0.55 * k, high * k, z); } for (let i = 0; i <= 20; i++) { const z = -half + (i / 20) * half * 2; v.push(0, high, z, 0.55, high, z); } return new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); })();
const POSTS = (() => { const { half, high } = GOAL, r = 0.06; return mergeGeometries([...[-half, half].map((z) => new THREE.CylinderGeometry(r, r, high, 14).translate(0, high / 2, z)), new THREE.CylinderGeometry(r, r, half * 2 + r * 2, 14).rotateX(Math.PI / 2).translate(0, high, 0)])!; })();
const DUMMY = (() => { const s = new THREE.Shape(); s.moveTo(-0.34, 0); s.lineTo(-0.42, 1.35); s.quadraticCurveTo(-0.4, 1.52, -0.14, 1.56); s.absarc(0, 1.72, 0.17, Math.PI * 1.25, -Math.PI * 0.25, true); s.quadraticCurveTo(0.4, 1.52, 0.42, 1.35); s.lineTo(0.34, 0); return new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: false }).rotateY(-Math.PI / 2); })();
interface Shot { at: THREE.Vector3; v: THREE.Vector3; flying: number; done: boolean }
function Penalty({ club, z, shot, score, shoot }: { club: string; z: number; shot: React.RefObject<Shot>; score: [number, number]; shoot: (to: THREE.Vector3) => void }) {
  const hands = useContext(Touch), below = useContext(Mirror), ball = useBall(), dummy = useRef<THREE.Group>(null), file = photoOf(club), aim = touch(hands, below, () => {});
  useFrame(() => { if (ball) { ball.position.copy(shot.current.at); ball.scale.setScalar(0.13); ball.rotation.z = -shot.current.at.x * 4; ball.rotation.x = shot.current.at.z * 4; } if (dummy.current) dummy.current.position.z = z + (still.matches ? 0 : keeperAt()); });
  return <>
    {file && <group position={[WIDE / 2 - 0.05, 0, z]} rotation-y={-Math.PI / 2}><Pic map={() => photo(file, 9 / 4.3)} w={9} h={4.3} at={[0, 2.65, 0.08]} frame={lightOf(club)} /></group>}
    <group position={[GOAL.x, 0, z]}><mesh geometry={POSTS}><meshStandardMaterial color="#ffffff" roughness={0.35} emissive="#ffffff" emissiveIntensity={0.25} /></mesh><lineSegments geometry={NET}><lineBasicMaterial color="#ffffff" transparent={!below} opacity={below ? 1 : 0.42} /></lineSegments>
      {!below && <mesh position={[0, GOAL.high / 2, 0]} rotation-y={-Math.PI / 2} {...aim} onClick={(e) => { e.stopPropagation(); if (e.delta < 7) shoot(e.point.clone()); }}><planeGeometry args={[GOAL.half * 2, GOAL.high]} /><meshBasicMaterial transparent opacity={0} depthWrite={false} side={THREE.DoubleSide} /></mesh>}</group>
    <group ref={dummy} position={[GOAL.x - 0.35, 0, z]}><mesh geometry={DUMMY}><meshStandardMaterial color="#ffd21f" roughness={0.5} emissive="#ffb800" emissiveIntensity={0.2} /></mesh><group rotation-y={-Math.PI / 2} position={[-0.08, 1.02, 0]}><Pic map={() => keep("one", async () => { document.fonts.add(await font.load()); const c = document.createElement("canvas"), g = c.getContext("2d")!; c.width = c.height = 128; g.font = '850 120px "Archivo Wide"'; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#14161c"; g.fillText("1", 64, 70); return c; })} h={0.5} at={[0, 0, 0]} /></group></group>
    <mesh rotation-x={-Math.PI / 2} position={[GOAL.spot, 0.006, z]}><circleGeometry args={[0.11, 24]} /><meshBasicMaterial color="#fff" /></mesh>
    {ball && <group {...touch(hands, below, () => shoot(new THREE.Vector3(GOAL.x, 0.4 + Math.random() * 1.5, z + (Math.random() - 0.5) * 4.6)))}><primitive object={ball} /><mesh position={[GOAL.spot, 0.15, z]}><sphereGeometry args={[0.4, 8, 6]} /><meshBasicMaterial transparent opacity={0} depthWrite={false} /></mesh></group>}
    <group position={[GOAL.x - 0.1, 0, z]} rotation-y={-Math.PI / 2}><Words key={score.join()} lines={score[1] ? [[`${score[0]} of ${score[1]}`, 130], ["Shoot again", 56]] : [["Shoot", 130], ["Click the goal", 56]]} h={0.8} at={[0, 2.78, 0]} /></group>
  </>;
}
const keeperAt = () => Math.sin(performance.now() / 620) * 1.75;

/* ---------- the building ---------- */
const lampsFor = (p: Plan, r: number, titles: number): Lamp[] => {
  const h = p.halls[r], V = THREE.Vector3, list: Lamp[] = p.bays.filter((b) => b.room === r).flatMap((b) => [-1.7, 1.9].map((d) => ({ from: new V(b.side * (WIDE / 2 - 2.9), HIGH - 0.25, b.z + d), to: new V(b.side * WIDE / 2, 1.9, b.z + d), power: 2.5 })));
  if (r === 0) for (const d of [-2.6, 2.6]) list.push({ from: new V(2.6, HIGH - 0.25, (h.from + h.to) / 2 + d), to: new V(WIDE / 2 - 1, 1.2, (h.from + h.to) / 2 + d), power: 2.6 });
  if (h.room === "Glory days" && titles) for (const s of [-1, 1]) list.push({ from: new V(s * 4.4, HIGH - 0.25, h.to + 3.4), to: new V(s * 4.6, 2, h.to), power: 3 });
  return list.slice(0, LAMPS);
};
function Shell({ p, r, club, titles, sign }: { p: Plan; r: number; club: string; titles: number; sign: boolean }) {
  const below = useContext(Mirror), h = p.halls[r], deep = h.from - h.to, mid = (h.from + h.to) / 2, first = r === 0, last = r === p.halls.length - 1;
  const { walls, wall, fittings } = useMemo(() => {
    const side = (WIDE - DOOR) / 2, t = 0.16, end = (z: number, solid: boolean) => solid ? [slab(0, HIGH / 2, z, WIDE, HIGH, t)] : [-1, 1].map((s) => slab(s * (DOOR / 2 + side / 2), HIGH / 2, z, side, HIGH, t)).concat(slab(0, (HIGH + LINTEL) / 2, z, DOOR, HIGH - LINTEL, t));
    const lamps = lampsFor(p, r, titles);
    return {
      walls: mergeGeometries([...[-1, 1].map((s) => slab(s * (WIDE / 2 + t / 2), HIGH / 2, mid, t, HIGH, deep)), ...end(h.from - t / 2, first), ...end(h.to + t / 2, last)])!,
      wall: surface(lamps, "vec3 c = skin * (.9 + .16 * grain(p.xy * 3. + p.z * 3.) + .05 * grain((p.xy + p.z) * 40.)); c *= smoothstep(-.35, .5, p.y) * .5 + .5; vec3 e = light(); if (p.y > 3.86 && p.y < 4.1) c = band; if (p.y < .17) { c = vec3(.018); } gl_FragColor = vec4(c * e, 1.);", { skin: { value: paint(club) }, band: { value: new THREE.Color(coloursOf(club)[1] ?? "#e8e4da").multiplyScalar(0.75) } }),
      fittings: mergeGeometries(lamps.map((l) => new THREE.CylinderGeometry(0.075, 0.1, 0.3, 12).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), l.to.clone().sub(l.from).normalize())).translate(l.from.x, l.from.y - 0.05, l.from.z)))!,
    };
  }, []);
  useEffect(() => () => { walls.dispose(); wall.dispose(); fittings.dispose(); }, []);
  const next = last ? null : h.room === "Glory days" && titles ? `${titles} league ${titles === 1 ? "title" : "titles"}` : first ? nameOf(club) : p.halls[r + 1].room;
  return <>
    <mesh geometry={walls} material={wall} onClick={below ? undefined : (e) => e.stopPropagation()} onPointerMove={below ? undefined : (e) => e.stopPropagation()} />
    <mesh position={[0, HIGH, mid]} rotation-x={Math.PI / 2}><planeGeometry args={[WIDE, deep]} /><meshBasicMaterial color="#0d0e12" /></mesh>
    {[-1, 1].map((s) => <mesh key={s} position={[s * 2.5, HIGH - 0.02, mid]} rotation-x={Math.PI / 2}><planeGeometry args={[0.22, deep - 2]} /><meshBasicMaterial color={new THREE.Color("#fff0dc").multiplyScalar(LITE ? 1 : 1.25)} toneMapped={false} /></mesh>)}
    <mesh geometry={fittings}><meshBasicMaterial color="#050506" /></mesh>
    {next && sign && <Words lines={[[next, 170]]} h={1.75} at={[0, LINTEL + 0.62, h.to + 0.19]} />}
    {h.room === "Glory days" && titles > 0 && <Titles count={titles} z={h.to + 0.17} />}
  </>;
}
function Floor({ p, titles, walk, point }: { p: Plan; titles: number; walk: (at: THREE.Vector3) => void; point: (at: THREE.Vector3) => void }) {
  const [wood, setWood] = useState<THREE.Texture>();
  useEffect(() => { let live = true, mine: THREE.Texture | undefined; new THREE.TextureLoader().loadAsync(`${import.meta.env.BASE_URL}museum/parquet.webp`).then((t) => { mine = t; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (live) setWood(t); }, (e) => console.warn("The floor did not load.", e)); return () => { live = false; mine?.dispose(); }; }, []);
  const parts = useMemo(() => wood ? p.halls.map((h, r) => ({ g: new THREE.PlaneGeometry(WIDE, h.from - h.to).rotateX(-Math.PI / 2).translate(0, 0, (h.from + h.to) / 2), m: surface(lampsFor(p, r, titles), "vec3 c = texture2D(wood, p.xz * .42).rgb; c = pow(c, vec3(1.1)) * 1.35; float up = normalize(seen).y; vec3 e = light() + vec3(.36, .32, .27) * exp(-p.x * p.x * .06); gl_FragColor = vec4(c * e * .95, mix(.66, .93, smoothstep(0., .6, up)));", { wood: { value: wood } }, true) })) : [], [wood]);
  useEffect(() => () => { for (const x of parts) { x.g.dispose(); x.m.dispose(); } }, [parts]);
  return <>{parts.map((x, i) => <mesh key={i} geometry={x.g} material={x.m} renderOrder={-1} onClick={(e) => { e.stopPropagation(); if (e.delta < 7) walk(e.point); }} onPointerMove={(e) => { e.stopPropagation(); point(e.point); }} />)}</>;
}

export interface Doors { stops: Stop[]; step: number; calls: number /* asked again for the same stop */; club: string; onSee: (i: number | null) => void; onHold: (c: Held | null) => void }
function Scene({ stops, step, calls, club, onSee, onHold }: Doors) {
  const { gl, scene, camera, size } = useThree(), cam = camera as THREE.PerspectiveCamera, aspect = size.width / size.height, tall = aspect < 0.8, plan = useMemo(() => planOf(stops), [stops]);
  const node = graph.byId.get(club), titles = (node?.kind === "club" && node.titles?.value) || 0, goalZ = (plan.halls[0].from + plan.halls[0].to) / 2, tan = Math.tan(((tall ? 70 : 55) * Math.PI) / 360);
  /** Where to stand for a stop, and which way to face. */
  const stand = (i: number) => { const b = plan.bays[plan.bayOf[i]], far = Math.min(WIDE - 1, Math.max(7.2, (tall ? 4.3 : 3.75) / (tan * aspect))); return { x: b.side * (WIDE / 2 - far), z: b.z + b.side * 0.2, yaw: (-b.side * Math.PI) / 2 }; };
  const me = useRef({ x: 0, z: -0.8, yaw: 0, pitch: 0, wantYaw: 0, wantPitch: 0, way: [] as [number, number][], end: null as number | null, free: false, pace: 5, step: 0 }), keys = useRef(new Set<string>()), ring = useRef<THREE.Mesh>(null), tick = useRef(0), seen = useRef<number | null>(step);
  const [room, setRoom] = useState(() => (step ? plan.bays[plan.bayOf[step]].room : 0)), [ahead, setAhead] = useState(0), [held, setHeld] = useState<Held | null>(null), spin = useRef({ y: 0.4, x: 0, vy: 0.6 }), hand = useRef<THREE.Group>(null), grow = useRef(0), begun = useRef(false);
  const shot = useRef<Shot>({ at: new THREE.Vector3(GOAL.spot, 0.13, goalZ), v: new THREE.Vector3(), flying: 0, done: false }), [score, setScore] = useState<[number, number]>([0, 0]);
  useEffect(() => { const t = [setTimeout(() => setAhead(1), 500), setTimeout(() => setAhead(2), 1000)]; return () => t.forEach(clearTimeout); }, []);
  const glow = useMemo(() => (LITE ? null : glowPass(gl, scene, cam, 0.3, 0.55, 1)), []);
  useEffect(() => { cam.fov = tall ? 70 : 55; glow?.setPixelRatio(gl.getPixelRatio()); glow?.setSize(size.width, size.height); cam.setViewOffset(size.width, size.height, 0, size.height * (tall ? 0.13 : 0.1), size.width, size.height); }, [size, glow]);
  useEffect(() => () => { glow?.dispose(); tidy(); for (const t of made.values()) t.then((t) => t.dispose(), () => {}); made.clear(); document.body.style.cursor = ""; }, []);

  const go = (to: [number, number], end: number | null, free: boolean) => { const m = me.current, way = wayTo(plan, [m.x, m.z], to); let long = 0, [x, z] = [m.x, m.z]; for (const [a, b] of way) { long += Math.hypot(a - x, b - z); x = a; z = b; } Object.assign(m, { way, end, free, pace: Math.max(4.2, long / 1.9) }); };
  useEffect(() => { // the tour leads on
    const m = me.current, s = stand(step); seen.current = step; setHeld(null); onHold(null);
    if (!begun.current) { begun.current = true; if (step) Object.assign(m, { x: s.x, z: s.z, yaw: s.yaw, wantYaw: s.yaw }); return; }
    if (still.matches) Object.assign(m, { x: s.x, z: s.z, yaw: s.yaw, wantYaw: s.yaw, wantPitch: 0, way: [], end: null, free: false }); else go([s.x, s.z], s.yaw, false);
  }, [step, calls]);
  const take = (c: Held | null) => { if (c) { grow.current = 0; Object.assign(spin.current, { y: 0.4, x: 0.05, vy: 0.7 }); } setHeld(c); onHold(c); }, holding = useRef(held); holding.current = held;
  const hands: Hands = { take, held, hover: (on) => { gl.domElement.style.cursor = on ? "pointer" : ""; if (on && ring.current) ring.current.visible = false; }, visit: (i) => {
    const b = plan.bays[i], s = stand(b.stops[0]), m = me.current, e = stops[b.stops[0]].exhibit; if (Math.hypot(m.x - s.x, m.z - s.z) < 1.2 && e.kind === "duel" && graph.byId.get(e.other)) return openMuseum(e.other); // the second click walks through the door
    go([s.x, s.z], s.yaw, true); } };
  const shoot = (to: THREE.Vector3) => { const s = shot.current; if (s.flying) return; const T = 0.5; s.at.set(GOAL.spot, 0.13, goalZ); s.v.set((to.x - s.at.x) / T, (to.y - s.at.y + 4.9 * T * T) / T, (to.z - s.at.z) / T); s.flying = 1e-6; s.done = false; };

  useEffect(() => {
    const el = gl.domElement; let from: [number, number] | null = null;
    const down = (e: PointerEvent) => { if (!e.button) from = [e.clientX, e.clientY]; };
    const move = (e: PointerEvent) => { if (!from) return; const dx = e.clientX - from[0], dy = e.clientY - from[1]; from = [e.clientX, e.clientY]; if (holding.current) { spin.current.y += dx * 0.011; spin.current.x = THREE.MathUtils.clamp(spin.current.x + dy * 0.008, -0.9, 0.9); spin.current.vy = dx * 0.35; return; }
      const m = me.current; m.wantYaw += dx * 0.0032 * (tall ? 1.5 : 1); m.wantPitch = THREE.MathUtils.clamp(m.wantPitch + dy * 0.0026, -0.6, 0.6); m.free = true; m.end = null; };
    const up = () => { from = null; };
    const wheel = (e: WheelEvent) => { e.preventDefault(); if (holding.current) return take(null); const m = me.current, d = THREE.MathUtils.clamp(e.deltaY * (e.deltaMode ? 30 : 1), -160, 160) * 0.011, [x, z] = m.way.at(-1) ?? [m.x, m.z]; Object.assign(m, { way: [inside(plan, x - Math.sin(m.wantYaw) * d, z - Math.cos(m.wantYaw) * d)], end: null, free: true, pace: 5 }); };
    const key = (e: KeyboardEvent) => { if ((e.target as Element).closest("input")) return; const k = e.key.toLowerCase(); if (e.type === "keyup") keys.current.delete(k); else if ("wasd".includes(k) && k.length === 1 && !e.ctrlKey && !e.metaKey) keys.current.add(k); else if (k === "escape" && holding.current) { e.stopImmediatePropagation(); take(null); } }, blur = () => keys.current.clear();
    el.style.touchAction = "none"; el.addEventListener("pointerdown", down); addEventListener("pointermove", move); addEventListener("pointerup", up); addEventListener("pointercancel", up); el.addEventListener("wheel", wheel, { passive: false }); addEventListener("keydown", key, true); addEventListener("keyup", key, true); addEventListener("blur", blur);
    return () => { el.removeEventListener("pointerdown", down); removeEventListener("pointermove", move); removeEventListener("pointerup", up); removeEventListener("pointercancel", up); el.removeEventListener("wheel", wheel); removeEventListener("keydown", key, true); removeEventListener("keyup", key, true); removeEventListener("blur", blur); };
  }, [plan, tall]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05), m = me.current, k = keys.current, turn = (a: number, b: number) => a + ((((b - a) % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    if (k.size && !holding.current) { const f = +k.has("w") - +k.has("s"), r = +k.has("d") - +k.has("a"), sp = 4.4 * dt; [m.x, m.z] = inside(plan, m.x + (-Math.sin(m.yaw) * f + Math.cos(m.yaw) * r) * sp, m.z + (-Math.cos(m.yaw) * f - Math.sin(m.yaw) * r) * sp); m.way = []; m.end = null; m.free = true; }
    let moving = 0;
    if (m.way.length) {
      const [x, z] = m.way[0], dx = x - m.x, dz = z - m.z, d = Math.hypot(dx, dz), last = m.way.length === 1, v = (moving = Math.min(m.pace, last ? d * 3.4 + 0.05 : m.pace)), go = Math.min(d, v * dt);
      if (d > 1e-3) { m.x += (dx / d) * go; m.z += (dz / d) * go; }
      if (d < (last ? 0.02 : 0.7)) m.way.shift();
      if (m.end !== null) { m.wantPitch *= 1 - Math.min(1, dt * 3); m.wantYaw = turn(m.yaw, last && d < 3.4 ? m.end : d > 0.5 ? Math.atan2(-dx, -dz) : m.yaw); }
    } else if (m.end !== null) { m.wantYaw = turn(m.yaw, m.end); if (Math.abs(m.wantYaw - m.yaw) < 0.002) m.end = null; }
    const ease = Math.min(1, dt * (m.end === null ? 14 : 3.6)); m.yaw += (m.wantYaw - m.yaw) * ease; m.pitch += (m.wantPitch - m.pitch) * ease; m.step += moving * dt;
    cam.position.set(m.x, EYE + (still.matches ? 0 : Math.sin(m.step * 3.6) * 0.012 * Math.min(1, moving)), m.z); cam.rotation.set(m.pitch, m.yaw, 0, "YXZ");
    const now = roomAt(plan, m.z); if (now !== room) setRoom(now);

    if (m.free && tick.current++ % 12 === 0) { // whatever stands in front of a wandering visitor tells its story
      let best = -1, least = 9; plan.bays.forEach((b, i) => { const dx = b.side * WIDE / 2 - m.x, dz = b.z - m.z, d = Math.hypot(dx, dz), facing = (-Math.sin(m.yaw) * dx - Math.cos(m.yaw) * dz) / d; if (b.room === now && facing > 0.8 && d < least) { least = d; best = i; } });
      const i = best < 0 ? null : plan.bays[best].stops.includes(seen.current ?? -1) ? seen.current : plan.bays[best].stops[0]; if (i !== seen.current) { seen.current = i; onSee(i); }
    }
    const s = shot.current; if (s.flying) {
      s.flying += dt; for (let i = 0; i < 3; i++) { const h = dt / 3, was = s.at.x; s.v.y -= 9.8 * h; s.at.addScaledVector(s.v, h); if (s.at.y < 0.13) { s.at.y = 0.13; s.v.y = Math.abs(s.v.y) * 0.55; s.v.x *= 0.93; s.v.z *= 0.93; }
        const kx = GOAL.x - 0.35, kz = goalZ + (still.matches ? 0 : keeperAt()); if (!s.done && was < kx && s.at.x >= kx && Math.abs(s.at.z - kz) < 0.55 && s.at.y < 1.95) { s.done = true; s.at.x = kx - 0.05; s.v.x *= -0.4; s.v.z += (s.at.z - kz) * 6; setScore(([a, b]) => [a, b + 1]); }
        if (!s.done && was < GOAL.x && s.at.x >= GOAL.x) { s.done = true; const goal = Math.abs(s.at.z - goalZ) < GOAL.half && s.at.y < GOAL.high; setScore(([a, b]) => [a + +goal, b + 1]); }
        if (s.at.x > GOAL.x + 0.75) { s.at.x = GOAL.x + 0.75; s.v.x *= -0.08; s.v.z *= 0.3; } }
      if (s.flying > 1.9) { s.flying = 0; s.v.set(0, 0, 0); s.at.set(GOAL.spot, 0.13, goalZ); }
    }
    if (hand.current) { const g = (grow.current = still.matches ? 1 : Math.min(1, grow.current + dt * 3.2)), e = 1 - (1 - g) ** 3; hand.current.position.copy(cam.position); hand.current.quaternion.copy(cam.quaternion); const o = hand.current.children[1]; o.scale.setScalar(Math.max(0.001, e)); spin.current.vy += ((still.matches ? 0 : 0.5) - spin.current.vy) * Math.min(1, dt * 1.5); spin.current.y += spin.current.vy * dt; o.rotation.set(spin.current.x, held?.photo ? Math.sin(spin.current.y) * 0.5 : spin.current.y, 0); }
    glow?.render(dt);
  }, glow ? 1 : 0);

  const near = (r: number) => r >= room - (ahead ? 1 : 0) && r <= room + ahead * 2, rooms = plan.halls.flatMap((h, r) => (near(r) ? [<group key={h.room}>
    <Shell p={plan} r={r} club={club} titles={titles} sign={r <= room + 1} />{r === 0 && <Penalty club={club} z={goalZ} shot={shot} score={score} shoot={shoot} />}
    {plan.bays.map((b, i) => b.room === r && <group key={i} position={[b.side * (WIDE / 2 - 0.02), 0, b.z]} rotation-y={(-b.side * Math.PI) / 2}><Exhibit bay={b} index={i} stops={stops} club={club} /></group>)}
  </group>] : []));
  return <Touch.Provider value={hands}>
    <color attach="background" args={["#08080b"]} />
    <Environment resolution={256} frames={1}><color attach="background" args={["#2b2723"]} />
      <Lightformer form="rect" intensity={1.8} position={[0, 6, 0]} rotation-x={Math.PI / 2} scale={[9, 6, 1]} /><Lightformer form="rect" intensity={2.4} position={[-6, 1.5, 3]} rotation-y={Math.PI / 1.6} scale={[4, 6, 1]} /><Lightformer form="rect" intensity={1.4} position={[6, 1.5, 1]} rotation-y={-Math.PI / 2} scale={[3, 6, 1]} /><Lightformer form="rect" intensity={0.05} position={[0.8, 1, 6]} rotation-y={Math.PI} scale={[2.4, 9, 1]} /><Lightformer form="rect" intensity={0.9} position={[4.5, 2, 6]} rotation-y={Math.PI} scale={[2.4, 7, 1]} />
    </Environment>
    <directionalLight intensity={0.7} position={[-2, 6, 4]} color="#ffe9cf" />
    <Mirror.Provider value={true}><group scale-y={-1}>{rooms}</group></Mirror.Provider>
    <Floor p={plan} titles={titles} walk={(at) => { if (holding.current) return take(null); go(inside(plan, at.x, at.z), null, true); }} point={(at) => { gl.domElement.style.cursor = ""; if (ring.current) { ring.current.visible = !holding.current && !tall; ring.current.position.set(at.x, 0.012, at.z); } }} />
    <group>{rooms}</group>
    <mesh ref={ring} rotation-x={-Math.PI / 2} visible={false}><ringGeometry args={[0.3, 0.36, 40]} /><meshBasicMaterial color="#fff" transparent opacity={0.85} depthWrite={false} toneMapped={false} /></mesh>
    {held && <group ref={hand}><mesh position-z={-3.4} onClick={(e) => { e.stopPropagation(); if (e.delta < 7) take(null); }} onPointerMove={(e) => e.stopPropagation()} renderOrder={5}><planeGeometry args={[30, 20]} /><meshBasicMaterial color="#050507" transparent opacity={0.72} depthTest={false} depthWrite={false} /></mesh>
      <group position={[0, 0.12, -2.5]}>{held.ball ? <OldBall r={0.48} /> : held.photo ? <Pic map={() => cutout(held.photo!)} h={1.15} at={[0, 0, 0]} /> : <mesh geometry={CUP} scale={1.05 / NECK} renderOrder={6}><Metal colour={held.metal} /></mesh>}</group></group>}
  </Touch.Provider>;
}

export default function Gallery(props: Doors): ReactNode {
  return <Canvas flat dpr={[1, LITE ? 1.25 : 2]} camera={{ fov: 55, near: 0.08, far: 90, position: [0, EYE, -0.8] }} gl={{ antialias: true, powerPreference: "high-performance" }} aria-hidden="true"><Scene {...props} /></Canvas>;
}

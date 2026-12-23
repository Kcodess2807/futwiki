// The 3D side of the journey. Every picture is a real photograph pushed into relief by its own measured depth.
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import wide from "@fontsource-variable/archivo/files/archivo-latin-wdth-normal.woff2?url";
import { select, useAtlas } from "../store";
import type { Id } from "../types";
import { between, coverAt, glide, pos } from "./stages";

const FOV = 35, REST = 10, still = matchMedia("(prefers-reduced-motion: reduce)");
const seen = (z = 0) => 2 * (REST - z) * Math.tan((FOV * Math.PI) / 360); // height in view at depth z

/* ---------- pictures ---------- */
const cache = new Map<string, Promise<THREE.Texture>>();
const picture = (file: string) => {
  if (!cache.has(file)) cache.set(file, (async () => {
    const r = await fetch(`/photos/${file}.webp`); if (!r.ok) throw new Error(`${file}: ${r.status}`);
    // decoded, turned and premultiplied away from the main thread, so a flight does not stutter
    const t = new THREE.Texture(await createImageBitmap(await r.blob(), { imageOrientation: "flipY", premultiplyAlpha: "premultiply", colorSpaceConversion: "none" })); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; t.needsUpdate = true; return t;
  })());
  return cache.get(file)!;
};
const font = new FontFace("Archivo Wide", `url(${wide})`, { weight: "100 900", stretch: "118%" });
const word = (text: string, colour: string, size = 400, weight = 850) => {
  const key = text + colour + size;
  if (!cache.has(key)) cache.set(key, font.load().then((f) => {
    document.fonts.add(f);
    const c = document.createElement("canvas"), g = c.getContext("2d")!, set = () => { g.font = `${weight} ${size}px "Archivo Wide"`; g.letterSpacing = `${size * (size > 200 ? -0.055 : -0.02)}px`; g.fillStyle = colour; g.textBaseline = "alphabetic"; };
    set(); c.width = Math.ceil(g.measureText(text).width + size * 0.12); c.height = Math.ceil(size * 1.02); set(); g.fillText(text, size * 0.05, size * 0.77);
    const t = new THREE.Texture(c); t.colorSpace = THREE.NoColorSpace; t.premultiplyAlpha = true; t.anisotropy = 8; t.needsUpdate = true; return t;
  }));
  return cache.get(key)!;
};
const BLANK = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1); BLANK.needsUpdate = true;

/* Points move towards the camera along its line of sight, so from the resting place the photograph is exactly as taken. */
const VERT = `uniform sampler2D depth; uniform float relief; uniform float away; uniform float shade; uniform float framed; varying vec2 vUv; varying vec2 vAt;
void main() { vUv = uv; float d = (texture2D(depth, uv).r - .35) * relief; if (framed > 0.) { vec2 e = smoothstep(0., .14, min(uv, 1. - uv)); d *= e.x * e.y; } vec3 p = position; if (shade > 0.) { p.xy *= 1.5; vUv = (uv - .5) * 1.5 + .5; } p.xy *= (away - d) / away; p.z += d; vAt = p.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`;
const FRAG = `uniform sampler2D map; uniform float on; uniform float shade; uniform float feather; uniform vec2 clip; uniform float dim; varying vec2 vUv; varying vec2 vAt;
float ink(vec2 u, float b) { vec2 e = smoothstep(vec2(-.03), vec2(.03), u) * smoothstep(vec2(-.03), vec2(.03), 1. - u); return texture2D(map, u, b).a * e.x * e.y; }
void main() { vec4 c = texture2D(map, vUv);
  if (shade > 0.) { float a = 0.; for (int i = 0; i < 20; i++) { float t = float(i) * 2.4, r = sqrt((float(i) + .5) / 20.); a += ink(vUv + vec2(cos(t), sin(t)) * r * vec2(.13, .045), 4.); } c = vec4(0., 0., 0., a / 20. * shade); }
  if (clip.x > 0.) { c *= smoothstep(clip.x, clip.x - .01, abs(vAt.x)) * smoothstep(clip.y - .005, clip.y + .005, vAt.y); }
  if (feather > 0.) { vec2 e = min(vUv, 1. - vUv) / feather; c *= smoothstep(0., 1., min(e.x, e.y)); }
  c.rgb *= dim; gl_FragColor = c * on; }`;

interface Pic { map: () => Promise<THREE.Texture>; depth?: string; height: number; fit?: number /* never wider than this */; relief?: number; at?: [number, number, number]; shade?: number; feather?: number; clip?: [number, number]; dim?: number; seg?: number; order?: number; away?: number; framed?: boolean /* flat at the edges, so a panel keeps straight sides */; }
function Pic({ map, depth, height: tallest, fit = Infinity, relief = 0, at = [0, 0, 0], shade = 0, feather = 0, clip, dim = 1, seg = 1, order = 0, away = REST, framed = false }: Pic) {
  const gl = useThree((s) => s.gl), [size, setSize] = useState(1), height = Math.min(tallest, fit / size), mat = useMemo(() => new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { map: { value: BLANK }, depth: { value: BLANK }, relief: { value: 0 }, away: { value: away }, on: { value: 0 }, shade: { value: 0 }, framed: { value: framed ? 1 : 0 }, feather: { value: 0 }, clip: { value: new THREE.Vector2() }, dim: { value: 1 } },
  }), []);
  useEffect(() => {
    let live = true;
    Promise.all([map(), depth ? picture(depth) : BLANK]).then(([m, d]) => { if (!live) return; gl.initTexture(m); gl.initTexture(d); /* now, not in the middle of a flight */ const i = m.image as { width: number; height: number }; mat.uniforms.map.value = m; mat.uniforms.depth.value = d; mat.userData.ready = true; setSize(i.width / i.height); }, (e) => console.warn("A picture did not load.", e));
    return () => { live = false; };
  }, []);
  const u = mat.uniforms; u.relief.value = depth ? relief : 0; u.shade.value = shade; u.feather.value = feather; u.clip.value.set(...(clip ?? [0, 0])); u.away.value = away;
  useFrame((_, dt) => { if (mat.userData.ready) u.on.value = still.matches ? 1 : Math.min(1, u.on.value + dt * 2.2); u.dim.value += (dim - u.dim.value) * Math.min(1, dt * 9); });
  return <mesh position={at} material={mat} renderOrder={order} raycast={() => null}><planeGeometry key={size} args={[height * size, height, seg, seg * 2]} /></mesh>;
}

/* ---------- the scenes ---------- */
const GATES: { id: Id; name: string; who: string; colour: string; h: number; y: number; shift: number }[] = [
  { id: "conf:conmebol", name: "South America", who: "messi", colour: "#2f86c8", h: 3.72, y: 0, shift: -0.32 },
  { id: "conf:concacaf", name: "North America", who: "pulisic", colour: "#1f3560", h: 5.05, y: -1.12, shift: 0.05 },
  { id: "conf:caf", name: "Africa", who: "hakimi", colour: "#0b6b45", h: 3.44, y: 0, shift: 0.1 },
  { id: "conf:ofc", name: "Oceania", who: "wood", colour: "#17181b", h: 4.5, y: -0.77, shift: -0.3 },
  { id: "conf:afc", name: "Asia", who: "kubo", colour: "#cfd8e6", h: 4.2, y: -0.14, shift: 0 },
  { id: "conf:uefa", name: "Europe", who: "saka-eng", colour: "#0f1a5c", h: 4.5, y: -0.56, shift: 0.1 },
];
const WIDE: [number, number, number, number][] = [[-4.1, -0.27, 0, 34], [-3.12, -0.27, -1.5, 24], [-2.2, -0.27, -3, 12], [2.2, -0.27, -3, -12], [3.12, -0.27, -1.5, -24], [4.1, -0.27, 0, -34]];
const TALL: [number, number, number, number][] = [[0.95, -0.36, 0, 0], [-0.95, -1.31, 0, 0], [0, -1.31, 0, 0], [0.95, -1.31, 0, 0], [0, -0.36, 0, 0], [-0.95, -0.36, 0, 0]];
const flat = (() => { const c = document.createElement("canvas"); c.width = c.height = 4; return c; })();
const paint = (colour: string) => () => { const c = flat.cloneNode() as HTMLCanvasElement, g = c.getContext("2d")!; g.fillStyle = colour; g.fillRect(0, 0, 4, 4); const t = new THREE.Texture(c); t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true; return Promise.resolve(t); };

function Gate({ gate, place: [x, y, z, turn], tall, n }: { gate: (typeof GATES)[number]; place: (typeof WIDE)[number]; tall: boolean; n: number }) {
  const lit = useAtlas((s) => s.hovered === gate.id), ref = useRef<THREE.Group>(null), k = tall ? 0.44 : 1, W = 1.9, H = tall ? 1.36 : 2.94, foot = -H / 2, order = 10 + Math.round((z + 4) * 10);
  const age = useRef(0);
  useFrame((_, dt) => {
    const g = ref.current!; age.current = still.matches ? 9 : age.current + Math.min(dt, 0.05);
    const t = Math.max(0, Math.min(1, (age.current - 0.15 - n * 0.07) / 0.9)), e = 1 - (1 - t) ** 4, goal = lit ? 1.05 : 1; // they arrive from the back, one after another
    g.userData.s = (g.userData.s ?? 1) + (goal - (g.userData.s ?? 1)) * Math.min(1, dt * 10);
    g.position.set(x, y - (1 - e) * 0.5, z - (1 - e) * 4); g.scale.setScalar(k * g.userData.s);
  });
  const hover = (id: Id | null) => { useAtlas.setState({ hovered: id }); document.body.style.cursor = id ? "pointer" : ""; };
  const tallH = tall ? gate.h * 0.62 : gate.h, mid = tall ? H / 2 + 0.34 - tallH / 2 : foot + tallH / 2 + gate.y; // on a phone: head and shoulders
  return (
    <group ref={ref} rotation-y={(turn * Math.PI) / 180}>
      <Panel colour={gate.colour} w={W} h={H} order={order} lit={lit} />
      <Pic map={() => picture(gate.who)} height={tallH} at={[0.16, mid - 0.1, 0.02]} shade={0.45} clip={[W / 2 - 0.16, foot - mid + 0.1]} order={order + 1} away={100} />
      <group position={[0, mid, 0.05]}><Pic map={() => picture(gate.who)} depth={`${gate.who}-depth`} height={tallH} relief={0.62} seg={48} clip={[W / 2, foot - mid]} dim={lit ? 1.08 : 1} order={order + 2} away={100} /></group>
      <Pic map={() => word(gate.name, "#fff", 96, 750)} height={tall ? 0.255 : 0.2} at={[tall ? 0 : gate.shift, foot - (tall ? 0.2 : 0.2), 0.05]} order={order + 3} />
      <mesh position={[0, 0.3, 0.3]} onClick={(e) => { e.stopPropagation(); hover(null); select(gate.id); }} onPointerOver={(e) => { e.stopPropagation(); hover(gate.id); }} onPointerOut={() => hover(null)}><planeGeometry args={[W, H + 0.9]} /><meshBasicMaterial visible={false} /></mesh>
    </group>
  );
}
const Panel = ({ colour, w, h, order, lit }: { colour: string; w: number; h: number; order: number; lit: boolean }) => <group scale-x={w / h}><Pic map={paint(colour)} height={h} order={order} dim={lit ? 1.15 : 1} /></group>;

const Globe = ({ tall }: { tall: boolean }) => {
  const h = tall ? 2.3 : 5.02, y = tall ? 1.42 : 0.1;
  return <>
    <Pic map={() => word("Football", "#0fa267")} height={tall ? 0.72 : 3.42} at={[0, tall ? 1.95 : 1.62, tall ? -1 : -4.5]} order={1} />
    {GATES.map((g, i) => <Gate key={g.id} gate={g} place={(tall ? TALL : WIDE)[i]} tall={tall} n={Math.abs(i - 2.5)} />)}
    <Pic map={() => picture("wc")} height={h} at={[tall ? 0.1 : 0.22, y - 0.16, 0.2]} shade={0.55} order={60} />
    <Pic map={() => picture("wc")} depth="wc-depth" height={h} relief={tall ? 0.6 : 1.15} seg={96} at={[0, y, 0.3]} order={61} />
  </>;
};

/** A photograph that fills the view, whatever its shape. `focus` is what must stay in sight on a narrow screen. */
function Photo({ name, focus, relief, ratio, y }: { name: string; focus: number; relief: number; ratio: number; y: number }) {
  const { width, height } = useThree((s) => s.size), view = seen(), across = (view * width) / height;
  const h = Math.max(view, across / ratio) * 1.18, spare = Math.max(0, (h * ratio) / 1.18 - across) / 2, x = Math.max(-spare, Math.min(spare, (0.5 - focus) * h * ratio));
  return <Pic map={() => picture(name + (Math.max(width, height) * devicePixelRatio < 1300 ? "-small" : ""))} depth={`${name}-depth`} height={h} relief={relief} seg={150} feather={0.07} at={[x, y, 0]} />;
}
/** One person or one trophy in front of one huge word. */
function Figure({ name, word: text, tall, h, x, top, relief = 0.95 }: { name: string; word: string; tall: boolean; h: number; x: number; top: number; relief?: number }) {
  const { width, height } = useThree((s) => s.size), z = tall ? -0.8 : -2.2, across = (seen(z) * width) / height;
  return <>
    <Pic map={() => word(text, "#fff")} height={tall ? 0.95 : 3.1} fit={across * 0.9} at={[-0.05, tall ? 2.24 : 1.05, z]} order={1} />
    <Pic map={() => picture(name)} height={h} at={[x - 0.35, top - h / 2 - 0.12, -0.2]} shade={0.4} order={2} />
    <Pic map={() => picture(name)} depth={`${name}-depth`} height={h} relief={relief} seg={110} at={[x, top - h / 2, 0.2]} order={3} />
  </>;
}
/** The three competitions of one season, as three photographs side by side. */
const ROADS = [["road-pl", "The league"], ["road-fa", "The FA Cup"], ["road-ucl", "The Champions League"]];
const Roads = ({ tall }: { tall: boolean }) => {
  const { width, height } = useThree((s) => s.size), across = (seen() * width) / height, w = tall ? across * 0.3 : Math.min(2.75, across * 0.27), h = w * 1.22;
  return <>{ROADS.map(([name, label], i) => <group key={name} position={[(i - 1) * w * 1.07, tall ? 0.95 : 0.6, i === 1 ? 0 : 0.25]} rotation-y={(1 - i) * 0.16}>
    <Pic map={() => picture(name)} height={h} at={[0.1, -0.12, -0.15]} shade={0.5} order={i * 3 + 1} />
    <Pic map={() => picture(name)} depth={`${name}-depth`} height={h} relief={0.55} seg={64} order={i * 3 + 2} away={100} framed />
    <Pic map={() => word(label, "#fff", 96, 750)} height={tall ? 0.18 : 0.3} fit={w * 0.96} at={[0, -h / 2 - (tall ? 0.18 : 0.24), 0.05]} order={i * 3 + 3} />
  </group>)}</>;
};
/** The same player twice, once for the club and once for the country, on separate fields. */
const Two = ({ tall }: { tall: boolean }) => {
  const { width, height } = useThree((s) => s.size), half = (seen() * width) / height / 2, h = tall ? 4.1 : 7, top = tall ? 1.45 : 2.05, behind = seen(-2.2) / seen();
  return <>{[["saka-ars", "Club", -1], ["saka-eng", "Country", 1]].map(([name, text, side], i) => { const x = (side as number) * half * (tall ? 0.5 : i ? 0.42 : 0.24); return <group key={i}>
    <Pic map={() => word(text as string, "#fff")} height={tall ? 0.6 : 1.9} fit={half * behind * 0.9} at={[(side as number) * half * behind * 0.5, tall ? 2.1 : 1.75, -2.2]} order={i * 3 + 1} />
    <Pic map={() => picture(name as string)} height={h} at={[x - 0.25, top - h / 2 - 0.1, -0.2]} shade={0.4} order={i * 3 + 2} />
    <Pic map={() => picture(name as string)} depth={`${name}-depth`} height={h} relief={0.8} seg={96} at={[x, top - h / 2, 0.2]} order={i * 3 + 3} />
  </group>; })}</>;
};

type Spot = [number, number, number];
interface SceneDef { view: (tall: boolean) => React.ReactNode; back: string; tint: string /* covers the cut when the camera arrives here */; door: (tall: boolean) => Spot /* the thing the camera flies into when it leaves */; photos: string[]; word?: boolean /* the scene itself carries the heading */ }
const photo = (name: string, ratio: number, focus: number, relief: number, y: number, tint: string, door: SceneDef["door"]): SceneDef => ({ view: () => <Photo name={name} ratio={ratio} focus={focus} relief={relief} y={y} />, back: tint, tint, door, photos: [name] });
const figure = (name: string, text: string, tint: string, back: string, wide: [number, number, number], narrow: [number, number, number], relief?: number): SceneDef => ({
  view: (tall) => { const [h, x, top] = tall ? narrow : wide; return <Figure name={name} word={text} tall={tall} h={h} x={x} top={top} relief={relief} />; }, back, tint, door: (tall) => [tall ? 0 : wide[1], 0, 2], photos: [name], word: true });
const glow = (a: string, b: string, c: string) => `radial-gradient(ellipse 60% 90% at 62% 40%, ${a}, ${b} 46%, ${c})`, RED = glow("#f0323d", "#d3202a", "#8d0c15"), NAVY = glow("#2b46b8", "#16267a", "#080f3a");
export const SCENES: Record<string, SceneDef> = {
  globe: { view: (tall) => <Globe tall={tall} />, back: "radial-gradient(ellipse 62% 78% at 50% 42%, #14915d, #07573a 48%, #03281c)", tint: "#07573a", door: (tall) => tall ? [-0.95, -0.36, 0.6] : [3.75, -0.1, 0.8], photos: ["wc", "messi", "pulisic", "hakimi", "wood", "kubo", "saka-eng"], word: true },
  ucls: photo("ucls", 1.5, 0.56, 1.5, -0.42, "#0a0f3c", (tall) => tall ? [0, 0, 1.4] : [0.5, 0.05, 1.4]),
  champs: photo("champs", 1.4612, 0.565, 1.3, -0.25, "#1c0224", (tall) => tall ? [0, -0.3, 1.4] : [0.85, -0.55, 1.4]),
  parade: photo("parade", 1.5642, 0.53, 1.4, -0.35, "#2a0508", (tall) => tall ? [0, 0.3, 1.4] : [1, 0.4, 1.4]),
  ground: photo("ground", 1.3333, 0.62, 1.2, 0.2, "#1d0509", () => [0.6, -0.3, 1]),
  cwc: photo("cwc", 1.5, 0.48, 0.9, 0.9, "#06203f", () => [-0.2, -1, 1]),
  arsenal: figure("saka-ars", "Arsenal", "#d3202a", RED, [8.35, 0.85, 2.7], [6.1, 0.42, 2.2]),
  club: figure("saka-ars", "Club", "#d3202a", RED, [8.35, 0.85, 2.7], [6.1, 0.42, 2.2]),
  country: figure("saka-eng", "Country", "#16267a", NAVY, [7.9, 0.95, 2.6], [5.9, 0.35, 2.15]),
  england: figure("saka-eng", "England", "#16267a", NAVY, [7.9, 0.95, 2.6], [5.9, 0.35, 2.15]),
  winners: figure("ucl", "Winners", "#0a0f3c", glow("#3a62d8", "#1a2f8e", "#070c33"), [5.3, 1.35, 2.35], [3.7, 0.1, 1.85], 0.5),
  euro: figure("euro", "Euro", "#1c4fd0", glow("#4d8bff", "#1c4fd0", "#0a1f66"), [5.7, 1.35, 2.5], [4, 0.1, 1.95], 0.9),
  worldcup: figure("wc", "World Cup", "#07573a", glow("#14915d", "#07573a", "#03281c"), [5.7, 1.35, 2.5], [4, 0.1, 1.95], 1.1),
  roads: { view: (tall) => <Roads tall={tall} />, back: glow("#5a1a7a", "#2c0b45", "#12021f"), tint: "#2c0b45", door: () => [0, 0.6, 1.5], photos: ["champs", "parade", "ucls"], word: true },
  two: { view: (tall) => <Two tall={tall} />, back: "linear-gradient(90deg, #d3202a 50%, #16267a 50%)", tint: "#16267a", door: () => [0, 0, 2], photos: ["saka-ars", "saka-eng"], word: true },
};

function Rig({ scenes, cover, backs, veils, copy }: { scenes: string[]; cover: React.RefObject<HTMLDivElement | null>; veils: React.RefObject<HTMLDivElement | null>; backs: React.RefObject<HTMLDivElement | null>; copy: React.RefObject<HTMLDivElement | null> }) {
  const { size } = useThree(), tall = size.width / size.height < 0.8, [now, setNow] = useState(() => Math.round(pos.p)), [near, setNear] = useState(-9), look = useRef({ x: 0, y: 0 });
  useEffect(() => { const t = setTimeout(() => setNear(now), 1500); return () => clearTimeout(t); }, [now]); // the scenes next door load once the camera has landed, never during a flight
  useEffect(() => { const move = (e: PointerEvent) => { if (e.pointerType === "mouse") look.current = { x: e.clientX / innerWidth - 0.5, y: e.clientY / innerHeight - 0.5 }; }; addEventListener("pointermove", move); return () => removeEventListener("pointermove", move); }, []);
  const sway = useRef({ x: 0, y: 0 });
  useFrame(({ camera, clock }, dt) => {
    if (!cover.current || !copy.current || !backs.current || !veils.current) return; // the page around it has just been closed
    if (still.matches) pos.p = pos.target; else glide(Math.min(dt, 0.05));
    const { i, out, dir } = between(pos.p), [dx, dy, dz] = SCENES[scenes[i]].door(tall), t = clock.elapsedTime, calm = still.matches ? 0 : 1 - out;
    if (i !== now) setNow(i);
    const k = Math.min(1, dt * 3), gx = calm * (look.current.x * 1.5 + Math.sin(t * 0.33) * 0.22), gy = calm * (-look.current.y * 0.7 + Math.sin(t * 0.26 + 1) * 0.1);
    sway.current.x += (gx - sway.current.x) * k; sway.current.y += (gy - sway.current.y) * k;
    if (dir > 0) { const e = out * out; camera.position.set(dx * e + sway.current.x, dy * e + sway.current.y, REST + (dz + 0.9 - REST) * e); camera.lookAt(dx * e, dy * e, dz * e - 4 * e); } // out through the door
    else { const e = out * out; camera.position.set(sway.current.x, sway.current.y, REST + 4.2 * e); camera.lookAt(0, 0, 0); } // in from further back
    cover.current.style.opacity = String(coverAt(out)); cover.current.style.background = SCENES[scenes[Math.min(scenes.length - 1, Math.floor(pos.p) + 1)]].tint;
    const off = Math.abs(pos.p - pos.at); copy.current.style.opacity = String(Math.min(1, Math.max(0, 1.12 - off * 6.6))); copy.current.style.visibility = off > 0.17 ? "hidden" : ""; // the words belong to where you are going
    for (const stack of [backs.current, veils.current]) [...stack.children].forEach((c, n) => { (c as HTMLElement).style.visibility = n === i ? "visible" : "hidden"; });
  });
  return <>{scenes.map((s, n) => (n === now || Math.abs(n - near) <= 1) && <group key={`${n}${tall}`} visible={n === now}>{SCENES[s].view(tall)}</group>)}</>;
}

export default function World(refs: React.ComponentProps<typeof Rig>) {
  return <Canvas flat linear dpr={[1, 2]} camera={{ fov: FOV, position: [0, 0, REST], near: 0.1, far: 60 }} gl={{ alpha: true, antialias: true, powerPreference: "high-performance" }} aria-hidden="true"><Rig {...refs} /></Canvas>;
}

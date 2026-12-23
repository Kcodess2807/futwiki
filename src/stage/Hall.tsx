// A club's museum: one long dark hall with a mirror for a floor and two lines of light in the club's colour. Every stop of the tour is a station further down.
import { Environment, Lightformer } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import { ink } from "../club";
import { GLORY, GROUNDS } from "../grounds";
import { cups, type Cup, type Stop } from "../museum";
import { cupGeometry } from "../scene/cup";
import { glowPass } from "../scene/glow";
import { LITE, reducedMotion as still } from "../scene/quality";
import { graph } from "../store";
import { font } from "./World";

const STEP = 17, AWAY = 8.5, FOV = 40, EYE = 1.35; // metres between stations, from the visitor to the exhibits, and up to the visitor's eyes
const coloursOf = (id: string) => { const n = graph.byId.get(id); return (n?.kind === "club" && n.colours?.value) || ["#3a4250"]; };
/** The club's colour as light: the first one bright enough to glow, otherwise white. */
export const lightOf = (id: string) => { const c = coloursOf(id).map((h) => new THREE.Color(h)).find((c) => Math.max(c.r, c.g, c.b) > 0.25) ?? new THREE.Color("#fff"); return c.multiplyScalar(1 / Math.max(c.r, c.g, c.b)); };

/* ---------- walls: a photograph or the club's colour, with its words painted on ---------- */
interface Wall { club: string; big: string; lines?: string[]; photo?: string }
const H = 900, made = new Map<string, Promise<THREE.CanvasTexture>>();
const image = async (file: string) => { const i = new Image(); i.src = `${import.meta.env.BASE_URL}photos/${file}.webp`; await i.decode(); return i; };
function finish(c: HTMLCanvasElement) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
function wall({ club, big, lines = [], photo }: Wall, ratio: number) {
  const key = JSON.stringify([club, big, lines, photo, ratio]);
  if (!made.has(key)) made.set(key, (async () => {
    const [f, pic] = await Promise.all([font.load(), photo ? image(photo).catch(() => undefined) : undefined]); document.fonts.add(f);
    const c = document.createElement("canvas"), g = c.getContext("2d")!, W = (c.width = Math.round(H * ratio)), pad = W * 0.07, tone = coloursOf(club)[0]; c.height = H;
    const fit = (text: string, size: number, weight: number, wide = W - pad * 2) => { const set = (s: number) => { g.font = `${weight} ${s}px "Archivo Wide"`; g.letterSpacing = `${s * (s > 90 ? -0.05 : -0.015)}px`; return s; }; set(size); const w = g.measureText(text).width; return w > wide ? set((size * wide) / w) : size; };
    if (pic) {
      const s = Math.max(W / pic.width, H / pic.height); g.drawImage(pic, (W - pic.width * s) / 2, (H - pic.height * s) / 2, pic.width * s, pic.height * s);
      const d = g.createLinearGradient(0, H * 0.35, 0, H); d.addColorStop(0, "rgb(3 4 10 / 0)"); d.addColorStop(1, "rgb(3 4 10 / .9)"); g.fillStyle = d; g.fillRect(0, 0, W, H);
    } else {
      g.fillStyle = tone; g.fillRect(0, 0, W, H);
      const d = g.createLinearGradient(0, 0, W, H); d.addColorStop(0, "rgb(255 255 255 / .1)"); d.addColorStop(0.5, "rgb(0 0 0 / 0)"); d.addColorStop(1, "rgb(0 0 0 / .22)"); g.fillStyle = d; g.fillRect(0, 0, W, H);
    }
    g.fillStyle = pic ? "#fff" : ink(tone); g.textBaseline = "alphabetic";
    let y = H - pad; // from the last line up
    for (const l of lines.toReversed()) { const s = fit(l, 52, 700); g.fillText(l, pad, y); y -= s * 1.3; }
    const s = fit(big, pic ? 150 : 330, 850); g.fillText(big, pad - s * 0.03, y - s * 0.06);
    return finish(c);
  })());
  return made.get(key)!;
}
/** Gives the graphics memory back when the visitor leaves. */
export const tidy = () => { for (const t of made.values()) t.then((t) => t.dispose(), () => {}); made.clear(); };
/** A few white words on nothing. */
export function label(lines: [string, number][]) {
  const key = JSON.stringify(lines);
  if (!made.has(key)) made.set(key, font.load().then((f) => {
    document.fonts.add(f); const c = document.createElement("canvas"), g = c.getContext("2d")!; c.width = 900; c.height = 260; g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "top"; let y = 6;
    for (const [text, size] of lines) { g.font = `${size > 80 ? 850 : 650} ${size}px "Archivo Wide"`; g.letterSpacing = `${size * -0.03}px`; const w = g.measureText(text).width; if (w > 880) g.font = g.font.replace(`${size}px`, `${(size * 880) / w}px`); g.fillText(text, 450, y); y += size * 1.15; }
    return finish(c);
  }));
  return made.get(key)!;
}
/** `cropped`: the photograph ends above the feet, so it melts into the dark instead of stopping. */
export const cutout = (file: string, cropped = false) => { const key = `cut ${file}${cropped}`; if (!made.has(key)) made.set(key, image(file).then((i) => { const c = document.createElement("canvas"); c.width = i.width; c.height = i.height; const g = c.getContext("2d")!; g.drawImage(i, 0, 0); if (cropped) { const d = g.createLinearGradient(0, c.height * 0.72, 0, c.height); d.addColorStop(0, "rgb(0 0 0 / 0)"); d.addColorStop(1, "#000"); g.globalCompositeOperation = "destination-out"; g.fillStyle = d; g.fillRect(0, 0, c.width, c.height); } return finish(c); })); return made.get(key)!; };

/** Rendered twice, once upside down under the floor, so both share one picture. */
export function Sheet({ map, h, at, turn = 0, frame }: { map: () => Promise<THREE.Texture>; h: number; at: [number, number, number]; turn?: number; frame?: THREE.Color }) {
  const gl = useThree((s) => s.gl), [t, setT] = useState<THREE.Texture>();
  useEffect(() => { let live = true; map().then((t) => { if (live) { gl.initTexture(t); setT(t); } }, (e) => console.warn("An exhibit did not load.", e)); return () => { live = false; }; }, []);
  if (!t) return null;
  const i = t.image as HTMLCanvasElement, w = (h * i.width) / i.height, e = 0.055;
  return <group position={at} rotation-y={turn}>
    <mesh><planeGeometry args={[w, h]} /><meshBasicMaterial map={t} transparent toneMapped={false} side={THREE.DoubleSide} depthWrite={!!frame} alphaTest={0.02} /></mesh>
    {frame && [[0, h / 2 + e, w + e * 2, 0.012], [0, -h / 2 - e, w + e * 2, 0.012], [w / 2 + e, 0, 0.012, h + e * 2], [-w / 2 - e, 0, 0.012, h + e * 2]].map(([x, y, a, b], k) => <mesh key={k} position={[x, y, 0]}><planeGeometry args={[a, b]} /><meshBasicMaterial color={frame} toneMapped={false} side={THREE.DoubleSide} /></mesh>)}
  </group>;
}

const CUP = cupGeometry();
/** Real trophies where there is a free photograph of one, otherwise a plain cup of the right metal. */
function Trophies({ list, x, wide, h, tall: phone }: { list: Cup[]; x: number; wide: number; h: number; tall: boolean }) {
  const gap = wide / list.length, tall = Math.min(h, gap * 1.25), sign = phone ? gap * 0.36 : Math.min(0.62, gap * 0.27);
  return <>{list.map((c, i) => <group key={c.name} position={[x + (i - (list.length - 1) / 2) * gap, 0, 0.3]}>
    {c.photo ? <Sheet map={() => cutout(c.photo!)} h={tall} at={[0, tall / 2, 0]} />
      : <mesh geometry={CUP} position-y={tall / 2} scale={tall / 1.99} rotation-y={0.35}><meshStandardMaterial color={c.metal} metalness={1} roughness={0.2} envMapIntensity={1.1} side={THREE.DoubleSide} /></mesh>}
    <Sheet map={() => label([[c.name, 74], ...(c.note && !phone ? [[c.note, 60] as [string, number]] : [])])} h={sign} at={[0, tall + (phone ? -0.05 : 0.08) + sign / 2, 0]} />
  </group>)}</>;
}

/** What stands at a stop. `half` is half the width in view there. */
function Exhibits({ stop, club, half, tall, flip, here }: { stop: Stop; club: string; half: number; tall: boolean; flip: boolean; here: boolean }) {
  const e = stop.exhibit, light = lightOf(club), ground = (id: string) => (GROUNDS[id] ? `grounds/${GROUNDS[id]!.file}` : undefined), nameOf = (id: string) => graph.byId.get(id)?.name ?? id;
  const ratio = tall ? 0.72 : 1.5, h = tall ? (half * 0.9) / ratio : Math.min(2.3, (half * 0.7) / ratio), x = tall ? half * 0.5 : half * 0.56, turn = tall ? 0.16 : 0.42, y = h / 2 + 0.3;
  const Side = ({ s, w, frame = light }: { s: number; w: Wall; frame?: THREE.Color }) => <Sheet map={() => wall(w, ratio)} h={h} at={[s * x, y, 0]} turn={-s * turn} frame={frame} />;
  const s = flip ? 1 : -1;
  switch (e.kind) {
    case "shirt": { const home = !flip && ground(club), n = graph.byId.get(club); return <>
      <Side s={s} w={{ club, big: e.year || nameOf(club), lines: [e.line] }} />
      {home && n?.kind === "club" && <Side s={-s} w={{ club, big: n.stadium?.value.name ?? n.name, lines: ["Their home today"], photo: home }} />}
    </>; }
    case "cups": { const list = cups(e.cups), old = stop.photo ? GLORY[stop.photo] : undefined; return <>
      <Side s={s} w={{ club, big: e.year, lines: old ? [old.shows] : [], photo: old?.file }} />
      {list.length > 0 && <Trophies list={list} x={-s * x} wide={half * 0.95} h={1.75} tall={tall} />}
    </>; }
    case "duel": return <>
      {[club, e.other].map((id, i) => <Side key={id} s={i ? 1 : -1} frame={lightOf(id)} w={{ club: id, big: e.wins ? String(e.wins[i]) : nameOf(id), lines: e.wins ? [`${nameOf(id)} wins`] : [], photo: ground(id) }} />)}
      {here && e.wins && <Sheet map={() => label([[String(e.draws), 130], ["draws", 62]])} h={tall ? 0.36 : 0.75} at={[0, tall ? h + 0.58 : 1.6, tall ? 0 : 0.4]} />}
    </>;
    case "shirts": { const cols = tall ? 2 : e.ids.length > 4 ? 3 : 2, rows = Math.ceil(e.ids.length / cols), g = 0.14, w = Math.min(tall ? half * 0.92 : half * 0.56, ((tall ? 2.05 : 2.35) / rows - 0.14) * 1.5);
      return <>{e.ids.map((id, i) => { const row = Math.floor(i / cols), inRow = Math.min(cols, e.ids.length - row * cols); return <Sheet key={id} map={() => wall({ club: id, big: nameOf(id), photo: ground(id) }, 1.5)} h={w / 1.5} at={[((i % cols) - (inRow - 1) / 2) * (w + g), (rows - row - 0.5) * (w / 1.5 + g) + 0.2, 0]} frame={lightOf(id)} />; })}</>; }
    case "season": return <Trophies list={cups(e.names, true)} x={0} wide={Math.min(half * 1.9, e.names.length * 2.6)} h={1.8} tall={tall} />;
  }
}

/* ---------- the hall ---------- */
const glowMap = (() => { const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d")!, d = g.createRadialGradient(64, 64, 0, 64, 64, 64); d.addColorStop(0, "rgb(255 255 255 / .55)"); d.addColorStop(0.4, "rgb(255 255 255 / .16)"); d.addColorStop(1, "rgb(255 255 255 / 0)"); g.fillStyle = d; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
const Mirrored = ({ children }: { children: ReactNode }) => <><group scale-y={-1}>{children}</group><group>{children}</group></>;

function Scene({ stops, step, club }: { stops: Stop[]; step: number; club: string }) {
  const { gl, scene, camera, size } = useThree(), cam = camera as THREE.PerspectiveCamera, tall = size.width / size.height < 0.8, light = useMemo(() => lightOf(club), [club]);
  const half = AWAY * Math.tan((FOV * Math.PI) / 360) * (size.width / size.height), at = useRef(step + (still.matches ? 0 : -0.55)), speed = useRef(0), look = useRef({ x: 0, y: 0, sx: 0, sy: 0 }), [near, setNear] = useState(step), [ahead, setAhead] = useState(0);
  useEffect(() => { const t = [setTimeout(() => setAhead(1), 700), setTimeout(() => setAhead(2), 1100)]; return () => t.forEach(clearTimeout); }, []); // the door opens on one station; the next ones follow
  const glow = useMemo(() => (LITE ? null : glowPass(gl, scene, cam, 0.55, 0.5, 1)), []);
  useEffect(() => { glow?.setPixelRatio(gl.getPixelRatio()); glow?.setSize(size.width, size.height); cam.setViewOffset(size.width, size.height, 0, size.height * (tall ? 0.14 : 0.08), size.width, size.height); }, [size, glow]); // the horizon sits above the middle: the words stand on the floor below
  useEffect(() => () => { glow?.dispose(); tidy(); }, []);
  useEffect(() => { const move = (e: PointerEvent) => { if (e.pointerType === "mouse") { look.current.x = e.clientX / innerWidth - 0.5; look.current.y = e.clientY / innerHeight - 0.5; } }; addEventListener("pointermove", move); return () => removeEventListener("pointermove", move); }, []);
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05), l = look.current, k = 14;
    if (still.matches) at.current = step; else { speed.current += (k * (step - at.current) - 2 * Math.sqrt(k) * speed.current) * dt; at.current += speed.current * dt; }
    l.sx += ((still.matches ? 0 : l.x) - l.sx) * Math.min(1, dt * 3); l.sy += ((still.matches ? 0 : l.y) - l.sy) * Math.min(1, dt * 3);
    cam.position.set(l.sx * 0.9, EYE - l.sy * 0.3, AWAY - at.current * STEP); cam.rotation.set(0, l.sx * 0.08, 0);
    const n = Math.round(at.current); if (n !== near) setNear(n);
    glow?.render(dt);
  }, glow ? 1 : 0);
  const long = stops.length * STEP + 60, mid = 20 - long / 2;
  return <>
    <color attach="background" args={["#010208"]} /><fog attach="fog" args={["#010208", 10, 34]} />
    <Environment resolution={256} frames={1}>
      {/* a photographer's tent: soft grey all round, large lamps, dark gaps between them to draw the edges */}
      <color attach="background" args={["#23262e"]} />
      <Lightformer form="rect" intensity={1.6} position={[0, 6, 0]} rotation-x={Math.PI / 2} scale={[9, 6, 1]} />
      <Lightformer form="rect" intensity={2.4} position={[-6, 1.5, 3]} rotation-y={Math.PI / 1.6} scale={[4, 6, 1]} /><Lightformer form="rect" intensity={1.2} position={[6, 1.5, 1]} rotation-y={-Math.PI / 2} scale={[3, 6, 1]} />
      <Lightformer form="rect" intensity={0.05} position={[0.8, 1, 6]} rotation-y={Math.PI} scale={[2.4, 9, 1]} /><Lightformer form="rect" intensity={0.8} position={[4.5, 2, 6]} rotation-y={Math.PI} scale={[2.4, 7, 1]} />
      <Lightformer form="rect" intensity={0.7} color={light} position={[0, -3, 4]} rotation-x={-Math.PI / 2} scale={[12, 5, 1]} />
    </Environment>
    <Mirrored>
      {stops.map((s, i) => i >= Math.min(near, step) - (near === step ? 0 : 1) && i <= near + ahead && <group key={i} position-z={-i * STEP}><Exhibits stop={s} club={club} half={half} tall={tall} here={i === step} flip={stops.slice(0, i).filter((t) => t.room === s.room).length % 2 === 1} /></group>)}
    </Mirrored>
    <mesh rotation-x={-Math.PI / 2} position={[0, 0, mid]} renderOrder={-1}><planeGeometry args={[80, long]} /><meshBasicMaterial color="#03040b" transparent opacity={0.8} depthWrite={false} fog={false} /></mesh>
    {stops.map((_, i) => Math.abs(i - near) < 2 && <mesh key={i} rotation-x={-Math.PI / 2} position={[0, 0.004, -i * STEP]}><planeGeometry args={[half * 2.8, 7]} /><meshBasicMaterial map={glowMap} color={light} transparent opacity={0.35} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} /></mesh>)}
    {[-1, 1].map((s) => <group key={s} position={[s * Math.min(1.25, half * 0.55), 0.01, mid]} rotation-x={-Math.PI / 2}>
      <mesh><planeGeometry args={[0.022, long]} /><meshBasicMaterial color={light.clone().multiplyScalar(LITE ? 1 : 2.4)} toneMapped={false} /></mesh>
      <mesh position-z={-0.002}><planeGeometry args={[0.5, long]} /><meshBasicMaterial map={glowMap} color={light} transparent opacity={0.5} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} /></mesh>
    </group>)}
  </>;
}

export default function Hall(props: React.ComponentProps<typeof Scene>) {
  return <Canvas flat dpr={[1, LITE ? 1.5 : 2]} camera={{ fov: FOV, near: 0.1, far: 60, position: [0, EYE, AWAY] }} gl={{ antialias: true, powerPreference: "high-performance" }} aria-hidden="true"><Scene {...props} /></Canvas>;
}

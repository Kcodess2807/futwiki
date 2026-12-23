// "How the game works" in 3D: a pitch drawn in light. The same 22 players, beams of light like the clubs on the planet, walk to new places for every topic.
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { glowPass } from "../scene/glow";
import { LITE, reducedMotion as still } from "../scene/quality";
import { cutout, label, tidy, Sheet } from "./Hall";

const RED = "#ff4a50", SKY = "#6db4ff", GOLD = "#ffd34d", WHITE = "#ffffff", FOV = 32;
type Player = [x: number, y: number, tone: string, tag?: string] | null; // metres on a pitch of 105 by 68, seen from above
interface Topic { players: Player[]; tags?: [string, number, number, number?][] /* words on the grass: x, y, height */; cam: [far: number, tilt: number, turn: number, aim?: number /* how far along the pitch to look, from its middle */]; tell: string }

const line = (tone: string, flip: boolean, tagged = false): Player[] => ([[5, 34], [22, 10], [19, 26], [19, 42], [22, 58], [36, 18], [33, 34], [36, 50], [49, 12], [47, 34], [49, 56]] as const).map(([x, y], i) => [flip ? 105 - x : x, y, tone, tagged && i === 0 ? "Goalkeeper" : undefined]);
export const TOPICS: Record<string, Topic> = {
  match: { players: [...line(RED, false, true), ...line(SKY, true)], tags: [["Penalty area", 10, 62], ["Penalty area", 95, 62]], cam: [21, 38, -14], tell: "A pitch with two teams of eleven, one in red and one in blue, a goalkeeper in front of each goal and a penalty area around it." },
  offside: { players: [[101, 34, SKY, "Goalkeeper"], [84, 47, SKY, "Second-last"], [72, 10, SKY], [58, 42, RED, "Passes"], [92, 20, RED, "Offside"], [84, 62, RED, "Level: fine"]], cam: [14, 48, -6, 2.5], tell: "A golden line runs across the pitch level with the second-last opponent. An attacker beyond it when the ball is passed is offside. One level with it is not." },
  cards: { players: [], tags: [["A warning", 38, 34, 4.15], ["Sent off", 67, 34, 4.15]], cam: [17, 14, 0], tell: "A yellow card, a warning, and a red card, sent off." },
  positions: { players: [[6, 34, GOLD, "Goalkeeper"], [28, 9, SKY], [25, 26, SKY], [25, 42, SKY], [28, 59, SKY], [52, 16, WHITE], [48, 34, WHITE], [52, 52, WHITE], [80, 10, RED], [84, 34, RED], [80, 58, RED]], tags: [["4 defenders", 27, 77], ["3 midfielders", 52, 77], ["3 forwards", 80, 77]], cam: [20, 40, -8], tell: "A 4-3-3 formation: one goalkeeper, four defenders, three midfielders and three forwards." },
  table: { players: [], tags: [["7 points", 15, 34, 4.45], ["6 points", 40, 34, 3.9], ["6 points", 65, 34, 3.9], ["0 points", 90, 34, 0.75], ["Reds", 15, 52], ["Blues", 40, 52], ["Greens", 65, 52], ["Whites", 90, 52]], cam: [19, 20, -10], tell: "Four columns of light, as tall as the points of four invented clubs." },
  calendar: { players: [], cam: [19, 6, 0], tell: "A European season: the league from August to May, continental matches from September to May, and breaks for national teams in autumn, in March and in summer." },
  transfers: { players: [...[[14, 16], [10, 34], [14, 52], [26, 26], [26, 44]].map(([x, y]) => [x, y, RED] as Player), ...[[91, 16], [95, 34], [91, 52], [79, 26], [79, 44]].map(([x, y]) => [x, y, SKY] as Player)], tags: [["Selling club", 18, 66], ["Buying club", 87, 66]], cam: [20, 32, 0], tell: "A player moves from the selling club to the buying club, and a fee goes the other way." },
  country: { players: [], tags: [["Club", 30, 40, 4.55], ["Country", 75, 40, 4.55]], cam: [18, 12, 0], tell: "The same player twice: Bukayo Saka in the shirt of Arsenal and in the shirt of England." },
};
const at = (x: number, y: number, h = 0) => new THREE.Vector3((x - 52.5) / 10, h, (y - 34) / 10);

const fade = (() => { const c = document.createElement("canvas"); c.width = 4; c.height = 128; const g = c.getContext("2d")!, d = g.createLinearGradient(0, 0, 0, 128); d.addColorStop(0, "rgb(255 255 255 / 0)"); d.addColorStop(1, "#fff"); g.fillStyle = d; g.fillRect(0, 0, 4, 128); return new THREE.CanvasTexture(c); })();
const pool = (() => { const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d")!, d = g.createRadialGradient(64, 64, 0, 64, 64, 64); d.addColorStop(0, "rgb(255 255 255 / .9)"); d.addColorStop(0.3, "rgb(255 255 255 / .3)"); d.addColorStop(1, "rgb(255 255 255 / 0)"); g.fillStyle = d; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
const lit = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false } as const;

/** Words that always face the visitor. */
const Tag = ({ text, at: [x, y, z], h = 0.62 }: { text: string; at: [number, number, number]; h?: number }) => {
  const ref = useRef<THREE.Group>(null); useFrame(({ camera }) => ref.current?.quaternion.copy(camera.quaternion));
  return <group ref={ref} position={[x, y, z]} renderOrder={5}><Sheet map={() => label([[text, 104]])} h={h} at={[0, 0, 0]} /></group>;
};

function Marks() {
  const parts = useMemo(() => {
    const m = new THREE.MeshBasicMaterial({ color: new THREE.Color("#dfffea").multiplyScalar(LITE ? 0.85 : 1.15), toneMapped: false }), g = new THREE.Group(), w = 0.035;
    const bar = (x: number, y: number, dx: number, dy: number) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(dx / 10 + w, dy / 10 + w), m); p.rotation.x = -Math.PI / 2; p.position.copy(at(x, y, 0.006)); g.add(p); };
    const box = (x0: number, y0: number, x1: number, y1: number) => { bar((x0 + x1) / 2, y0, x1 - x0, 0); bar((x0 + x1) / 2, y1, x1 - x0, 0); bar(x0, (y0 + y1) / 2, 0, y1 - y0); bar(x1, (y0 + y1) / 2, 0, y1 - y0); };
    box(0, 0, 105, 68); bar(52.5, 34, 0, 68); for (const s of [0, 1]) { const f = (x: number) => (s ? 105 - x : x); box(Math.min(f(0), f(16.5)), 13.8, Math.max(f(0), f(16.5)), 54.2); box(Math.min(f(0), f(5.5)), 24.8, Math.max(f(0), f(5.5)), 43.2); }
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.915 - w / 2, 0.915 + w / 2, 72), m); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.006; g.add(ring);
    for (const s of [0, 105]) for (const [y, h, dy] of [[30.3, 0.122, 0], [37.7, 0.122, 0], [34, 0.244, 7.4]]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.04, dy ? 0.04 : 0.244, dy / 10 + 0.04), m); p.position.copy(at(s, y, h)); g.add(p); }
    return g;
  }, []);
  return <primitive object={parts} />;
}

/** One player. When the topic changes it walks to its new place, or goes out. */
function Beam({ spot, start }: { spot: Player; start: Player }) {
  const ref = useRef<THREE.Group>(null), beam = useRef<THREE.MeshBasicMaterial>(null), disc = useRef<THREE.MeshBasicMaterial>(null), now = useRef({ on: 0, p: at(...((spot ?? start ?? [52.5, 34]).slice(0, 2) as [number, number])), c: new THREE.Color((spot ?? start)?.[2]) });
  const goal = useMemo(() => spot && { p: at(spot[0], spot[1]), c: new THREE.Color(spot[2]) }, [spot]);
  useFrame((_, step) => {
    const n = now.current, k = still.matches ? 1 : Math.min(1, Math.min(step, 0.05) * 3.4);
    n.on += ((goal ? 1 : 0) - n.on) * k; if (goal) { n.p.lerp(goal.p, k); n.c.lerp(goal.c, k); }
    ref.current!.visible = n.on > 0.01; ref.current!.position.copy(n.p); beam.current!.color.copy(n.c).multiplyScalar(n.on * (n.c.g > 0.9 ? 0.8 : 1.5)); disc.current!.color.copy(n.c).multiplyScalar(n.on);
  });
  return <group ref={ref}>
    <mesh position-y={0.55}><cylinderGeometry args={[0.055, 0.1, 1.1, 14, 1, true]} /><meshBasicMaterial ref={beam} map={fade} side={THREE.DoubleSide} {...lit} /></mesh>
    <mesh rotation-x={-Math.PI / 2} position-y={0.012}><planeGeometry args={[1.05, 1.05]} /><meshBasicMaterial ref={disc} map={pool} {...lit} /></mesh>
    {spot?.[3] && <Tag key={spot[3]} text={spot[3]} at={[0, 1.36, 0]} />}
  </group>;
}

/** Something moving between places over and over: `way` gives its place for a time from 0 to 1. */
function Mover({ way, tone, tag, size = 0.11, every = 3.4 }: { way: (t: number) => THREE.Vector3; tone: string; tag?: string; size?: number; every?: number }) {
  const ref = useRef<THREE.Group>(null), t = useRef(0);
  useFrame((_, dt) => { t.current = still.matches ? 0.5 : (t.current + Math.min(dt, 0.05) / every) % 1; ref.current!.position.copy(way(t.current)); });
  return <group ref={ref}><mesh><sphereGeometry args={[size, 24, 16]} /><meshBasicMaterial color={new THREE.Color(tone).multiplyScalar(1.6)} toneMapped={false} /></mesh><mesh><planeGeometry args={[size * 9, size * 9]} /><meshBasicMaterial map={pool} color={tone} opacity={0.5} {...lit} /></mesh>{tag && <Tag text={tag} at={[0, size + 0.32, 0]} />}</group>;
}
const glide = (t: number, from = 0.15, to = 0.75) => THREE.MathUtils.smootherstep(t, from, to);
const arc = (a: THREE.Vector3, b: THREE.Vector3, high: number) => (t: number) => { const k = glide(t), p = a.clone().lerp(b, k); p.y += Math.sin(Math.PI * k) * high; return p; };

function Column({ x, h, tone }: { x: number; h: number; tone: string }) {
  const ref = useRef<THREE.Mesh>(null), k = useRef(still.matches ? 1 : 0);
  useFrame((_, dt) => { k.current += (1 - k.current) * Math.min(1, dt * 3); const s = Math.max(0.02, h * k.current); ref.current!.scale.y = s; ref.current!.position.y = s / 2; });
  return <group position={at(x, 34)}><mesh ref={ref}><boxGeometry args={[1.1, 1, 1.1]} /><meshBasicMaterial color={tone} transparent opacity={0.82} toneMapped={false} /></mesh><mesh rotation-x={-Math.PI / 2} position-y={0.012}><planeGeometry args={[4, 4]} /><meshBasicMaterial map={pool} color={tone} {...lit} /></mesh></group>;
}
function Card({ x, tone, turn }: { x: number; tone: string; turn: number }) {
  const ref = useRef<THREE.Group>(null); useFrame(({ clock }) => { if (!still.matches) ref.current!.rotation.y = turn + Math.sin(clock.elapsedTime * 0.7 + x) * 0.22; });
  return <group ref={ref} position={at(x, 34)} rotation-y={turn}><mesh position-y={2.05}><boxGeometry args={[2.3, 3.3, 0.06]} /><meshBasicMaterial color={tone} toneMapped={false} /></mesh><mesh rotation-x={-Math.PI / 2} position-y={0.012}><planeGeometry args={[6, 5]} /><meshBasicMaterial map={pool} color={tone} {...lit} /></mesh></group>;
}
const MONTHS = ["Aug", "Sep", "Oct", "Nov", "Dec", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul"];
const Year = () => { const bar = (from: number, n: number, y: number, tone: string) => <mesh key={`${from}${y}`} position={[(from + n / 2 - 6) * 0.86, y, 0]}><boxGeometry args={[n * 0.86 - 0.08, 0.5, 0.12]} /><meshBasicMaterial color={tone} toneMapped={false} /></mesh>;
  return <>{[bar(0, 10, 3.35, "#e9eef6"), bar(1, 9, 2.2, SKY), ...[[1.3, 0.4], [2.3, 0.4], [3.3, 0.4], [7.3, 0.4], [10, 2]].map(([a, n]) => bar(a, n, 1.05, GOLD))]}
    {([["League", 3.8], ["Continental", 2.65], ["National teams", 1.5]] as const).map(([t, y]) => <Tag key={t} text={t} at={[0, y + 0.02, 0.1]} h={0.68} />)}{MONTHS.map((m, i) => <Tag key={m} text={m} at={[(i - 5.5) * 0.86, 0.45, 0.1]} h={0.6} />)}</>; };

/** What only one topic has. */
function Extras({ id }: { id: string }) {
  switch (id) {
    case "match": return <Mover tone={WHITE} every={9} way={(t) => { const p = [at(47, 34), at(49, 12), at(83, 10), at(86, 34), at(105, 34)], k = t * 4.6, i = Math.min(3, Math.floor(k)), f = glide(Math.min(1, k - i), 0.1, 0.9), v = p[i].clone().lerp(p[i + 1], f); v.y = 0.12 + Math.sin(Math.PI * f) * 0.5; return v; }} />;
    case "offside": return <><Mover tone={WHITE} way={arc(at(59.5, 41, 0.12), at(91, 21.5, 0.12), 1)} /><mesh position={at(84, 34, 0.55)} rotation-y={Math.PI / 2}><planeGeometry args={[6.8, 1.1]} /><meshBasicMaterial map={fade} color={GOLD} opacity={0.5} side={THREE.DoubleSide} {...lit} /></mesh><mesh position={at(84, 34, 0.014)} rotation-x={-Math.PI / 2}><planeGeometry args={[0.05, 6.8]} /><meshBasicMaterial color={new THREE.Color(GOLD).multiplyScalar(1.5)} toneMapped={false} /></mesh></>;
    case "cards": return <><Card x={38} tone="#ffd21c" turn={0.22} /><Card x={67} tone="#f0262e" turn={-0.22} /></>;
    case "table": return <><Column x={15} h={3.9} tone={RED} /><Column x={40} h={3.34} tone="#3f8cff" /><Column x={65} h={3.34} tone="#35c46f" /><Column x={90} h={0.12} tone={WHITE} /></>;
    case "calendar": return <Year />;
    case "transfers": return <><Mover tone={GOLD} tag="Player" size={0.15} every={4.6} way={arc(at(30, 30, 0.2), at(75, 30, 0.2), 2.3)} /><Mover tone="#58e08a" tag="Fee" every={4.6} way={arc(at(75, 48, 0.15), at(30, 48, 0.15), 0.9)} /></>;
    case "country": return <>{[["saka-ars", 30, 0.2], ["saka-eng", 75, -0.2]].map(([f, x, turn]) => <group key={f} position={at(x as number, 40)}><Sheet map={() => cutout(f as string, f === "saka-eng")} h={4.1} at={[0, 2.06, 0]} turn={turn as number} /><mesh rotation-x={-Math.PI / 2} position-y={0.012}><planeGeometry args={[5, 4]} /><meshBasicMaterial map={pool} color={f === "saka-ars" ? RED : WHITE} opacity={0.6} {...lit} /></mesh></group>)}</>;
    default: return null;
  }
}

function Scene({ id }: { id: string }) {
  const { gl, scene, camera, size } = useThree(), cam = camera as THREE.PerspectiveCamera, tall = size.width / size.height < 0.8, topic = TOPICS[id];
  const glow = useMemo(() => (LITE ? null : glowPass(gl, scene, cam, 0.42, 0.5, 1.02)), []), eye = useRef<number[]>(null), look = useRef({ x: 0, y: 0, sx: 0, sy: 0 });
  useEffect(() => { glow?.setPixelRatio(gl.getPixelRatio()); glow?.setSize(size.width, size.height); cam.setViewOffset(size.width, size.height, tall ? 0 : size.width * -0.19, tall ? size.height * 0.22 : size.height * -0.02, size.width, size.height); }, [size, glow]); // the words have the left side, or the lower half of a phone
  useEffect(() => () => { glow?.dispose(); tidy(); }, []);
  useEffect(() => { const move = (e: PointerEvent) => { if (e.pointerType === "mouse") { look.current.x = e.clientX / innerWidth - 0.5; look.current.y = e.clientY / innerHeight - 0.5; } }; addEventListener("pointermove", move); return () => removeEventListener("pointermove", move); }, []);
  const wide = (tall ? 0.94 : 0.58) * (size.width / size.height), far = topic.cam[0] * Math.max(0.92, (tall ? 1.12 : 1.02) / wide); // as far back as it takes to see the whole pitch
  useFrame((_, step) => {
    const dt = Math.min(step, 0.05), l = look.current, goal = [far, topic.cam[1], topic.cam[2], topic.cam[3] ?? 0], k = still.matches ? 1 : 1 - Math.exp(-dt * 2.6);
    if (!eye.current) eye.current = still.matches ? goal : [far * 1.35, topic.cam[1] + 16, topic.cam[2] - 24, goal[3]];
    const e = eye.current; for (let i = 0; i < 4; i++) e[i] += (goal[i] - e[i]) * k;
    if (!still.matches) { l.sx += (l.x - l.sx) * Math.min(1, dt * 3); l.sy += (l.y - l.sy) * Math.min(1, dt * 3); }
    const up = THREE.MathUtils.degToRad(e[1] + l.sy * 8), round = THREE.MathUtils.degToRad(e[2] + l.sx * 16), high = topic.cam[1] < 25 ? 2 : 0.4;
    cam.position.set(e[3] + Math.sin(round) * Math.cos(up) * e[0], high + Math.sin(up) * e[0], Math.cos(round) * Math.cos(up) * e[0]); cam.lookAt(e[3], high, 0);
    glow?.render(dt);
  }, glow ? 1 : 0);
  return <>
    <color attach="background" args={["#02050a"]} />
    <mesh rotation-x={-Math.PI / 2} position-y={-0.01}><planeGeometry args={[26, 18]} /><meshBasicMaterial map={pool} color="#0f7a46" opacity={0.75} {...lit} /></mesh>
    <Marks />
    {Array.from({ length: 22 }, (_, i) => <Beam key={i} spot={topic.players[i] ?? null} start={TOPICS.match.players[i]} />)}
    <group key={id}><Extras id={id} />{topic.tags?.map(([t, x, y, h], i) => <Tag key={i} text={t} at={at(x, y, h ?? 0.3).toArray()} h={h ? 0.8 : 0.62} />)}</group>
  </>;
}

export default function Pitch({ id }: { id: string }) {
  return <Canvas flat dpr={[1, LITE ? 1.5 : 2]} camera={{ fov: FOV, near: 0.1, far: 120 }} gl={{ antialias: true, powerPreference: "high-performance" }} role="img" aria-label={TOPICS[id].tell}><Scene id={id} /></Canvas>;
}

// A club's museum: a real hall (a 360° photograph wrapped on a box of the same size) with the exhibits of one stop at a time standing in it.
import { Environment } from "@react-three/drei";
import { useFrame, useLoader, useThree } from "@react-three/fiber";
import type { CameraControls } from "@react-three/drei";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import { HDRLoader } from "three/examples/jsm/loaders/HDRLoader.js";
import { ink } from "../club";
import { metalOf, tour, type Exhibit, type Room } from "../museum";
import { graph, useAtlas } from "../store";
import { LITE, reducedMotion } from "./quality";
import { canvas, canvasTexture, chestGeometry, cupGeometry, knitTexture, monogramTexture, shirtGeometry, sleeveGeometry } from "./shapes";
import { M } from "./Stadium";

const BASE = import.meta.env.BASE_URL + "museum/";
/** The hall in metres, measured from the corners in the photo. The picture was taken at the origin, 1.6 m above the floor. */
const HALL = { x: [-3.65, 3.75], z: [-5.23, 9.7], top: 4.5, eye: 1.6 };

function hallGeometry() {
  const U = 240, V = 120, pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let j = 0; j <= V; j++) for (let i = 0; i <= U; i++) {
    const lon = (i / U - 0.5) * Math.PI * 2, lat = (j / V - 0.5) * Math.PI;
    const dx = Math.cos(lat) * Math.cos(lon), dy = Math.sin(lat), dz = Math.cos(lat) * Math.sin(lon);
    const t = Math.min(dy < 0 ? HALL.eye / -dy : dy > 0 ? (HALL.top - HALL.eye) / dy : 99, dx ? HALL.x[+(dx > 0)] / dx : 99, dz ? HALL.z[+(dz > 0)] / dz : 99) * M;
    pos.push(dx * t, HALL.eye * M + dy * t, dz * t); uv.push(i / U, j / V);
    if (i < U && j < V) { const a = j * (U + 1) + i, b = a + U + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return g;
}

/** In the raw light the windows are deep blue and the lamps orange. The eye, and the photo, even that out, so the exhibits get mostly white light. */
function evenOut(t: THREE.DataTexture) {
  const d = t.image.data as Float32Array;
  if (!t.userData.even) for (let i = 0; i < d.length; i += 4) { const g = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; for (let k = 0; k < 3; k++) d[i + k] = g + (d[i + k] - g) * 0.3; }
  t.userData.even = true; t.mapping = THREE.EquirectangularReflectionMapping; t.needsUpdate = true;
}

/** Where each room's exhibits stand and which way they face, in metres and radians. The visitor looks back at them from `eye`. */
const SPOT: Record<Room, { at: [number, number]; turn: number; back: number }> = {
  Backstory: { at: [-1.5, -1.1], turn: Math.PI / 2 - 0.12, back: 3.7 },
  "Glory days": { at: [0.1, 3.6], turn: Math.PI, back: 4.4 },
  Rivals: { at: [0, -2.7], turn: 0, back: 4.2 },
  Connections: { at: [-0.4, 5], turn: Math.PI - 0.1, back: 4.6 },
};

export default function Museum() {
  const id = useAtlas((s) => s.selected)!, step = useAtlas((s) => s.museum)!;
  const { stops } = useMemo(() => tour(graph, id), [id]), stop = stops[Math.min(step, stops.length - 1)], spot = SPOT[stop.room];
  const light = useLoader(HDRLoader, BASE + "light-1k.hdr", (l) => { (l as HDRLoader).setDataType(THREE.FloatType); });
  useMemo(() => evenOut(light), [light]);
  const [room, setRoom] = useState(9), geometry = useMemo(hallGeometry, []), [photo, setPhoto] = useState<THREE.Texture>();
  const { controls, size, setEvents } = useThree(), first = useRef(true);
  useEffect(() => {
    let live = true, best = 0;
    const load = new THREE.ImageBitmapLoader().setOptions({ imageOrientation: "flipY" }), show = (rank: number) => (image: ImageBitmap) => {
      if (!live || rank < best) return image.close();
      best = rank;
      const t = new THREE.Texture(image); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true; setPhoto(t);
    };
    load.load(BASE + "hall-4k.webp", show(1));
    if (!LITE) load.load(BASE + "hall-8k.webp", show(2));
    return () => { live = false; };
  }, []);
  useEffect(() => () => { photo?.dispose(); }, [photo]);
  useEffect(() => { setEvents({ enabled: false }); return () => setEvents({ enabled: true }); }, [setEvents]); // nothing on the pitch can be clicked from in here

  useEffect(() => {
    const c = controls as unknown as CameraControls | null;
    if (!c) return;
    const phone = size.width < 720, tall = size.width < size.height, lens = c.camera as THREE.PerspectiveCamera;
    lens.fov = tall ? 62 : 44; lens.updateProjectionMatrix();
    const back = spot.back + (tall ? 0.7 : 0);
    const [x, z] = spot.at, sx = Math.sin(spot.turn), sz = Math.cos(spot.turn);
    const eye = [x + sx * back, 1.62, z + sz * back], look = [x, tall ? 0.95 : 1.12, z];
    // Never through a wall.
    eye[0] = THREE.MathUtils.clamp(eye[0], HALL.x[0] + 0.5, HALL.x[1] - 0.5); eye[2] = THREE.MathUtils.clamp(eye[2], HALL.z[0] + 0.5, HALL.z[1] - 0.5);
    const glide = !first.current && !reducedMotion.matches, dist = Math.hypot(eye[0] - look[0], eye[1] - look[1], eye[2] - look[2]) * M;
    const tan = Math.tan((lens.fov / 2) * (Math.PI / 180)), panel = document.querySelector(".card")?.getBoundingClientRect();
    c.minDistance = dist * 0.55; c.maxDistance = dist * 1.05; c.maxPolarAngle = 1.56; c.minAzimuthAngle = -Infinity; c.maxAzimuthAngle = Infinity;
    void c.setLookAt(eye[0] * M, eye[1] * M, eye[2] * M, look[0] * M, look[1] * M, look[2] * M, glide);
    const right = phone ? 0 : Math.min(434, size.width * 0.4), bottom = phone && panel ? Math.min(size.height * 0.58, size.height - panel.top) : 0;
    setRoom(((size.width - right) / size.width) * tan * (size.width / size.height) * (dist / M) * 0.88); // half the free width at the exhibit, in metres
    void c.setFocalOffset((right / size.width) * tan * (size.width / size.height) * dist, ((bottom - 60) / size.height) * tan * dist, 0, glide);
    first.current = false;
    // Looking around is welcome, walking out through a wall is not.
    const a = c.getSpherical(new THREE.Spherical(), true).theta;
    const limit = setTimeout(() => { c.minAzimuthAngle = a - 0.5; c.maxAzimuthAngle = a + 0.5; }, glide ? 2500 : 0);
    return () => clearTimeout(limit);
  }, [controls, size, spot, stop]);
  useEffect(() => () => {
    const c = controls as unknown as CameraControls | null;
    if (c) { c.minDistance = 14; c.maxDistance = 420; c.maxPolarAngle = 1.47; c.minAzimuthAngle = -Infinity; c.maxAzimuthAngle = Infinity; }
  }, [controls]);

  return (
    <>
      <color attach="background" args={["#4d5f50"]} />
      <Environment map={light} environmentIntensity={0.75} />
      <mesh geometry={geometry} visible={!!photo} raycast={() => null}><meshBasicMaterial key={photo?.uuid ?? "none"} map={photo} side={THREE.DoubleSide} toneMapped={false} /></mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.05, 2.2 * M]} receiveShadow raycast={() => null}><planeGeometry args={[7.3 * M, 14.8 * M]} /><shadowMaterial transparent opacity={0.34} /></mesh>
      {photo && <Rise key={stop.exhibit.kind + stop.room + id + step} at={spot.at} turn={spot.turn} fit={Math.min(1, room / halfOf(stop.exhibit))}><Show exhibit={stop.exhibit} club={id} /></Rise>}
    </>
  );
}

/** Half the width of an exhibit, so a wide shelf still fits a narrow screen. */
const rowOf = (n: number) => Math.max(n > 6 ? Math.ceil(n / 2) : n, 2) * 0.52 + 0.1;
const halfOf = (e: Exhibit) => e.kind === "cups" ? (rowOf(e.cups.length) + 1.05) / 2 : e.kind === "shirt" ? 1.25 : e.kind === "duel" ? 1.6 : e.kind === "shirts" ? (e.ids.length + 1) * 0.39 : (e.names.length + 1) * 0.42;

/** A new exhibit settles into place instead of popping in. Everything inside is in metres. */
function Rise({ at, turn, fit, children }: { at: [number, number]; turn: number; fit: number; children: ReactNode }) {
  const ref = useRef<THREE.Group>(null), t = useRef(reducedMotion.matches ? 1 : 0);
  useFrame((_, dt) => {
    t.current = Math.min(1, t.current + Math.min(dt, 0.05) * 1.7);
    const e = 1 - (1 - t.current) ** 3;
    ref.current?.scale.set(M * fit, M * fit * Math.max(0.001, e), M * fit);
  });
  return <group ref={ref} position={[at[0] * M, 0, at[1] * M]} rotation-y={turn} scale={M}>{children}</group>;
}

// ---- furniture ----
const WHITE = new THREE.MeshStandardMaterial({ color: "#efece4", roughness: 0.55 });
const DARK = new THREE.MeshStandardMaterial({ color: "#2a211b", roughness: 0.42 });
const BRASS = new THREE.MeshStandardMaterial({ color: "#c9a45c", metalness: 1, roughness: 0.32 });
const GLASS = new THREE.MeshPhysicalMaterial({ color: "#ffffff", transparent: true, opacity: 0.1, roughness: 0.03, metalness: 0, envMapIntensity: 2.2, side: THREE.DoubleSide, depthWrite: false });
const SHIRT = shirtGeometry(), SLEEVES = sleeveGeometry(), CHEST = chestGeometry(), CUP = cupGeometry();
let knit: THREE.Texture | undefined;

function Box({ size, at, mat = WHITE }: { size: [number, number, number]; at: [number, number, number]; mat?: THREE.Material }) {
  return <mesh position={at} material={mat} castShadow={mat !== GLASS} receiveShadow={mat !== GLASS}><boxGeometry args={size} /></mesh>;
}

/** Lettering on a flat board or plate. `lines` run from top to bottom: text, size as a share of the height, weight. */
function Plate({ w, h, at, tilt = 0, back, fore, lines }: { w: number; h: number; at: [number, number, number]; tilt?: number; back: string; fore: string; lines: [string, number, number][] }) {
  const key = lines.join("|");
  const map = useMemo(() => {
    const H = h > 0.3 ? 640 : 160, W = Math.round((H * w) / h), [c, g] = canvas(W, H);
    g.fillStyle = back; g.fillRect(0, 0, W, H); g.fillStyle = fore; g.textAlign = "center"; g.textBaseline = "middle";
    const total = lines.reduce((s, l) => s + l[1] * 1.22, 0);
    let y = (H - total * H) / 2;
    for (const [text, share, weight] of lines) {
      let px = share * H;
      g.font = `${weight} ${px}px "Inter Variable", sans-serif`;
      const wide = g.measureText(text).width;
      if (wide > W * 0.88) { px *= (W * 0.88) / wide; g.font = `${weight} ${px}px "Inter Variable", sans-serif`; }
      g.fillText(text, W / 2, y + share * H * 0.61); y += share * H * 1.22;
    }
    return canvasTexture(c);
  }, [w, h, back, fore, key]);
  useEffect(() => () => map.dispose(), [map]);
  return <mesh position={at} rotation-x={-tilt}><planeGeometry args={[w, h]} /><meshStandardMaterial map={map} roughness={0.55} /></mesh>;
}

/** A club's shirt on a stand. `size` is its height in metres. A rival outside the atlas has no known colours and gets grey. */
function Shirt({ club, size = 0.78, at = [0, 0, 0], turn = 0 }: { club: string; size?: number; at?: [number, number, number]; turn?: number }) {
  const node = graph.byId.get(club), colours = node?.kind === "club" ? node.colours?.value : undefined, name = node?.name ?? club;
  const main = colours?.[0] ?? "#9AA5A0", map = useMemo(() => monogramTexture(name, main), [name, main]);
  useEffect(() => () => map.dispose(), [map]);
  knit ??= knitTexture();
  const cloth = (colour: string) => <meshStandardMaterial color={colour} bumpMap={knit} bumpScale={0.6} roughness={0.8} side={THREE.DoubleSide} />;
  return (
    <group position={at} rotation-y={turn}>
      <group position-y={size * 0.62} scale={size / 1.9}>
        <mesh geometry={SHIRT} castShadow receiveShadow>{cloth(main)}</mesh>
        <mesh geometry={SLEEVES} castShadow>{cloth(colours?.[1] ?? main)}</mesh>
        <mesh geometry={CHEST}><meshStandardMaterial map={map} transparent depthWrite={false} roughness={0.7} polygonOffset polygonOffsetFactor={-2} /></mesh>
      </group>
      <mesh position-y={size * 0.1} material={BRASS} castShadow><cylinderGeometry args={[0.012, 0.012, size * 0.3, 16]} /></mesh>
      <mesh position-y={0.01} material={BRASS} castShadow><cylinderGeometry args={[0.13, 0.14, 0.02, 40]} /></mesh>
    </group>
  );
}

function Plinth({ x, z = 0, w = 0.6, h = 0.9, mat = WHITE }: { x: number; z?: number; w?: number; h?: number; mat?: THREE.Material }) {
  return <><Box size={[w, h, w]} at={[x, h / 2, z]} mat={mat} /><Box size={[w + 0.03, 0.05, w + 0.03]} at={[x, 0.025, z]} mat={DARK} /></>;
}
/** A free-standing board on two feet, in the club's colour. */
function Board({ x, w, h, lines, club, turn = 0, z = 0 }: { x: number; w: number; h: number; lines: [string, number, number][]; club: string; turn?: number; z?: number }) {
  const node = graph.byId.get(club), colour = (node?.kind === "club" && node.colours?.value[0]) || "#20303a";
  return (
    <group position={[x, 0, z]} rotation-y={turn}>
      <Box size={[w + 0.06, h + 0.06, 0.05]} at={[0, 0.62 + h / 2, 0]} mat={DARK} />
      <Plate w={w} h={h} at={[0, 0.62 + h / 2, 0.028]} back={colour} fore={ink(colour)} lines={lines} />
      {[-1, 1].map((s) => <group key={s}><Box size={[0.05, 0.62, 0.05]} at={[s * w * 0.4, 0.31, 0]} mat={DARK} /><Box size={[0.06, 0.03, 0.44]} at={[s * w * 0.4, 0.015, 0]} mat={DARK} /></group>)}
    </group>
  );
}

function Cups({ cups, year, club }: { cups: string[]; year: string; club: string }) {
  // Two steps when one row would be too long; the back one stands higher.
  const front = cups.length > 6 ? cups.slice(Math.floor(cups.length / 2)) : cups, behind = cups.length > 6 ? cups.slice(0, Math.floor(cups.length / 2)) : [];
  const gap = 0.52, width = rowOf(cups.length), top = 0.82, high = 1.4;
  const row = (list: string[], y: number, z: number) => list.map((name, i) => {
    const x = (i - (list.length - 1) / 2) * gap, year = name.match(/\d{4}.*$/)?.[0] ?? "", what = name.replace(/ ?\d{4}.*$/, "");
    return (
      <group key={name + i} position={[x, y, z]}>
        <mesh geometry={CUP} position-y={0.98 * 0.2} scale={0.2} rotation-y={0.35 + i * 0.15} castShadow receiveShadow><meshStandardMaterial color={metalOf(name)} metalness={1} roughness={0.17} envMapIntensity={1.3} side={THREE.DoubleSide} /></mesh>
        {name && <Plate w={0.45} h={0.15} at={[0, -0.13, 0.222]} back="#191512" fore="#f0d9a4" lines={year ? [[what, 0.3, 600], [year, 0.36, 750]] : [[what, 0.36, 700]]} />}
      </group>
    );
  });
  return (
    <group position-x={0.5}>
      <Board x={-width / 2 - 0.62} w={0.86} h={0.86} club={club} turn={0.28} z={0.1} lines={[[year, 0.3, 800]]} />
      <Box size={[width, top, 0.44]} at={[0, top / 2, 0]} /><Box size={[width + 0.04, 0.06, 0.48]} at={[0, 0.03, 0]} mat={DARK} />
      {behind.length > 0 && <Box size={[width, high, 0.44]} at={[0, high / 2, -0.45]} />}
      {row(front, top, 0)}{row(behind, high, -0.45)}
    </group>
  );
}

function Show({ exhibit: e, club }: { exhibit: Exhibit; club: string }) {
  switch (e.kind) {
    case "shirt": return (
      <group>
        <Plinth x={0.55} w={0.78} h={0.72} /><Shirt club={club} at={[0.55, 0.72, 0]} turn={-0.12} />
        <Box size={[0.9, 1.08, 0.7]} at={[0.55, 0.72 + 0.54, 0]} mat={GLASS} />
        <Board x={-0.62} w={1.15} h={0.95} club={club} turn={0.16} lines={e.year ? [[e.year, 0.4, 800], [e.line, 0.13, 600]] : [[e.line, 0.2, 750]]} />
      </group>
    );
    case "cups": return <Cups cups={e.cups} year={e.year} club={club} />;
    case "duel": return (
      <group>
        {[club, e.other].map((c, i) => <group key={c}><Plinth x={i ? 1.12 : -1.12} w={0.72} h={0.72} /><Shirt club={c} at={[i ? 1.12 : -1.12, 0.72, 0]} turn={i ? -0.5 : 0.5} /></group>)}
        {e.wins ? <Board x={0} z={-0.2} w={1.3} h={0.82} club="" lines={[[`${e.wins[0]} – ${e.wins[1]}`, 0.36, 800], ["wins", 0.11, 600], [`${e.draws} draws`, 0.13, 600]]} />
          : <Board x={0} z={-0.2} w={0.9} h={0.6} club="" lines={[["v", 0.5, 800]]} />}
      </group>
    );
    case "shirts": {
      const all = [club, ...e.ids], gap = 0.78;
      return <group>{all.map((c, i) => { const x = (i - (all.length - 1) / 2) * gap, mine = i === 0, h = mine ? 0.8 : 0.6; return <group key={c} position={[x, 0, Math.abs(x) * 0.12]}><Plinth x={0} w={0.56} h={h} mat={mine ? DARK : WHITE} /><Shirt club={c} size={0.62} at={[0, h, 0]} turn={-x * 0.12} /></group>; })}</group>;
    }
    case "season": return (
      <group>
        {e.names.map((n, i) => { const x = (i + 1 - e.names.length / 2) * 0.84; return (
          <group key={n} position={[x, 0, 0]}>
            <Plinth x={0} w={0.62} h={0.92} />
            <mesh geometry={CUP} position={[0, 0.92 + 0.98 * 0.28, 0]} scale={0.28} rotation-y={0.4} castShadow receiveShadow><meshStandardMaterial color={i ? (/champions|europa|conference|libertadores|sudamericana/i.test(n) ? "#DCE3EC" : "#D49A66") : "#F0B838"} metalness={1} roughness={0.17} envMapIntensity={1.3} side={THREE.DoubleSide} /></mesh>
            <Plate w={0.56} h={0.18} at={[0, 0.74, 0.312]} back="#191512" fore="#f0d9a4" lines={[[n, 0.32, 650]]} />
          </group>
        ); })}
        <Plinth x={-e.names.length * 0.42} w={0.62} h={0.72} mat={DARK} /><Shirt club={club} size={0.7} at={[-e.names.length * 0.42, 0.72, 0]} turn={0.2} />
      </group>
    );
  }
}

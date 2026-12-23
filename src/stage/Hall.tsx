// Pictures and light shared by the museum, the pitch and the club page.
import { useThree } from "@react-three/fiber";
import { useEffect, useState } from "react";
import * as THREE from "three";
import { graph } from "../store";
import { font } from "./World";

const coloursOf = (id: string) => { const n = graph.byId.get(id); return (n?.kind === "club" && n.colours?.value) || ["#3a4250"]; };
/** The club's colour as light: the first one bright enough to glow, otherwise white. */
export const lightOf = (id: string) => { const c = coloursOf(id).map((h) => new THREE.Color(h)).find((c) => Math.max(c.r, c.g, c.b) > 0.25) ?? new THREE.Color("#fff"); return c.multiplyScalar(1 / Math.max(c.r, c.g, c.b)); };

const made = new Map<string, Promise<THREE.CanvasTexture>>();
const image = async (file: string) => { const i = new Image(); i.src = `${import.meta.env.BASE_URL}photos/${file}.webp`; await i.decode(); return i; };
function finish(c: HTMLCanvasElement) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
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

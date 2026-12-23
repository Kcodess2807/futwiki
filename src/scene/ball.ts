// The ball: a scanned leather football (Poly Haven, CC0), prepared by scripts/ball.cjs. Radius 1.
import { useEffect, useState } from "react";
import * as THREE from "three";

const BASE = `${import.meta.env.BASE_URL}ball/`;
let made: Promise<{ geometry: THREE.BufferGeometry; map: ImageBitmap; bumps: ImageBitmap }> | undefined;
const image = async (f: string) => createImageBitmap(await (await fetch(BASE + f)).blob(), { colorSpaceConversion: "none" });

async function makeBall() {
  made ??= Promise.all([fetch(`${BASE}ball.bin`).then((r) => r.arrayBuffer()), image("leather.webp"), image("bumps.webp")]).then(([b, map, bumps]) => {
    const n = new Uint32Array(b, 0, 1)[0], at = (from: number, size: number) => new THREE.BufferAttribute(new Float32Array(b, 4 + from * n * 4, n * size), size), g = new THREE.BufferGeometry();
    g.setAttribute("position", at(0, 3)); g.setAttribute("normal", at(3, 3)); g.setAttribute("uv", at(6, 2)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(b, 4 + n * 32), 1)); return { geometry: g, map, bumps };
  });
  const { geometry, map, bumps } = await made, sheet = (i: ImageBitmap, colour: boolean) => { const t = new THREE.Texture(i); t.flipY = false; if (colour) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true; return t; };
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ map: sheet(map, true), normalMap: sheet(bumps, false), normalScale: new THREE.Vector2(1.3, 1.3), roughness: 0.55 })); mesh.raycast = () => {}; return mesh;
}

/** Each 3D view gets its own ball; the files are fetched once. */
export function useBall() {
  const [ball, setBall] = useState<Awaited<ReturnType<typeof makeBall>>>();
  useEffect(() => {
    let live = true; const drop = (b: NonNullable<typeof ball>) => { b.material.map!.dispose(); b.material.normalMap!.dispose(); b.material.dispose(); b.geometry.dispose(); }, asked = makeBall();
    asked.then((b) => { if (live) setBall(b); }, (e) => console.warn("The ball did not load.", e));
    return () => { live = false; asked.then(drop, () => {}); };
  }, []);
  return ball;
}

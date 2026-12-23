// A real stadium: one 360° photograph taken from the centre spot, wrapped onto the shape of the ground it shows.
// The pitch lies flat and the four stands lean back, so the picture holds when the camera leaves the spot it was taken from.
// Photo: Orlando Stadium, Poly Haven, CC0 (docs/assets.md). Prepared by scripts/stadium-photo.cjs.
import { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { LITE } from "./quality";

export const M = 9; // scene units per metre: the exhibits stand a little larger than life
const EYE = 1.6 * M; // how high the camera stood
const SIDE = 35.5 * M, END = 53 * M; // centre spot to the foot of the side stands and of the end stands, measured in the photo
const RAKE = 1.9; // how far a stand leans back for each unit it rises
const SKY = 2600;
const BASE = import.meta.env.BASE_URL + "stadium/";

/** The photo is turned so the long stands are in front and behind, with the sun behind the opening view. */
export const TURN = -Math.PI / 2;
/** Towards the sun, as found in the photo (35.5° round, 53° up) and turned with it. */
export const SUN = new THREE.Vector3(Math.cos(0.927) * Math.cos(0.62), Math.sin(0.927), Math.cos(0.927) * Math.sin(0.62)).applyAxisAngle(new THREE.Vector3(0, 1, 0), TURN);
/** The camera has to stay inside the picture: half the width and depth it may use, and how high. */
export const ROOM = { x: END - 60, z: SIDE - 40, y: 230 };

function bowl() {
  const U = 360, V = 180, pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let j = 0; j <= V; j++) for (let i = 0; i <= U; i++) {
    const lon = (i / U - 0.5) * Math.PI * 2, lat = (j / V - 0.5) * Math.PI;
    const dx = Math.cos(lat) * Math.cos(lon), dy = Math.sin(lat), dz = Math.cos(lat) * Math.sin(lon);
    // The nearest of: the grass, a side stand, an end stand, the sky.
    let t = SKY;
    if (dy < 0) t = Math.min(t, EYE / -dy);
    const side = Math.abs(dx) - RAKE * dy, end = Math.abs(dz) - RAKE * dy;
    if (side > 0) t = Math.min(t, (SIDE + RAKE * EYE) / side);
    if (end > 0) t = Math.min(t, (END + RAKE * EYE) / end);
    pos.push(dx * t, EYE + dy * t, dz * t); uv.push(i / U, j / V);
    if (i < U && j < V) { const a = j * (U + 1) + i, b = a + U + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return g;
}

export function Stadium() {
  const geometry = useMemo(bowl, []);
  const [photo, setPhoto] = useState<THREE.Texture>();
  const material = useMemo(() => {
    const grain = new THREE.TextureLoader().load(BASE + "grass.webp");
    grain.wrapS = grain.wrapT = THREE.MirroredRepeatWrapping; grain.anisotropy = 8;
    const m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false, fog: false });
    // Away from the centre spot the photo's grass is stretched thin. A patch of the same turf, repeated, keeps it crisp.
    m.onBeforeCompile = (s) => {
      s.uniforms.grain = { value: grain };
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vAt;").replace("#include <project_vertex>", "#include <project_vertex>\nvAt = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vAt;\nuniform sampler2D grain;")
        .replace("#include <map_fragment>", `#include <map_fragment>
vec2 turf = vAt.xz / ${(4 * M).toFixed(1)}; // two sizes of the same blades: the closer the look, the finer the detail has to be
diffuseColor.rgb *= mix(vec3(1.0), texture2D(grain, turf).rgb * texture2D(grain, turf * 3.3 + 0.37).rgb * 4.0, (1.0 - smoothstep(0.0, 6.0, vAt.y)) * mix(0.5, 0.9, smoothstep(20.0, 160.0, length(vAt.xz))));`);
    };
    return m;
  }, []);
  useEffect(() => {
    // Decoded away from the main thread, so nothing stutters when the large photograph arrives.
    const load = new THREE.ImageBitmapLoader().setOptions({ imageOrientation: "flipY" });
    let live = true, best = 0;
    const show = (rank: number) => (image: ImageBitmap) => {
      if (!live || rank < best) return image.close();
      best = rank;
      const t = new THREE.Texture(image);
      t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true;
      setPhoto((old) => { old?.dispose(); return t; });
    };
    // A small copy at once (index.html asks for it early), then the full photograph; phones and light laptops get half its size.
    load.load(BASE + "pitch-2k.webp", show(1));
    load.load(BASE + (LITE ? "pitch-4k.webp" : "pitch-8k.webp"), show(2));
    return () => { live = false; };
  }, []);
  useEffect(() => { material.map = photo ?? null; material.needsUpdate = true; }, [material, photo]);
  return (
    <>
      <mesh geometry={geometry} material={material} rotation-y={TURN} visible={!!photo} raycast={() => null} />
      {/* The exhibits' shadows fall on the real grass. */}
      <mesh rotation-x={-Math.PI / 2} position-y={0.06} receiveShadow raycast={() => null}><planeGeometry args={[END * 2, SIDE * 2]} /><shadowMaterial transparent opacity={0.4} /></mesh>
    </>
  );
}

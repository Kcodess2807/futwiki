// A club's own ground: the photograph pushed into relief by its measured depth, with the club's name standing in it, behind whatever is nearest.
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { reducedMotion as still } from "../scene/quality";
import { BLANK, picture, seen, word } from "./World";

const REST = 10, RELIEF = 1.7, PW = 128, PH = 96;
/** How far forward the name must stand so that nothing in the photograph covers the readable part of its letters. Only their feet may go behind a roof or a stand. */
export const clearOf = (px: ArrayLike<number>, [left, right, low, high]: [number, number, number, number]) => { let most = 0; for (let y = Math.max(0, Math.floor(low * PH)); y < Math.min(PH, high * PH); y++) for (let x = Math.max(0, Math.floor(left * PW)); x < Math.min(PW, right * PW); x++) most = Math.max(most, px[(y * PW + x) * 4]); /* the picture is stored upside down, so rows count from the bottom */ return most / 255; };
const VERT = `uniform sampler2D depth; uniform float relief; varying vec2 vUv; varying vec2 vAt; void main() { vUv = uv; float d = (texture2D(depth, uv).r - .35) * relief; vec3 p = position; p.xy *= (${REST.toFixed(1)} - d) / ${REST.toFixed(1)}; p.z += d; vec4 c = projectionMatrix * modelViewMatrix * vec4(p, 1.); vAt = c.xy / c.w; gl_Position = c; }`;
/* a little darker than taken, and the club's own colour in the shadows, so white words read on every photograph */
const FRAG = `uniform sampler2D map; uniform vec3 tone; uniform float on; varying vec2 vUv; varying vec2 vAt; void main() { vec3 c = texture2D(map, vUv).rgb; float g = dot(c, vec3(.3, .55, .15)); c = pow(mix(vec3(g), c, .85), vec3(1.4)) * .92; float y = vAt.y * .5 + .5;
  c = mix(c, tone * (.25 + g * .5), .16); c = mix(c, tone * .22, smoothstep(.62, .0, y) * .9); c = mix(c, tone * .2, smoothstep(.82, 1.05, y) * .8); gl_FragColor = vec4(c * on, on); }`;
const NAME = `uniform sampler2D map; uniform float on; varying vec2 vUv; void main() { vec4 c = texture2D(map, vUv) * on; if (c.a < .02) discard; gl_FragColor = c; }`;

function Scene({ file, name, tone, onReady }: { file: string; name: string; tone: string; onReady: () => void }) {
  const { gl, size } = useThree(), tall = size.width / size.height < 0.8, view = seen(), across = (view * size.width) / size.height;
  const [got, setGot] = useState<{ ratio: number; words: number; px: Uint8ClampedArray }>(), on = useRef(0), look = useRef({ x: 0, y: 0, sx: 0, sy: 0 });
  const plate = useMemo(() => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { map: { value: BLANK }, depth: { value: BLANK }, relief: { value: RELIEF }, tone: { value: new THREE.Color(tone) }, on: { value: 0 } } }), []);
  const letters = useMemo(() => new THREE.ShaderMaterial({ vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }", fragmentShader: NAME, uniforms: { map: { value: BLANK }, on: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }), []);
  useEffect(() => {
    let live = true;
    Promise.all([picture(`grounds/${file}`), picture(`grounds/${file}-depth`), word(name, "#fff")]).then(([m, d, w]) => {
      if (!live) return;
      const c = document.createElement("canvas"), g = c.getContext("2d", { willReadFrequently: true })!; c.width = PW; c.height = PH; g.drawImage(d.image as ImageBitmap, 0, 0, PW, PH);
      const i = m.image as ImageBitmap, t = w.image as HTMLCanvasElement; gl.initTexture(m); gl.initTexture(d); plate.uniforms.map.value = m; plate.uniforms.depth.value = d; letters.uniforms.map.value = w;
      setGot({ ratio: i.width / i.height, words: t.width / t.height, px: g.getImageData(0, 0, PW, PH).data }); onReady();
    }, (e) => console.warn("A ground did not load.", e));
    return () => { live = false; plate.dispose(); letters.dispose(); };
  }, []);
  useEffect(() => { const move = (e: PointerEvent) => { if (e.pointerType === "mouse") { look.current.x = e.clientX / innerWidth - 0.5; look.current.y = e.clientY / innerHeight - 0.5; } }; addEventListener("pointermove", move); return () => removeEventListener("pointermove", move); }, []);
  useFrame(({ camera }, step) => {
    const dt = Math.min(step, 0.05), l = look.current, t = performance.now() / 1000, calm = still.matches ? 0 : 1;
    if (got) on.current = still.matches ? 1 : Math.min(1, on.current + dt * 1.3);
    const e = 1 - (1 - on.current) ** 3; plate.uniforms.on.value = e; letters.uniforms.on.value = Math.max(0, e * 1.6 - 0.6);
    l.sx += (calm * (l.x * 1.7 + Math.sin(t * 0.32) * 0.75) - l.sx) * Math.min(1, dt * 3); l.sy += (calm * (-l.y * 0.7 + Math.sin(t * 0.23 + 1) * 0.25) - l.sy) * Math.min(1, dt * 3);
    camera.position.set(l.sx, l.sy + (1 - e) * 1.2, REST + (1 - e) * 3.4 - calm * 0.35 * (1 + Math.sin(t * 0.17))); camera.lookAt(0, 0, 0); // the last metres of the flight
  });
  if (!got) return null;
  const h = Math.max(view, across / got.ratio) * 1.24, w = h * got.ratio, big = Math.min((across * 0.9) / got.words, view * (tall ? 0.42 : 0.34)), up = view * (tall ? 0.24 : 0.2), half = (big * got.words) / w / 2;
  const z = (clearOf(got.px, [0.5 - half, 0.5 + half, 0.5 + (up - big * 0.1) / h, 0.5 + (up + big * 0.5) / h]) - 0.35) * RELIEF + 0.03, near = (REST - z) / REST, high = big * near;
  return <>
    <mesh material={plate} raycast={() => null}><planeGeometry args={[w, h, 260, Math.round(260 / got.ratio)]} /></mesh>
    <mesh material={letters} raycast={() => null} position={[0, up * near, z]} renderOrder={2}><planeGeometry args={[high * got.words, high]} /></mesh>
  </>;
}

export function Ground(props: React.ComponentProps<typeof Scene>) {
  return <Canvas className="ground" flat linear dpr={[1, 2]} camera={{ fov: 35, position: [0, 0, REST], near: 0.1, far: 40 }} gl={{ alpha: true, antialias: true, powerPreference: "high-performance" }} aria-hidden="true"><Scene {...props} /></Canvas>;
}

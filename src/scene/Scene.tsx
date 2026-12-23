import { CameraControls, Environment, Lightformer, PerformanceMonitor } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { use, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { fitCamera, type Role, type Vec3 } from "../nav";
import { graph, select, useAtlas, useView } from "../store";
import { Arcs } from "./Arcs";
import { Nodes, live } from "./Nodes";
import { LITE, reducedMotion } from "./quality";
import { NEAR_SIDE, Stadium } from "./Stadium";

const FOV = 42;
const PHONE = 720; // matches the breakpoint in styles.css

/** Flies to frame the selected node and what it unfolds into, clear of the info card. */
function Flight() {
  const controls = useRef<CameraControls>(null);
  const fade = useRef(0);
  const { size, gl } = useThree();
  const selected = useAtlas((s) => s.selected);
  const { frame } = useView();
  const first = useRef(true);

  useEffect(() => {
    const c = controls.current;
    if (!c) return;
    const node = selected ? graph.byId.get(selected) : undefined;
    const points: Vec3[] = frame.map((id) => graph.byId.get(id)!.pos);
    const phone = size.width < PHONE;
    // Part of the screen the card or the intro covers.
    const right = node && !phone ? Math.min(434, size.width * 0.4) : 0;
    const panel = document.querySelector(".card, .intro")?.getBoundingClientRect();
    const bottom = panel && (phone || !node) ? Math.min(size.height * 0.58, size.height - panel.top) : 0;
    const top = 70;
    const tanV = Math.tan((FOV / 2) * (Math.PI / 180)), tanH = tanV * (size.width / size.height);
    const tall = size.width < size.height;
    const cam = fitCamera(points, node ? [0, tall ? 0.62 : 0.3, 1] : [0, tall ? 0.62 : 0.34, 1], (tanH * (size.width - right)) / size.width,
      (tanV * (size.height - top - bottom)) / size.height, points.length === 1 ? 15 : 8);
    const dx = (right / size.width) * tanH * cam.dist, dy = ((bottom - top) / size.height) * tanV * cam.dist;

    const jump = first.current || reducedMotion.matches;
    const go = () => {
      void c.setLookAt(...cam.position, ...cam.target, !jump);
      void c.setFocalOffset(dx, dy, 0, !jump);
    };
    if (reducedMotion.matches && !first.current) { // a short fade instead of a flight
      const el = gl.domElement;
      el.style.transition = "opacity .15s"; el.style.opacity = "0";
      clearTimeout(fade.current);
      fade.current = window.setTimeout(() => { go(); el.style.opacity = "1"; }, 160);
    } else go();
    first.current = false;
  }, [selected, frame, size, gl]);

  return <CameraControls ref={controls} makeDefault smoothTime={0.55} minDistance={14} maxDistance={620} maxPolarAngle={1.45} />;
}

const RANK: Record<Role, number> = { selected: 0, linked: 1, child: 1, pillar: 1, ancestor: 2, sibling: 3 };
const MAX_LABELS = 40;
/** Among equals, countries covered in depth get their label first. */
const minor = (id: string) => { const n = graph.byId.get(id)!; return n.kind === "association" && n.depth === "listed" ? 1 : 0; };

/** Moves the HTML labels each frame and hides any that would overlap a more important one. */
function LabelDriver() {
  const { visible } = useView();
  const order = useMemo(() => [...visible].sort((a, b) => RANK[a[1]] - RANK[b[1]] || minor(a[0]) - minor(b[0])), [visible]);
  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera, size }) => {
    const taken: [number, number, number, number][] = [];
    const tan = Math.tan((FOV / 2) * (Math.PI / 180));
    for (const [id] of order) {
      const el = document.getElementById(`label-${id}`);
      const l = live.get(id);
      if (!el || !l) continue;
      const depth = camera.position.distanceTo(l.pos);
      v.copy(l.pos).project(camera);
      const px = ((v.x + 1) / 2) * size.width;
      const y = ((1 - v.y) / 2) * size.height + (l.scale / (depth * tan)) * (size.height / 2) + 6;
      const w = el.offsetWidth, h = el.offsetHeight;
      // Near an edge the label slides inwards instead of disappearing.
      const x = Math.min(size.width - w / 2 - 5, Math.max(w / 2 + 5, px));
      const box: [number, number, number, number] = [x - w / 2 - 4, y - 2, x + w / 2 + 4, y + h + 2];
      const ok = v.z < 1 && l.scale > 0.4 && !(minor(id) && depth > 62 && id !== useAtlas.getState().hovered && visible.get(id) !== "selected") && taken.length < MAX_LABELS && px > 0 && px < size.width && box[1] > 0 && box[3] < size.height &&
        !taken.some((t) => box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1]);
      if (ok) { taken.push(box); el.style.transform = `translate(${x - w / 2}px,${y}px)`; }
      el.style.visibility = ok ? "visible" : "hidden";
    }
  });
  return null;
}

const CUT = 103; // just behind the near boards

/** Two floodlights that throw real shadows and follow what the camera looks at. */
function Floodlights() {
  const lights = useRef<(THREE.DirectionalLight | null)[]>([]);
  const at = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ controls, camera }) => {
    // From outside, the near stand would be in the way. The near plane drops most of it for free, NEAR_SIDE trims what a tilted view leaves over.
    NEAR_SIDE.constant = camera.position.z > CUT ? CUT : 1e4;
    const near = Math.max(2, (camera.position.z - CUT) * 0.96);
    if (Math.abs(near - (camera as THREE.PerspectiveCamera).near) > 0.5) { (camera as THREE.PerspectiveCamera).near = near; camera.updateProjectionMatrix(); }
    (controls as unknown as CameraControls | null)?.getTarget(at);
    const reach = THREE.MathUtils.clamp(camera.position.distanceTo(at) * 0.62, 24, 150);
    lights.current.forEach((l, i) => {
      if (!l) return;
      l.position.set(at.x + (i ? 95 : -80), at.y + 150, at.z + (i ? 35 : 75));
      l.target.position.copy(at); l.target.updateMatrixWorld();
      const c = l.shadow.camera;
      if (Math.abs(c.right - reach) > reach * 0.04) { c.left = c.bottom = -reach; c.right = c.top = reach; c.updateProjectionMatrix(); }
    });
  });
  return <>{(LITE ? [2.9] : [2.1, 1.25]).map((power, i) => (
    <directionalLight key={i} ref={(l) => { lights.current[i] = l; }} intensity={power} color={i ? "#dfe9ff" : "#fff3dc"} castShadow shadow-mapSize={LITE ? [1024, 1024] : [2048, 2048]} shadow-camera-far={420} shadow-bias={-0.0006} shadow-normalBias={0.12} />
  ))}</>;
}

/** What metal and leather reflect: banks of lamps over a dark bowl and green turf. Rendered once, no download. */
const Reflections = () => (
  <Environment frames={1} resolution={256} background={false}>
    <color attach="background" args={["#39445c"]} />
    <mesh rotation-x={-Math.PI / 2} position-y={-6}><circleGeometry args={[60, 32]} /><meshBasicMaterial color="#73766f" /></mesh>
    {[[-9, 9, -12], [9, 9, -12], [-13, 9, 4], [13, 9, 4], [0, 12, 10]].map(([x, y, z], i) => <Lightformer key={i} form="rect" intensity={i === 4 ? 4 : 9} color={i % 2 ? "#dce8ff" : "#fff4e0"} position={[x, y, z]} scale={[7, 1.6, 1]} target={[0, 0, 0]} />)}
    <Lightformer form="rect" intensity={1.6} color="#b9c8e6" position={[0, 1.5, -16]} scale={[34, 3, 1]} />
  </Environment>
);

/** Film finish: lamps bleed a little light, then tone mapping. Phones skip the glow. */
function Finish() {
  const { gl, scene, camera, size } = useThree();
  const composer = useMemo(() => {
    const c = new EffectComposer(gl, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
    c.addPass(new RenderPass(scene, camera)); c.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.2, 0.35, 1.3)); c.addPass(new OutputPass());
    return c;
  }, [gl, scene, camera]);
  const dpr = useThree((s) => s.viewport.dpr);
  useEffect(() => { composer.setPixelRatio(dpr); composer.setSize(size.width, size.height); }, [composer, size, dpr]);
  useEffect(() => () => composer.dispose(), [composer]);
  useFrame((_, dt) => composer.render(dt), 1);
  return null;
}

// Shirts and boards are painted once, so the lettering has to be there first. If it fails to load, a plain font will do.
const lettering = document.fonts.load('800 74px "Sofia Sans Extra Condensed Variable"').catch(() => []);

export function Scene() {
  use(lettering);
  const [dpr, setDpr] = useState(Math.min(devicePixelRatio, LITE ? 1.75 : 2));
  return (
    <Canvas shadows="percentage" dpr={dpr} camera={{ fov: FOV, near: 2, far: 1400, position: [0, 60, 190] }} gl={{ antialias: LITE, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.05, powerPreference: "high-performance" }}
      onCreated={({ gl }) => { gl.localClippingEnabled = true; }} onPointerMissed={(e) => { if (e.type === "dblclick") select(null); }} aria-hidden="true">
      {/* Slow machines get fewer pixels before they get fewer frames. */}
      <PerformanceMonitor onDecline={() => setDpr((d) => Math.max(0.8, d * 0.8))} flipflops={3} />
      <color attach="background" args={["#070b16"]} />
      <fog attach="fog" args={["#0b1222", LITE ? 460 : 230, LITE ? 1100 : 760]} />
      <hemisphereLight args={["#c9d8ff", "#3c5a2c", 0.55]} />
      <Floodlights />
      <Reflections />
      <Stadium density={LITE ? 0.5 : 1} />
      <Nodes />
      <Arcs />
      <LabelDriver />
      <Flight />
      {!LITE && <Finish />}
    </Canvas>
  );
}

import { CameraControls, Environment, PerformanceMonitor } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { lazy, Suspense, use, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { fitCamera, type Role, type Vec3 } from "../nav";
import { graph, select, useAtlas, useView } from "../store";
import { Arcs } from "./Arcs";
import { Nodes, live } from "./Nodes";
import { LITE, reducedMotion } from "./quality";
import { ROOM, Stadium, SUN, TURN } from "./Stadium";

const Museum = lazy(() => import("./Museum"));
const FOV = 42, FOV_TALL = 70; // an upright phone needs a wider lens: the stands leave no room to step back
const PHONE = 720; // matches the breakpoint in styles.css

/** Flies to frame the selected node and what it unfolds into, clear of the info card. */
function Flight() {
  const controls = useRef<CameraControls>(null);
  const fade = useRef(0);
  const { size, gl } = useThree();
  const selected = useAtlas((s) => s.selected);
  const { frame } = useView();
  const first = useRef(true), inside = useAtlas((s) => s.museum !== null);

  useEffect(() => {
    const c = controls.current;
    if (!c) return;
    if (inside) { first.current = true; return; } // the museum has its own camera; coming back out is a cut, not a flight
    const node = selected ? graph.byId.get(selected) : undefined;
    const points: Vec3[] = frame.map((id) => graph.byId.get(id)!.pos);
    const phone = size.width < PHONE;
    // Part of the screen the card or the intro covers.
    const right = node && !phone ? Math.min(434, size.width * 0.4) : 0;
    const panel = document.querySelector(".card, .intro")?.getBoundingClientRect();
    const bottom = panel && (phone || !node) ? Math.min(size.height * 0.58, size.height - panel.top) : 0;
    const top = 70;
    const tall = size.width < size.height, fov = tall ? FOV_TALL : FOV, lens = c.camera as THREE.PerspectiveCamera;
    if (lens.fov !== fov) { lens.fov = fov; lens.updateProjectionMatrix(); }
    const tanV = Math.tan((fov / 2) * (Math.PI / 180)), tanH = tanV * (size.width / size.height);
    // A league with its clubs is a formation on the grass: best seen from a little higher up, like the main television camera.
    const high = node?.kind === "competition" && points.length > 6;
    const cam = fitCamera(points, node ? [0, high ? (tall ? 1.3 : 0.5) : tall ? 0.62 : 0.3, 1] : [0, tall ? 0.62 : 0.34, 1], (tanH * (size.width - right)) / size.width,
      (tanV * (size.height - top - bottom)) / size.height, points.length === 1 ? 15 : tall ? 13 : 8);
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
  }, [selected, frame, size, gl, inside]);

  // The camera stays inside the photograph: above the grass, in front of the stands.
  useFrame(() => {
    const c = controls.current;
    if (!c || inside) return;
    const p = c.camera.position;
    if (Math.abs(p.x) > ROOM.x || Math.abs(p.z) > ROOM.z || p.y > ROOM.y) c.dollyTo(c.distance * 0.97, false);
  });
  return <CameraControls ref={controls} makeDefault smoothTime={0.55} minDistance={14} maxDistance={420} maxPolarAngle={1.47} />;
}

const RANK: Record<Role, number> = { selected: 0, linked: 1, child: 1, pillar: 1, ancestor: 2, sibling: 3 };
const MAX_LABELS = 40;
/** Among equals, countries covered in depth get their label first. */
const minor = (id: string) => { const n = graph.byId.get(id)!; return n.kind === "association" && n.depth === "listed" ? 1 : 0; };
/** Each confederation's main tournament for countries and for clubs: always named. */
const FLAGSHIP = new Set(["uefa-euro", "uefa-champions-league", "copa-america", "copa-libertadores", "gold-cup", "concacaf-champions-cup", "afcon", "caf-champions-league", "asian-cup", "afc-champions-league-elite", "ofc-nations-cup", "ofc-professional-league"].map((s) => "comp:" + s));
/** Named only from close by or under the pointer: the card lists them, and from afar their names would pile up. */
const quiet = (id: string) => { const n = graph.byId.get(id)!; return !!minor(id) || (n.kind === "competition" && n.scope === "continental" && !FLAGSHIP.has(id)); };

/** Moves the HTML labels each frame and hides any that would overlap a more important one. */
function LabelDriver() {
  const { visible } = useView();
  const order = useMemo(() => [...visible].sort((a, b) => RANK[a[1]] - RANK[b[1]] || minor(a[0]) - minor(b[0])), [visible]);
  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera, size }) => {
    const taken: [number, number, number, number][] = [];
    const tan = Math.tan(((camera as THREE.PerspectiveCamera).fov / 2) * (Math.PI / 180));
    for (const [id] of order) {
      const el = document.getElementById(`label-${id}`);
      const l = live.get(id);
      if (!el || !l) continue;
      const depth = camera.position.distanceTo(l.pos);
      v.copy(l.pos).project(camera);
      // Under the object: a ball hangs around its place, everything else stands on it. A flag flies to the right of its pole.
      const kind = graph.byId.get(id)!.kind, unit = (l.scale / (depth * tan)) * (size.height / 2), role = visible.get(id);
      const px = ((v.x + 1) / 2) * size.width + (kind === "association" ? unit * 0.7 : 0);
      const y = ((1 - v.y) / 2) * size.height + (kind === "body" || kind === "confederation" ? unit : 0) + 6;
      const w = el.offsetWidth, h = el.offsetHeight;
      // Near an edge the label slides inwards instead of disappearing.
      const x = Math.min(size.width - w / 2 - 5, Math.max(w / 2 + 5, px));
      const box: [number, number, number, number] = [x - w / 2 - 4, y - 2, x + w / 2 + 4, y + h + 2];
      const ok = v.z < 1 && l.scale > 0.4 && (role !== "sibling" || id === useAtlas.getState().hovered) && !(quiet(id) && depth > 62 && id !== useAtlas.getState().hovered && (role === "child" || role === "sibling")) && taken.length < MAX_LABELS && px > 0 && px < size.width && box[1] > 62 && box[3] < size.height &&
        !taken.some((t) => box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1]);
      if (ok) { taken.push(box); el.style.transform = `translate(${x - w / 2}px,${y}px)`; }
      el.style.visibility = ok ? "visible" : "hidden";
    }
  });
  return null;
}

/** Indoors the light falls from the chandeliers. */
const LAMPS = new THREE.Vector3(0.25, 1, -0.2).normalize();
/** The sun of the photograph: it only has to throw the shadows, the light itself comes from the photo. */
function Sun({ indoors }: { indoors: boolean }) {
  const light = useRef<THREE.DirectionalLight>(null);
  const at = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ controls, camera }) => {
    const l = light.current;
    if (!l) return;
    (controls as unknown as CameraControls | null)?.getTarget(at);
    const reach = THREE.MathUtils.clamp(camera.position.distanceTo(at) * 0.7, 24, 220);
    l.position.copy(at).addScaledVector(indoors ? LAMPS : SUN, 400);
    l.target.position.copy(at); l.target.updateMatrixWorld();
    const c = l.shadow.camera;
    if (Math.abs(c.right - reach) > reach * 0.04) { c.left = c.bottom = -reach; c.right = c.top = reach; c.updateProjectionMatrix(); }
  });
  return <directionalLight ref={light} intensity={indoors ? 1.7 : 2.2} color="#fff4e2" castShadow shadow-mapSize={LITE ? [1024, 1024] : [2048, 2048]} shadow-camera-far={900} shadow-bias={-0.0006} shadow-normalBias={0.12} />;
}

// Shirt lettering is painted once, so the lettering has to be there first. If it fails to load, a plain font will do.
const lettering = document.fonts.load('800 96px "Inter Variable"').catch(() => []);

/** Everything on the pitch. The stadium shows first; the exhibits join once the graphics card has prepared their materials, so the page never freezes. */
function Exhibits() {
  use(lettering);
  const ref = useRef<THREE.Group>(null), [ready, setReady] = useState(false);
  const { gl, camera, scene } = useThree();
  useEffect(() => {
    let live = true;
    void gl.compileAsync(ref.current!, camera, scene).finally(() => { if (live) setReady(true); });
    return () => { live = false; };
  }, [gl, camera, scene]);
  return <><group ref={ref} visible={ready}><Nodes /><Arcs /></group>{ready && <LabelDriver />}</>;
}

export function Scene() {
  const inside = useAtlas((s) => s.museum !== null), [out, setOut] = useState(!inside);
  if (!inside && !out) setOut(true); // someone who follows a link into a museum only loads the pitch when they walk out onto it
  const [dpr, setDpr] = useState(Math.min(devicePixelRatio, LITE ? 1.75 : 2));
  return (
    <Canvas shadows="percentage" dpr={dpr} camera={{ fov: FOV, near: 1, far: 6000, position: [0, 60, 190] }} gl={{ antialias: true, toneMapping: THREE.NeutralToneMapping, powerPreference: "high-performance" }}
      onPointerMissed={(e) => { if (e.type === "dblclick") select(null); }} aria-hidden="true">
      {/* Slow machines get fewer pixels before they get fewer frames. */}
      <PerformanceMonitor onDecline={() => setDpr((d) => Math.max(0.8, d * 0.8))} flipflops={3} />
      <color attach="background" args={["#8d9bab"]} />
      {out && <group visible={!inside}><Stadium /></group>}
      <Flight />
      <Sun indoors={inside} />
      <Suspense fallback={null}>
        {!inside && <Environment files={import.meta.env.BASE_URL + "stadium/light-1k.hdr"} environmentRotation={[0, TURN, 0]} environmentIntensity={0.75} />}
        {out && <group visible={!inside}><Exhibits /></group>}
        {inside && <Suspense fallback={null}><Museum /></Suspense>}
      </Suspense>
    </Canvas>
  );
}

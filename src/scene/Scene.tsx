import { CameraControls } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { fitCamera, type Role, type Vec3 } from "../nav";
import { graph, select, useAtlas, useView } from "../store";
import { Arcs } from "./Arcs";
import { Nodes, live, reducedMotion } from "./Nodes";
import { Stadium } from "./Stadium";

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
    const right = node && !phone ? Math.min(400, size.width * 0.4) : 0;
    const panel = document.querySelector(".card, .intro")?.getBoundingClientRect();
    const bottom = panel && (phone || !node) ? Math.min(size.height * 0.6, size.height - panel.top) : 0;
    const top = 70;
    const tanV = Math.tan((FOV / 2) * (Math.PI / 180)), tanH = tanV * (size.width / size.height);
    const tall = size.width < size.height;
    const cam = fitCamera(points, [0, tall ? 0.8 : 0.42, 1], (tanH * (size.width - right)) / size.width,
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
      const ok = v.z < 1 && l.scale > 0.4 && taken.length < MAX_LABELS && px > 0 && px < size.width && box[1] > 0 && box[3] < size.height &&
        !taken.some((t) => box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1]);
      if (ok) { taken.push(box); el.style.transform = `translate(${x - w / 2}px,${y}px)`; }
      el.style.visibility = ok ? "visible" : "hidden";
    }
  });
  return null;
}

export function Scene() {
  return (
    <Canvas flat camera={{ fov: FOV, near: 1, far: 1400, position: [0, 130, 260] }} dpr={[1, 2]} gl={{ alpha: true, antialias: true }}
      onPointerMissed={(e) => { if (e.type === "dblclick") select(null); }} aria-hidden="true">
      <hemisphereLight args={["#dfe8ff", "#2f6b4c", 1.7]} />
      <directionalLight position={[-120, 160, 120]} intensity={1.9} color="#FFE9B8" />
      <directionalLight position={[140, 120, 60]} intensity={0.9} color="#cfdcff" />
      <fog attach="fog" args={["#10182B", 260, 900]} />
      <Stadium />
      <Nodes />
      <Arcs />
      <LabelDriver />
      <Flight />
    </Canvas>
  );
}

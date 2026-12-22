// Every node in one instanced mesh per shape, plus the chalk lines that join them.
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { confedOf, visibleSet, type PlacedNode, type Role } from "../nav";
import { ACCENT, CHALK, graph, select, useAtlas } from "../store";
import type { Kind } from "../types";

export const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

const SIZE: Record<Kind, number> = { body: 4.4, confederation: 3.4, competition: 1.9, association: 1.2, club: 1.1 };

/** A real football: the texture is the 12 pentagons and 20 hexagons of the classic ball. */
function ballTexture() {
  const ico = new THREE.IcosahedronGeometry(1, 0).getAttribute("position");
  const pent: THREE.Vector3[] = [], hex: THREE.Vector3[] = [];
  for (let i = 0; i < ico.count; i += 3) {
    const v = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(ico, i + k));
    hex.push(v[0].clone().add(v[1]).add(v[2]).normalize());
    for (const p of v) if (!pent.some((q) => q.distanceTo(p) < 0.01)) pent.push(p.normalize());
  }
  const W = 512, H = 256, data = new Uint8Array(W * H * 4), d = new THREE.Vector3();
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const phi = (x / W) * Math.PI * 2, th = (1 - y / H) * Math.PI;
      d.set(-Math.cos(phi) * Math.sin(th), Math.cos(th), Math.sin(phi) * Math.sin(th));
      let a = -9, b = -9, isPent = false; // nearest and second-nearest face
      const see = (v: number, p: boolean) => { if (v > a) { b = a; a = v; isPent = p; } else if (v > b) b = v; };
      for (const p of pent) see(d.dot(p) / 0.9393, true); // pentagon faces sit slightly further out
      for (const h of hex) see(d.dot(h) / 0.9149, false);
      const seam = Math.min(1, Math.max(0, (a - b - 0.006) / 0.012)); // soft edge, so seams are not jagged
      const v = 38 + ((isPent ? 34 : 255) - 38) * seam;
      data.set([v, v, v, 255], (y * W + x) * 4);
    }
  const t = new THREE.DataTexture(data, W, H);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

/** An original, generic cup. It does not copy any real trophy. */
const cupGeometry = () => new THREE.LatheGeometry(
  [[0, -1], [0.62, -1], [0.62, -0.78], [0.24, -0.66], [0.15, -0.3], [0.3, -0.12], [0.66, 0.22], [0.8, 0.95], [0.7, 0.95], [0.55, 0.25], [0, 0.02]]
    .map(([x, y]) => new THREE.Vector2(x, y)), 24);

type Shape = "ball" | "cup";
const shapeOf = (n: PlacedNode): Shape => (n.kind === "competition" ? "cup" : "ball");

/** Where each node is right now. The labels read this too. */
export const live = new Map(graph.nodes.map((n) => [n.id, { pos: new THREE.Vector3(...n.pos), scale: 0 }]));
const place = new Map(graph.nodes.map((n) => [n.id, new THREE.Vector3(...n.pos)]));

const tint = (n: PlacedNode) => {
  const c = confedOf(graph, n.id);
  return new THREE.Color(c ? ACCENT[c] : n.id === "body:ifab" ? "#FFE9B8" : CHALK);
};
const BRIGHT: Record<Role, number> = { selected: 1, child: 1, pillar: 1, ancestor: 0.6, sibling: 0.3 };

export function Nodes() {
  const selected = useAtlas((s) => s.selected);
  const visible = useMemo(() => visibleSet(graph, selected), [selected]);
  const groups = useMemo(() => {
    const base = { ball: graph.nodes.filter((n) => shapeOf(n) === "ball"), cup: graph.nodes.filter((n) => shapeOf(n) === "cup") };
    return (Object.keys(base) as Shape[]).map((shape) => ({
      shape, nodes: base[shape], tints: base[shape].map(tint),
      geometry: shape === "ball" ? new THREE.SphereGeometry(1, 32, 20) : cupGeometry(),
      map: shape === "ball" ? ballTexture() : null,
    }));
  }, []);
  const meshes = useRef<(THREE.InstancedMesh | null)[]>([]);
  const lines = useRef<THREE.LineSegments>(null);
  const linePos = useMemo(() => new THREE.BufferAttribute(new Float32Array(graph.nodes.length * 6), 3), []);
  const circle = useRef<THREE.Mesh>(null);

  useEffect(() => {
    // Nodes move, so a cached bounding sphere would make clicks miss.
    for (const m of meshes.current) if (m) m.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
  }, []);
  useEffect(() => () => { document.body.style.cursor = ""; }, []);

  const tmp = useMemo(() => ({ o: new THREE.Object3D(), c: new THREE.Color() }), []);
  useFrame(({ camera }, dt) => {
    const k = reducedMotion.matches ? 1 : 1 - Math.exp(-Math.min(dt, 0.1) * 5.5);
    const hovered = useAtlas.getState().hovered;
    groups.forEach((g, gi) => {
      const mesh = meshes.current[gi];
      if (!mesh) return;
      g.nodes.forEach((n, i) => {
        const role = visible.get(n.id), l = live.get(n.id)!;
        l.pos.lerp(role || !n.parent ? place.get(n.id)! : place.get(n.parent)!, k);
        // Grow a little with distance so nodes stay visible and tappable from far away.
        const far = THREE.MathUtils.clamp(camera.position.distanceTo(l.pos) / 130, 1, 2.6);
        const want = role ? SIZE[n.kind] * far * (n.id === hovered ? 1.18 : 1) : 0;
        l.scale += (want - l.scale) * k;
        if (l.scale < 0.01) l.scale = 0;
        tmp.o.position.copy(l.pos); tmp.o.scale.setScalar(l.scale); tmp.o.rotation.y = 0.6; tmp.o.updateMatrix();
        mesh.setMatrixAt(i, tmp.o.matrix);
        mesh.setColorAt(i, tmp.c.copy(g.tints[i]).multiplyScalar(n.id === hovered ? 1 : BRIGHT[role ?? "sibling"]));
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    });
    let v = 0;
    for (const n of graph.nodes) {
      if (!n.parent || live.get(n.id)!.scale < 0.05) continue;
      const a = live.get(n.parent)!.pos, b = live.get(n.id)!.pos;
      linePos.setXYZ(v++, a.x, a.y, a.z); linePos.setXYZ(v++, b.x, b.y, b.z);
    }
    linePos.needsUpdate = true;
    lines.current?.geometry.setDrawRange(0, v);
    if (circle.current) {
      const l = selected ? live.get(selected) : undefined;
      circle.current.visible = !!l;
      if (l) { circle.current.position.copy(l.pos); circle.current.scale.setScalar(l.scale * 1.9); }
    }
  });

  const idAt = (gi: number, e: ThreeEvent<PointerEvent | MouseEvent>) => {
    const n = e.instanceId === undefined ? undefined : groups[gi].nodes[e.instanceId];
    return n && visible.has(n.id) ? n.id : null;
  };
  return (
    <group>
      {groups.map((g, gi) => (
        <instancedMesh
          key={g.shape} ref={(m) => { meshes.current[gi] = m; }} args={[g.geometry, undefined, g.nodes.length]} frustumCulled={false}
          onClick={(e) => { const id = idAt(gi, e); if (id && e.delta < 6) { e.stopPropagation(); select(id); } }}
          onPointerMove={(e) => { const id = idAt(gi, e); if (id !== useAtlas.getState().hovered) useAtlas.setState({ hovered: id }); document.body.style.cursor = id ? "pointer" : ""; }}
          onPointerOut={() => { useAtlas.setState({ hovered: null }); document.body.style.cursor = ""; }}
        >
          <meshStandardMaterial fog={false} map={g.map} roughness={g.shape === "cup" ? 0.32 : 0.55} metalness={g.shape === "cup" ? 0.35 : 0} side={g.shape === "cup" ? THREE.DoubleSide : THREE.FrontSide} />
        </instancedMesh>
      ))}
      <lineSegments ref={lines} frustumCulled={false} raycast={() => null}>
        <bufferGeometry><primitive object={linePos} attach="attributes-position" /></bufferGeometry>
        <lineBasicMaterial color={CHALK} transparent opacity={0.38} depthWrite={false} />
      </lineSegments>
      <mesh ref={circle} rotation-x={-Math.PI / 2} raycast={() => null}>
        <ringGeometry args={[0.95, 1, 72]} />
        <meshBasicMaterial color={CHALK} side={THREE.DoubleSide} transparent opacity={0.9} />
      </mesh>
    </group>
  );
}

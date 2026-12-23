// Every node in one instanced mesh per shape, plus the fine lines that join the few that need it.
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { confedOf, type PlacedNode, type Role } from "../nav";
import { ACCENT, CHALK, graph, select, useAtlas, useView } from "../store";
import { FLAG_COLS, arenaGeometry, ballMaps, chestGeometry, clothGeometry, cupGeometry, flagSheet, knitTexture, monogramTexture, poleGeometry, shirtGeometry, sleeveGeometry } from "./shapes";
import { LITE, reducedMotion } from "./quality";

const sizeOf = (n: PlacedNode) => {
  switch (n.kind) {
    case "body": return 4.4;
    case "confederation": return 3.4;
    case "competition": return n.form === "league" && n.scope === "domestic" ? 2.7 : 2.3;
    case "association": return n.depth === "full" ? 2.7 : 1.7;
    case "club": return 2.35;
  }
};

type Shape = "ball" | "cup" | "flag" | "pole" | "arena" | "shirt" | "sleeves";
const shapeOf = (n: PlacedNode): Shape =>
  n.kind === "association" ? "flag" : n.kind === "club" ? "shirt" : n.kind !== "competition" ? "ball" : n.form === "league" && n.scope === "domestic" ? "arena" : "cup";
/** Parts that move with another shape but take their own colour. */
const RIDES: Partial<Record<Shape, Shape>> = { sleeves: "shirt", pole: "flag" };

/** Dimming is its own attribute, so a white panel or a printed flag fades with everything else. */
const dimmable = (m: THREE.MeshStandardMaterial, colour = "#include <color_fragment>") => {
  m.fog = false; // the stadium may fade into the night, the exhibits never do
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute float dim; varying float vDim;").replace("#include <uv_vertex>", "#include <uv_vertex>\nvDim = dim;" + (m.userData.cells ? `\nvMapUv = (vMapUv + vec2(mod(cell, ${FLAG_COLS}.0), floor(cell / ${FLAG_COLS}.0))) / vec2(${FLAG_COLS}.0, ${m.userData.cells}.0);` : ""));
    if (m.userData.cells) s.vertexShader = s.vertexShader.replace("attribute float dim;", "attribute float dim; attribute float cell;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vDim;").replace("#include <color_fragment>", colour)
      .replace("#include <opaque_fragment>", "outgoingLight *= vDim;\n#include <opaque_fragment>");
  };
  return m;
};
function makeShape(shape: Shape, nodes: PlacedNode[]): [THREE.BufferGeometry, THREE.MeshStandardMaterial] {
  switch (shape) {
    case "ball": { // white leather; only the pentagons take the colour
      const { map, bump } = ballMaps();
      return [new THREE.SphereGeometry(1, 48, 32), dimmable(new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 3, roughness: 0.4, envMapIntensity: 0.9 }), "diffuseColor.rgb *= mix(vec3(1.0), vColor.rgb, sampledDiffuseColor.a);")];
    }
    case "cup": return [cupGeometry(), dimmable(new THREE.MeshStandardMaterial({ metalness: 1, roughness: 0.2, envMapIntensity: 1.25, side: THREE.DoubleSide }))];
    case "arena": return [arenaGeometry(), dimmable(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, side: THREE.DoubleSide }))];
    case "pole": return [poleGeometry(), dimmable(new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0.2 }))];
    case "flag": {
      const { map, rows } = flagSheet(nodes.map((n) => ({ code: n.kind === "association" ? n.fifaCode : "", colour: ACCENT[confedOf(graph, n.id)!] })));
      const m = new THREE.MeshStandardMaterial({ map, roughness: 0.75, side: THREE.DoubleSide });
      m.userData.cells = rows;
      const g = clothGeometry();
      m.userData.cellOf = (i: number) => (rows - 1 - Math.floor(i / FLAG_COLS)) * FLAG_COLS + (i % FLAG_COLS); // drawn from the top, but textures count from the bottom
      g.setAttribute("cell", new THREE.InstancedBufferAttribute(new Float32Array(nodes.length), 1));
      return [g, dimmable(m)];
    }
    case "shirt": case "sleeves": {
      const knit = knitTexture();
      return [shape === "shirt" ? shirtGeometry() : sleeveGeometry(), dimmable(new THREE.MeshStandardMaterial({ bumpMap: knit, bumpScale: 0.6, roughness: 0.78, side: THREE.DoubleSide }))];
    }
  }
}
const SHAPES: Shape[] = ["ball", "cup", "arena", "flag", "pole", "shirt", "sleeves"];

/** Where each node is right now. The labels read this too. */
export const live = new Map(graph.nodes.map((n) => [n.id, { pos: new THREE.Vector3(...n.pos), scale: 0 }]));
const place = new Map(graph.nodes.map((n) => [n.id, new THREE.Vector3(...n.pos)]));

const METAL = { global: "#F2B93B", continental: "#DCE3EC", domestic: "#E9BE8A" };
const tint = (n: PlacedNode, shape: Shape) => {
  if (n.kind === "club") return new THREE.Color((shape === "sleeves" && n.colours?.value[1]) || n.colours?.value[0] || "#9AA5A0");
  if (shape === "cup" && n.kind === "competition") return new THREE.Color(METAL[n.scope]);
  if (shape !== "ball") return new THREE.Color("#ffffff");
  const c = confedOf(graph, n.id);
  return new THREE.Color(c ? ACCENT[c] : n.id === "body:ifab" ? "#C8962E" : "#15181f");
};
const BRIGHT: Record<Role, number> = { selected: 1, child: 1, pillar: 1, linked: 1, ancestor: 0.7, sibling: 0.34 };
const DEEP = (n: PlacedNode) => n.kind !== "association" || n.depth === "full";

const sway = { t: 0 };
/** Balls and cups turn slowly, shirts sway on their hangers. */
const turnOf = (n: PlacedNode, t: number, i: number) => n.kind === "club" ? Math.sin(t * 0.7 + i) * 0.07 : shapeOf(n) === "arena" ? 0 : n.kind === "association" ? 0.25 + Math.sin(t * 0.9 + i) * 0.12 : 0.6 + t * 0.12;

export function Nodes() {
  const selected = useAtlas((s) => s.selected);
  const { visible } = useView();
  const groups = useMemo(() => {
    return SHAPES.map((shape) => {
      const nodes = graph.nodes.filter((n) => shapeOf(n) === (RIDES[shape] ?? shape)), [geometry, material] = makeShape(shape, nodes), dim = new THREE.InstancedBufferAttribute(new Float32Array(nodes.length), 1);
      geometry.setAttribute("dim", dim);
      return { shape, nodes, geometry, material, dim, cell: geometry.getAttribute("cell") as THREE.InstancedBufferAttribute | undefined, order: [] as number[], tints: nodes.map((n) => tint(n, shape)) };
    });
  }, []);
  const meshes = useRef<(THREE.InstancedMesh | null)[]>([]);
  const lines = useRef<THREE.LineSegments>(null);
  const linePos = useMemo(() => new THREE.BufferAttribute(new Float32Array(graph.nodes.length * 6), 3), []);
  const circle = useRef<THREE.Mesh>(null);

  useEffect(() => {
    // Nodes move, so a cached bounding sphere would make clicks miss.
    meshes.current.forEach((m, gi) => {
      if (!m) return;
      m.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
      groups[gi].tints.forEach((c, i) => m.setColorAt(i, c));
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    });
  }, [groups]);
  useEffect(() => () => { document.body.style.cursor = ""; }, []);

  const tmp = useMemo(() => ({ o: new THREE.Object3D() }), []);
  useFrame(({ camera }, dt) => {
    const k = reducedMotion.matches ? 1 : 1 - Math.exp(-Math.min(dt, 0.1) * 5.5);
    const hovered = useAtlas.getState().hovered;
    if (!reducedMotion.matches) sway.t += Math.min(dt, 0.1);
    const focus = selected ? camera.position.distanceTo(place.get(selected)!) : 0;
    groups.forEach((g, gi) => {
      const mesh = meshes.current[gi];
      if (!mesh) return;
      let shown = 0;
      g.nodes.forEach((n, i) => {
        const role = visible.get(n.id), l = live.get(n.id)!;
        if (!RIDES[g.shape]) l.pos.lerp(role || !n.parent ? place.get(n.id)! : place.get(n.parent)!, k);
        // Grow a little with distance so nodes stay visible and tappable from far away.
        const far = THREE.MathUtils.clamp(camera.position.distanceTo(l.pos) / 130, 1, 2.6);
        // Dimmed neighbours step aside when they stand between the camera and the selection.
        const inWay = role === "sibling" && camera.position.distanceTo(place.get(n.id)!) < focus * 0.85;
        const want = role && !inWay ? sizeOf(n) * far * (n.id === hovered ? 1.18 : 1) : 0;
        if (!RIDES[g.shape]) l.scale += (want - l.scale) * k; // riding parts share the motion
        if (l.scale < 0.01) l.scale = 0;
        if (!l.scale) return;
        const at = shown++;
        g.order[at] = i;
        tmp.o.position.copy(l.pos); tmp.o.scale.setScalar(l.scale); tmp.o.rotation.set(g.shape === "ball" ? 0.35 : g.shape === "arena" ? 0.62 : 0, turnOf(n, sway.t, i), 0); tmp.o.updateMatrix();
        mesh.setMatrixAt(at, tmp.o.matrix);
        mesh.setColorAt(at, g.tints[i]);
        g.cell?.setX(at, g.material.userData.cellOf(i));
        g.dim.setX(at, n.id === hovered ? 1.15 : BRIGHT[role ?? "sibling"]);
      });
      mesh.count = shown;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      if (g.cell) g.cell.needsUpdate = true;
      g.dim.needsUpdate = true;
    });
    let v = 0;
    for (const n of graph.nodes) {
      // Lines only where they explain something: never to every small country or every shirt.
      if (!n.parent || n.kind === "club" || !DEEP(n) || visible.get(n.id) === "sibling" || live.get(n.id)!.scale < 0.05 || live.get(n.parent)!.scale < 0.05) continue;
      const a = live.get(n.parent)!.pos, b = live.get(n.id)!.pos;
      linePos.setXYZ(v++, a.x, a.y, a.z); linePos.setXYZ(v++, b.x, b.y, b.z);
    }
    linePos.needsUpdate = true;
    lines.current?.geometry.setDrawRange(0, v);
    if (circle.current) {
      const l = selected ? live.get(selected) : undefined;
      circle.current.visible = !!l;
      if (l) { circle.current.position.copy(l.pos); circle.current.scale.setScalar(l.scale * 1.55); }
    }
  });

  const idAt = (gi: number, e: ThreeEvent<PointerEvent | MouseEvent>) => {
    const n = e.instanceId === undefined ? undefined : groups[gi].nodes[groups[gi].order[e.instanceId]];
    return n && visible.has(n.id) ? n.id : null;
  };
  return (
    <group>
      {groups.map((g, gi) => (
        <instancedMesh
          key={g.shape} ref={(m) => { meshes.current[gi] = m; }} args={[g.geometry, g.material, g.nodes.length]} frustumCulled={false} castShadow receiveShadow={!LITE && g.shape !== "flag"}
          onClick={(e) => { const id = idAt(gi, e); if (id && e.delta < 6) { e.stopPropagation(); select(id); } }}
          onPointerMove={(e) => { const id = idAt(gi, e); if (id !== useAtlas.getState().hovered) useAtlas.setState({ hovered: id }); document.body.style.cursor = id ? "pointer" : ""; }}
          onPointerOut={() => { useAtlas.setState({ hovered: null }); document.body.style.cursor = ""; }}
        />
      ))}
      {graph.nodes.filter((n) => n.kind === "club" && visible.has(n.id)).map((n) => <Monogram key={n.id} node={n} role={visible.get(n.id)!} />)}
      <lineSegments ref={lines} frustumCulled={false} raycast={() => null}>
        <bufferGeometry><primitive object={linePos} attach="attributes-position" /></bufferGeometry>
        <lineBasicMaterial color={CHALK} transparent opacity={0.17} depthWrite={false} />
      </lineSegments>
      <mesh ref={circle} rotation-x={-Math.PI / 2} raycast={() => null}>
        <ringGeometry args={[0.975, 1, 96]} />
        <meshBasicMaterial color={CHALK} side={THREE.DoubleSide} transparent opacity={0.9} />
      </mesh>
    </group>
  );
}

const CHEST = chestGeometry();
/** The club's initials on the chest. Only the open league has them, so 30 at most. */
function Monogram({ node, role }: { node: PlacedNode; role: Role }) {
  const ref = useRef<THREE.Mesh>(null);
  const map = useMemo(() => monogramTexture(node.name, node.kind === "club" ? node.colours?.value[0] : undefined), [node]);
  useEffect(() => () => map.dispose(), [map]);
  const at = useMemo(() => graph.nodes.filter((n) => n.kind === "club").findIndex((n) => n.id === node.id), [node]);
  useFrame(() => {
    const l = live.get(node.id)!;
    ref.current?.position.copy(l.pos);
    if (ref.current) ref.current.rotation.y = turnOf(node, sway.t, at);
    ref.current?.scale.setScalar(Math.max(l.scale, 0.001));
  });
  return (
    <mesh ref={ref} geometry={CHEST} raycast={() => null}>
      <meshStandardMaterial map={map} transparent depthWrite={false} roughness={0.6} polygonOffset polygonOffsetFactor={-2} opacity={role === "sibling" ? 0.35 : 1} />
    </mesh>
  );
}

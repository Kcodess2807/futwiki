// The glowing links of whatever is selected. Dashes run from where an arc starts to where it leads.
import { Line } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { Line2 } from "three-stdlib";
import { ARC, graph, useView } from "../store";
import type { Edge } from "../types";
import { reducedMotion } from "./quality";

export function Arcs() {
  const { arcs } = useView();
  return <>{arcs.map((e) => <Arc key={e.type + e.from + e.to} edge={e} glow={arcs.length > 4 ? 0.015 : 0.045} />)}</>;
}

function Arc({ edge, glow }: { edge: Edge; glow: number }) {
  const line = useRef<Line2>(null), halo = useRef<THREE.MeshBasicMaterial>(null), shown = useRef(0);
  const { points, tube } = useMemo(() => {
    const [a, b] = [edge.from, edge.to].map((id) => new THREE.Vector3(...graph.byId.get(id)!.pos));
    const d = a.distanceTo(b);
    const mid = a.clone().lerp(b, 0.5).add(new THREE.Vector3(0, d * (d > 40 ? 0.3 : 0.16), d * 0.2)); // bow up and towards the visitor
    const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
    return { points: curve.getPoints(40), tube: new THREE.TubeGeometry(curve, 40, 0.3 + d / 300, 8) };
  }, [edge]);
  useEffect(() => () => tube.dispose(), [tube]);
  const still = edge.type === "rival-of";
  useFrame((_, dt) => {
    shown.current = reducedMotion.matches ? 1 : Math.min(1, shown.current + dt * 1.6);
    if (line.current) {
      line.current.material.opacity = shown.current;
      if (!still && !reducedMotion.matches) line.current.material.dashOffset -= dt * 5;
    }
    if (halo.current) halo.current.opacity = shown.current * glow;
  });
  const color = ARC[edge.type];
  return (
    <>
      <mesh geometry={tube} raycast={() => null}><meshBasicMaterial ref={halo} color={color} transparent opacity={0} depthWrite={false} fog={false} /></mesh>
      <Line ref={line} points={points} color={color} lineWidth={2.6} transparent opacity={0} depthWrite={false} fog={false} dashed={!still} dashSize={2.6} gapSize={1.2} />
    </>
  );
}

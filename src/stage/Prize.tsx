// In front of a club's ground: the ball drops in, bounces and comes to rest beside a cup, both on a ring of light in the club's colour.
import { Environment, Lightformer } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useBall } from "../scene/ball";
import { cupGeometry } from "../scene/cup";
import { LITE, reducedMotion as still } from "../scene/quality";
import { lightOf } from "./Hall";

const SIZE = 0.72, FALL = 0.75, BOUNCES = [[1.5, 0.8], [0.54, 0.5], [0.2, 0.31], [0.07, 0.19]]; // height, seconds
const heightAt = (t: number) => { if (t < FALL) return 5.2 * (1 - (t / FALL) ** 2); let left = t - FALL; for (const [high, long] of BOUNCES) { if (left < long) { const q = left / long; return high * 4 * q * (1 - q); } left -= long; } return 0; };

function Scene({ club, cup }: { club: string; cup: boolean }) {
  const size = useThree((s) => s.size), ball = useBall(), light = useMemo(() => lightOf(club), [club]), geometry = useMemo(cupGeometry, []), t = useRef(still.matches ? 9 : 0), gold = useRef<THREE.Mesh>(null), look = useRef({ x: 0, y: 0, sx: 0, sy: 0 });
  useEffect(() => { const move = (e: PointerEvent) => { if (e.pointerType === "mouse") { look.current.x = e.clientX / innerWidth - 0.5; look.current.y = e.clientY / innerHeight - 0.5; } }; addEventListener("pointermove", move); return () => { removeEventListener("pointermove", move); geometry.dispose(); }; }, []);
  const tall = size.width / size.height < 0.8, half = 10 * Math.tan((30 * Math.PI) / 360), wide = (half * size.width) / size.height, side = cup ? 0.95 : 0;
  useFrame(({ camera }, step) => {
    const dt = Math.min(step, 0.05), l = look.current; if (ball) t.current += dt; const k = t.current;
    if (!still.matches) { l.sx += (l.x - l.sx) * Math.min(1, dt * 3); l.sy += (l.y - l.sy) * Math.min(1, dt * 3); }
    camera.position.set(l.sx * 1.6, 1.5 - l.sy * 0.8, 10); camera.lookAt(0, 0, 0);
    if (ball) { ball.position.set(side, SIZE + heightAt(k), 0.35); ball.scale.setScalar(SIZE); if (!still.matches) { ball.rotation.y += dt * (0.45 + l.sx * 2); ball.rotation.x += dt * (k < 2.6 ? 3 * (1 - k / 2.6) : 0); } }
    if (gold.current) { const e = 1 - (1 - Math.min(1, Math.max(0, (k - 0.35) * 1.5))) ** 3; gold.current.scale.setScalar(1.15 * Math.max(0.001, e)); gold.current.position.y = 1.13 * e; gold.current.rotation.y = 0.4 + (1 - e) * 5 + (still.matches ? 0 : Math.sin(k * 0.5) * 0.25); }
  });
  return <>
    <Environment resolution={256} frames={1}><color attach="background" args={["#3a4048"]} /><Lightformer form="rect" intensity={2} position={[0, 6, 1]} rotation-x={Math.PI / 2} scale={[9, 5, 1]} /><Lightformer form="rect" intensity={2.6} position={[-6, 1.5, 3]} rotation-y={Math.PI / 1.6} scale={[4, 6, 1]} /><Lightformer form="rect" intensity={0.04} position={[1, 1, 6]} rotation-y={Math.PI} scale={[2.4, 9, 1]} /><Lightformer form="rect" intensity={1.1} color="#ffe2b8" position={[5, 0, 2]} rotation-y={-Math.PI / 2} scale={[4, 4, 1]} /></Environment>
    <directionalLight intensity={1.6} position={[-3, 5, 4]} />
    <group position={[tall ? 0 : wide * 0.52, half * (tall ? 0.03 : -0.38), 0]} scale={tall ? 0.42 : 0.76}>
      {cup && <mesh ref={gold} geometry={geometry} position={[-1.05, 1.13, -0.2]}><meshStandardMaterial color="#F0B838" metalness={1} roughness={0.2} side={THREE.DoubleSide} /></mesh>}
      {ball && <primitive object={ball} />}
      <group rotation-x={-Math.PI / 2}>
        <mesh position-z={-0.01}><circleGeometry args={[2.42, 64]} /><meshBasicMaterial color="#04060c" transparent opacity={0.62} depthWrite={false} /></mesh>
        {[[2.42, 2.46, 0.95], [2.2, 2.215, 0.4]].map(([a, b, o]) => <mesh key={a}><ringGeometry args={[a, b, 96]} /><meshBasicMaterial color={light} transparent opacity={o} depthWrite={false} toneMapped={false} /></mesh>)}
        <mesh position={[side, -0.35, 0]}><circleGeometry args={[0.6, 32]} /><meshBasicMaterial color="#000" transparent opacity={0.45} depthWrite={false} /></mesh>
      </group>
    </group>
  </>;
}

export default function Prize(props: React.ComponentProps<typeof Scene>) {
  return <Canvas className="ground" flat dpr={[1, LITE ? 1.5 : 2]} camera={{ fov: 30, position: [0, 1.5, 10], near: 0.1, far: 60 }} gl={{ alpha: true, antialias: true }} aria-hidden="true"><Scene {...props} /></Canvas>;
}

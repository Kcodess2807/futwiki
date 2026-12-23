// The ball is always in play: it is passed from place to place, and whoever receives it steps forward.
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useBall } from "../scene/ball";
import { reducedMotion as still } from "../scene/quality";
import type { Id } from "../types";

export interface Play { to: Id; from: Id | null /* who passed it, if anyone */; more: boolean /* there is someone to pass on to */; asked: boolean /* the visitor called for it, so it hurries */; hold: boolean /* someone is reading, so the ball waits */; kick: () => void }
const WAIT = 4.6, UP = new THREE.Vector3(0, 1, 0);
const TRAIL = "uniform float head; uniform float on; varying vec2 vUv; void main() { float a = smoothstep(head - .55, head, vUv.x) * step(vUv.x, head) * on; gl_FragColor = vec4(vec3(1., .95, .82) * a * .9, 1.); }";

/** `spot` gives a place on the planet; `size` is the ball's radius; `card` is what stands beside it; `where` tells the camera. */
export function Pass({ play, spot, size, card, where }: { play: Play; spot: (id: Id, high: number) => THREE.Vector3; size: number; card: React.RefObject<HTMLElement | null>; where: THREE.Vector3 }) {
  const ball = useBall(), lamp = useRef<THREE.DirectionalLight>(null), t = useRef(still.matches ? 9 : -0.6), rest = useRef(0), spin = useMemo(() => new THREE.Vector3(1, 0, 0), []);
  const { to, from } = play;
  const way = useMemo(() => {
    const b = spot(to, 0), r = b.length(), a = from === null ? b.clone() : where.clone().setLength(r), left = from === null ? 0 : Math.max(0, where.length() - r - size * 1.05), turn = a.angleTo(b), // it sets off from wherever it is, even in mid-air
      high = Math.max(size * 5, turn * r * 0.3);
    const p = (k: number) => { const q = turn < 1e-5 ? a.clone() : a.clone().multiplyScalar(Math.sin((1 - k) * turn)).addScaledVector(b, Math.sin(k * turn)).divideScalar(Math.sin(turn)); return q.setLength(r + size * 1.05 + Math.sin(Math.PI * k) * high + left * (1 - k) ** 2); };
    const trail = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 24 }, (_, i) => p(i / 23))), 72, size * 0.16, 6), new THREE.ShaderMaterial({ vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }", fragmentShader: TRAIL, uniforms: { head: { value: 0 }, on: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    trail.raycast = () => {}; return { p, trail, takes: Math.min(2.6, 1.15 + ((turn * r) / size) * 0.012) * (play.asked ? 0.6 : 1), move: b.clone().sub(a), first: from === null };
  }, [to, from, size]);
  useEffect(() => () => { way.trail.geometry.dispose(); way.trail.material.dispose(); }, [way]);
  useEffect(() => { t.current = still.matches ? 9 : way.first ? -0.6 : 0; rest.current = 0; }, [way]);
  useFrame(({ camera }, step) => {
    if (!ball) return; const dt = Math.min(step, 0.05); t.current += dt / way.takes;
    const k = Math.min(1, Math.max(0, t.current)), e = k * k * (3 - 2 * k), landed = t.current >= 1, since = (t.current - 1) * way.takes;
    ball.position.copy(way.p(e));
    if (landed && !still.matches) ball.position.setLength(ball.position.length() + size * 2.4 * Math.abs(Math.sin(since * 5.2)) * Math.exp(-since * 1.5)); // it bounces a few times and comes to rest
    where.copy(ball.position); ball.scale.setScalar(size * (way.first ? Math.min(1, Math.max(0.001, 1 + t.current * 1.6)) : 1));
    spin.crossVectors(ball.position, way.move).normalize(); if (spin.lengthSq() < 0.5) spin.copy(UP);
    if (!still.matches) ball.rotateOnWorldAxis(landed ? UP : spin, dt * (landed ? 0.5 : 9));
    const u = way.trail.material.uniforms; u.head.value = e; u.on.value = way.first ? 0 : landed ? Math.max(0, 1 - since * 1.4) : k > 0 ? 1 : 0;
    lamp.current!.position.set(-0.9, 1, 0.3).applyQuaternion(camera.quaternion).add(camera.position.clone().normalize());
    if (landed && !play.hold && !still.matches && play.more) { rest.current += dt; if (rest.current > WAIT) { rest.current = -99; play.kick(); } }
    if (card.current) card.current.dataset.on = play.asked || t.current > 0.86 ? "1" : "0";
  });
  return <><directionalLight ref={lamp} intensity={1.9} color="#fff3e0" /><hemisphereLight args={["#8fb0ff", "#1a1408", 0.55]} />{ball && <primitive object={ball} />}<primitive object={way.trail} /></>;
}

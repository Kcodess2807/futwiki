import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const smooth = (pts: number[][], n = 60) => new THREE.SplineCurve(pts.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(n);
/** An original two-handled cup. It does not copy any real trophy. */
export function cupGeometry() {
  const bowl = new THREE.LatheGeometry(smooth([[0.1, -0.42], [0.13, -0.3], [0.2, -0.2], [0.42, -0.06], [0.6, 0.2], [0.66, 0.5], [0.64, 0.78], [0.7, 0.98]]), 48);
  const lip = new THREE.TorusGeometry(0.7, 0.028, 10, 48).rotateX(Math.PI / 2).translate(0, 0.98, 0);
  const inside = new THREE.LatheGeometry(smooth([[0.69, 0.98], [0.61, 0.76], [0.56, 0.3], [0.3, 0.02], [0, -0.04]], 24), 48);
  const knot = new THREE.SphereGeometry(0.17, 24, 14).scale(1, 0.7, 1).translate(0, -0.46, 0);
  const foot = new THREE.LatheGeometry([[0.09, -0.4], [0.1, -0.6], [0.2, -0.68], [0.36, -0.72], [0.36, -0.78], [0.42, -0.78], [0.42, -0.98], [0, -0.98]].map(([x, y]) => new THREE.Vector2(x, y)), 48);
  const handles = [1, -1].map((s) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0.62, 0.74], [0.88, 0.84], [1.04, 0.6], [0.92, 0.28], [0.66, 0.06], [0.44, -0.04]].map(([x, y]) => new THREE.Vector3(x * s, y, 0))), 36, 0.045, 10));
  return mergeGeometries([bowl, lip, inside, knot, foot, ...handles])!;
}

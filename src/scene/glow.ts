import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";

/** Draws the scene, then lets everything brighter than `threshold` bleed light. */
export function glowPass(gl: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.Camera, strength: number, radius: number, threshold: number) {
  const c = new EffectComposer(gl, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
  c.addPass(new RenderPass(scene, cam)); c.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), strength, radius, threshold)); c.addPass(new OutputPass());
  return c;
}

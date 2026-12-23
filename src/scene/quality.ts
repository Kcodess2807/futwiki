export const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

const chip = () => {
  const gl = document.createElement("canvas").getContext("webgl2", { powerPreference: "high-performance" }), info = gl?.getExtension("WEBGL_debug_renderer_info");
  const name = gl ? String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : "";
  gl?.getExtension("WEBGL_lose_context")?.loseContext();
  return name;
};
/** Phones and built-in graphics get the same scene with a thinner crowd, one shadow light and no glow pass. */
export const LITE = matchMedia("(pointer: coarse)").matches || innerWidth < 720 || /intel|mali|adreno|powervr|swiftshader|basic render/i.test(chip());

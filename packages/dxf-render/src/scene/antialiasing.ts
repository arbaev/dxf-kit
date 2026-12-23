import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { SSAARenderPass } from "three/addons/postprocessing/SSAARenderPass.js";
import { SMAAPass } from "three/addons/postprocessing/SMAAPass.js";
import { FXAAPass } from "three/addons/postprocessing/FXAAPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

export type AntialiasingMode =
  | "none"
  | "msaa"
  | "smaa"
  | "fxaa"
  | "ssaa"
  /**
   * @deprecated three r188 removed TAARenderPass; "taa" now behaves as "msaa".
   * Will be removed in the next major release.
   */
  | "taa";

let taaWarned = false;

/** Map deprecated AA modes to supported ones (warns once per page). */
function resolveAaMode(mode: AntialiasingMode): Exclude<AntialiasingMode, "taa"> {
  if (mode !== "taa") return mode;
  if (!taaWarned) {
    taaWarned = true;
    console.warn(
      '[dxf-render] antialiasing "taa" is deprecated (TAARenderPass was removed in three r188); using "msaa".',
    );
  }
  return "msaa";
}

export interface CreateRendererOptions {
  aaMode?: AntialiasingMode;
  alpha?: boolean;
  preserveDrawingBuffer?: boolean;
}

/**
 * Create a Three.js WebGLRenderer with the antialias flag set per AA mode.
 * MSAA uses native hardware multisampling (antialias: true); other modes
 * apply post-processing via createComposer() and use antialias: false.
 */
export function createRenderer(opts: CreateRendererOptions = {}): THREE.WebGLRenderer {
  const { alpha = true, preserveDrawingBuffer = true } = opts;
  const aaMode = resolveAaMode(opts.aaMode ?? "msaa");
  const renderer = new THREE.WebGLRenderer({
    antialias: aaMode === "msaa",
    alpha,
    preserveDrawingBuffer,
  });
  renderer.sortObjects = false;
  // Layout viewports clip the model with per-material planes
  renderer.localClippingEnabled = true;
  return renderer;
}

export interface CreateComposerOptions {
  aaMode: AntialiasingMode;
  scene: THREE.Scene;
  camera: THREE.Camera;
  renderer: THREE.WebGLRenderer;
}

export interface AntialiasingPipeline {
  /** EffectComposer for post-processing AA modes; null for msaa/none (render direct). */
  composer: EffectComposer | null;
  /**
   * @deprecated Always null: the TAA mode was removed (three r188 dropped TAARenderPass).
   * Kept for type compatibility; will be removed in the next major release.
   */
  taaPass: { accumulateIndex: number } | null;
}

/**
 * Build the post-processing pipeline for the given AA mode.
 * Returns { composer: null, taaPass: null } for msaa/none — caller should
 * call renderer.render(scene, camera) directly. For other modes, returns a
 * configured EffectComposer to be invoked via composer.render().
 */
export function createComposer(opts: CreateComposerOptions): AntialiasingPipeline {
  const { scene, camera, renderer } = opts;
  const aaMode = resolveAaMode(opts.aaMode);

  if (aaMode === "msaa" || aaMode === "none") {
    return { composer: null, taaPass: null };
  }

  const composer = new EffectComposer(renderer);

  if (aaMode === "ssaa") {
    composer.addPass(new SSAARenderPass(scene, camera));
  } else if (aaMode === "smaa") {
    composer.addPass(new RenderPass(scene, camera));
    const smaa = new SMAAPass();
    const size = new THREE.Vector2();
    renderer.getSize(size);
    const pixelRatio = renderer.getPixelRatio();
    smaa.setSize(size.x * pixelRatio, size.y * pixelRatio);
    composer.addPass(smaa);
  } else if (aaMode === "fxaa") {
    composer.addPass(new RenderPass(scene, camera));
    const fxaa = new FXAAPass();
    const size = new THREE.Vector2();
    renderer.getSize(size);
    const pixelRatio = renderer.getPixelRatio();
    fxaa.setSize(size.x * pixelRatio, size.y * pixelRatio);
    composer.addPass(fxaa);
  }

  // OutputPass converts from linear to sRGB color space for correct color display
  composer.addPass(new OutputPass());
  return { composer, taaPass: null };
}

/**
 * Returns true if the user has enabled "reduce motion" in their OS.
 * Use this to skip progressive/animated rendering effects.
 */
export function isReducedMotionPreferred(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

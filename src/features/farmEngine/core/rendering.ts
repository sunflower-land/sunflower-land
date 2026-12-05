import Phaser from "phaser";

/**
 * Render scale for the canvas backing store, following project-ii's model:
 * the canvas is sized at CSS pixels * DPR and squeezed back down via
 * `zoom: 1 / DPR`, so the world renders at native device resolution and the
 * browser's final composite is a clean integer downscale.
 *
 * This is what makes fractional art magnification look smooth: our parity
 * magnification is PIXEL_SCALE (2.625) CSS px per source px — fractional, so
 * texels would alternate 2px and 3px on a 1x buffer ("pixel inconsistency").
 * Rendered into a DPR-supersampled buffer the variation shrinks to a
 * physical pixel (a fraction of a CSS pixel) and reads as uniform texels.
 *
 * Floored at 2: low-density displays supersample at 2x and downscale 2:1.
 * Integer values keep NEAREST-filtered pixel art crisp through the
 * downscale. Large windows give that floor up to stay inside a pixel
 * budget (below), and draw 1:1 instead.
 */
/**
 * Coarse-pointer devices (phones/tablets). Backing-store and MSAA memory
 * scale with DPR², and mobile WebKit kills the tab well before a desktop
 * would — these devices trade a step of supersampling for headroom.
 */
export const IS_COARSE_POINTER =
  typeof window.matchMedia === "function" &&
  window.matchMedia("(pointer: coarse)").matches;

/**
 * Backing-store budget in physical pixels. Every canvas-sized buffer (the
 * drawing buffer, its MSAA and depth-stencil, Phaser's full-screen render
 * targets, Text resolution) scales with CSS area x DPR², so the 2x floor on
 * a DPR-1 monitor costs 4x the pixels the display can show: a 1080p window
 * became a 3840x2160 canvas and a 1440p one 5120x2880, several times the GPU
 * memory of a Retina laptop's 2880x1800. Above the budget DPR steps down,
 * never below 1; a 1440x900 window at 2x (5.2 M px) and every phone fit
 * under it, so they keep their supersampling.
 */
const DPR_PIXEL_BUDGET = 6e6;

/**
 * Whether WebGL here is software-rendered or flagged slow by the browser
 * (old integrated GPUs on blocklisted drivers fall back to SwiftShader or a
 * basic display driver). Probed once with a throwaway context.
 */
function slowWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas");
    const fast = canvas.getContext("webgl", {
      failIfMajorPerformanceCaveat: true,
    });
    if (!fast) return true;
    const info = fast.getExtension("WEBGL_debug_renderer_info");
    const renderer = info
      ? String(fast.getParameter(info.UNMASKED_RENDERER_WEBGL))
      : "";
    fast.getExtension("WEBGL_lose_context")?.loseContext();
    return /swiftshader|llvmpipe|softpipe|basic render|software/i.test(
      renderer,
    );
  } catch {
    return false;
  }
}

/**
 * Low-power desktops (2-core/4-thread CPUs with 4 GB or less, or software
 * WebGL) can't afford to supersample: on a DPR-1 monitor the 2x floor is 4x
 * the pixels the screen shows, every frame.
 */
const lowPower = (): boolean => {
  const nav = navigator as Navigator & { deviceMemory?: number };
  const weakMachine =
    (navigator.hardwareConcurrency ?? 8) <= 4 && (nav.deviceMemory ?? 8) <= 4;
  return weakMachine || slowWebGL();
};

const preferredDpr =
  // On a DPR-1 screen a low-power machine draws 1:1, as the DOM farm did.
  (window.devicePixelRatio || 1) < 1.5 && !IS_COARSE_POINTER && lowPower()
    ? 1
    : Phaser.Math.Clamp(
        Math.round(window.devicePixelRatio || 1),
        2,
        // A DPR-3 phone still supersamples at 2x; the fractional composite
        // that costs is invisible next to the ~2.25x framebuffer memory it
        // saves.
        IS_COARSE_POINTER ? 2 : 4,
      );

function budgetedDpr(dpr: number): number {
  const cssPixels = window.innerWidth * window.innerHeight;
  let budgeted = dpr;
  while (budgeted > 1 && cssPixels * budgeted * budgeted > DPR_PIXEL_BUDGET) {
    budgeted -= 1;
  }
  return budgeted;
}

/**
 * Fixed for the session (read when the engine module loads), like the 2x
 * floor before it: resizing the window later does not change it.
 */
export const DPR = budgetedDpr(preferredDpr);

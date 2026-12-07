/**
 * Render scale for the canvas backing store: the canvas is sized at CSS
 * pixels * DPR and squeezed back down via `zoom: 1 / DPR`, so the world draws
 * straight into the screen's own pixels.
 *
 * "Every pixel is one pixel": the browser composites the canvas 1:1, as the
 * DOM farm's `image-rendering: pixelated` <img>s were. Any other ratio makes
 * the compositor resample the whole frame, and it does that bilinearly: a
 * 2x buffer on a 125% or 150% Windows display (DPR 1.25 / 1.5) was squeezed
 * 0.625x / 0.75x and every texel edge came out soft. So DPR follows
 * window.devicePixelRatio exactly, fractions included, and never exceeds it.
 * Texels at the fractional zoom (2.625 CSS px per source px, x DPR) then
 * alternate between whole device-pixel widths, exactly as the DOM farm's did.
 *
 * Where the buffer has to be smaller than the screen (phones, low-power
 * desktops, windows over the pixel budget) the canvas is upscaled with
 * `image-rendering: pixelated` [engineHost.ts], which stays crisp.
 */
/**
 * Coarse-pointer devices (phones/tablets). Backing-store and MSAA memory
 * scale with DPR², and mobile WebKit kills the tab well before a desktop
 * would — these devices trade a step of resolution for headroom.
 */
export const IS_COARSE_POINTER =
  typeof window.matchMedia === "function" &&
  window.matchMedia("(pointer: coarse)").matches;

/**
 * Backing-store budget in physical pixels. Every canvas-sized buffer (the
 * drawing buffer, its depth-stencil, Phaser's full-screen render targets,
 * Text resolution) scales with CSS area x DPR², so a big high-density window
 * (a 5K iMac, a 4K monitor at 150%) would draw several times a Retina
 * laptop's 2880x1800 every frame. Above the budget DPR steps down
 * [budgetedDpr]; a 1440x900 window at 2x (5.2 M px) and every phone fit.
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
 * WebGL) draw at 1x CSS pixels on a low-density screen, whatever its DPR.
 */
const lowPower = (): boolean => {
  const nav = navigator as Navigator & { deviceMemory?: number };
  const weakMachine =
    (navigator.hardwareConcurrency ?? 8) <= 4 && (nav.deviceMemory ?? 8) <= 4;
  return weakMachine || slowWebGL();
};

/** The screen's own DPR. */
const DEVICE_DPR = window.devicePixelRatio || 1;

/**
 * The largest buffer scale worth drawing at: the screen's DPR, less on
 * devices that trade resolution for memory or speed. Never above the screen:
 * extra pixels would only be thrown away by a blurring downscale.
 */
const preferredDpr = (): number => {
  // On a low-density screen a low-power machine draws 1:1 CSS px, as before.
  if (DEVICE_DPR < 1.5 && !IS_COARSE_POINTER && lowPower()) {
    return Math.min(DEVICE_DPR, 1);
  }
  // Phones cap at 2: a DPR-3 buffer is ~2.25x the framebuffer memory, and
  // mobile WebKit kills the tab well before a desktop would.
  return Math.min(DEVICE_DPR, IS_COARSE_POINTER ? 2 : 4);
};

/**
 * Fit the preferred scale under the pixel budget. Steps down first to whole
 * fractions of the screen's DPR (device / 2, / 3...), whose pixelated upscale
 * is an exact integer one, and to 1 as the floor.
 */
export function budgetedDpr(
  preferred: number,
  device: number,
  cssPixels: number,
): number {
  const fits = (dpr: number) => cssPixels * dpr * dpr <= DPR_PIXEL_BUDGET;
  if (preferred <= 1 || fits(preferred)) return preferred;
  for (let divisor = 2; device / divisor >= 1; divisor++) {
    const dpr = device / divisor;
    if (dpr < preferred && fits(dpr)) return dpr;
  }
  return 1;
}

/**
 * Fixed for the session (read when the engine module loads): resizing the
 * window later does not change it.
 */
export const DPR = budgetedDpr(
  preferredDpr(),
  DEVICE_DPR,
  window.innerWidth * window.innerHeight,
);

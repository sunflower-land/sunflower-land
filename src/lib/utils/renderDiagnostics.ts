/**
 * Graphics details players can paste into a bug report [Settings > About],
 * and the software-rendering check behind the hardware acceleration tip.
 * Dependency-free: the farm engine registers its live numbers here, so
 * reading them never loads the engine.
 */

type GpuInfo = { renderer: string; software: boolean };

let gpu: GpuInfo | undefined;

/**
 * The WebGL renderer and whether it is a software one (SwiftShader,
 * llvmpipe, Microsoft Basic Render): hardware acceleration is off or the
 * driver is blocklisted, so every frame is drawn by the CPU. Probed once.
 */
export function gpuInfo(): GpuInfo {
  if (gpu) return gpu;
  try {
    const canvas = document.createElement("canvas");
    const fast = canvas.getContext("webgl", {
      failIfMajorPerformanceCaveat: true,
    });
    const gl = fast ?? canvas.getContext("webgl");
    const info = gl?.getExtension("WEBGL_debug_renderer_info");
    const renderer =
      gl && info
        ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))
        : gl
          ? String(gl.getParameter(gl.RENDERER))
          : "none";
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    gpu = {
      renderer,
      software:
        !fast ||
        /swiftshader|llvmpipe|softpipe|basic render|software/i.test(renderer),
    };
  } catch {
    gpu = { renderer: "unknown", software: false };
  }
  return gpu;
}

type EngineDiagnostics = () => Record<string, string | number>;

let engine: EngineDiagnostics | undefined;

/** The farm engine reports its canvas, scale and frame rate here. */
export function registerEngineDiagnostics(source: EngineDiagnostics) {
  engine = source;
  return () => {
    if (engine === source) engine = undefined;
  };
}

/** A plain-text report, one "key: value" per line. */
export function renderDiagnostics(version: string | undefined): string {
  const nav = navigator as Navigator & { deviceMemory?: number };
  const { renderer, software } = gpuInfo();
  const lines: Record<string, string | number> = {
    version: version ?? "unknown",
    browser: navigator.userAgent,
    gpu: renderer,
    softwareRendering: software ? "yes" : "no",
    devicePixelRatio: window.devicePixelRatio,
    window: `${window.innerWidth}x${window.innerHeight}`,
    cpuThreads: navigator.hardwareConcurrency ?? "unknown",
    memoryGb: nav.deviceMemory ?? "unknown",
    ...(engine?.() ?? { engine: "not running" }),
  };
  return Object.entries(lines)
    .map(([key, value]) => `${key}: ${value}`)
    .join("\n");
}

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

/**
 * Session health for a feedback report: main-thread stalls (long tasks,
 * Chromium only) and the last few uncaught errors. Installed once, when the
 * farm engine starts; a PerformanceObserver and two listeners, no polling.
 */
const MAX_ERRORS = 5;
const session = {
  startedAt: 0,
  longTasks: 0,
  longTaskMs: 0,
  worstLongTaskMs: 0,
  longTasksSupported: false,
  errors: [] as string[],
};

const recordError = (message: string) => {
  session.errors.push(message.slice(0, 200));
  if (session.errors.length > MAX_ERRORS) session.errors.shift();
};

export function trackSessionHealth() {
  if (session.startedAt) return;
  session.startedAt = performance.now();
  try {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        session.longTasks += 1;
        session.longTaskMs += entry.duration;
        session.worstLongTaskMs = Math.max(
          session.worstLongTaskMs,
          entry.duration,
        );
      }
    }).observe({ entryTypes: ["longtask"] });
    session.longTasksSupported = true;
  } catch {
    // Safari and Firefox have no longtask entries.
  }
  window.addEventListener("error", (event) =>
    recordError(event.message || String(event.error)),
  );
  window.addEventListener("unhandledrejection", (event) =>
    recordError(
      `unhandled: ${event.reason instanceof Error ? event.reason.message : String(event.reason)}`,
    ),
  );
}

function sessionHealth(): Record<string, string | number> {
  if (!session.startedAt) return {};
  const minutes = (performance.now() - session.startedAt) / 60_000;
  const memory = (performance as { memory?: { usedJSHeapSize: number } })
    .memory;
  return {
    sessionMinutes: Math.round(minutes * 10) / 10,
    ...(session.longTasksSupported
      ? {
          // Each one is a freeze of 50ms or more on the main thread.
          longTasks: session.longTasks,
          longTasksPerMinute:
            Math.round((session.longTasks / Math.max(minutes, 1)) * 10) / 10,
          longTaskSeconds: Math.round(session.longTaskMs / 100) / 10,
          worstFreezeMs: Math.round(session.worstLongTaskMs),
        }
      : { longTasks: "unsupported" }),
    ...(memory
      ? { jsHeapMb: Math.round(memory.usedJSHeapSize / 1048576) }
      : {}),
    ...Object.fromEntries(
      session.errors.map((message, index) => [`error${index + 1}`, message]),
    ),
  };
}

/** A plain-text report, one "key: value" per line. */
export function renderDiagnostics(
  version: string | undefined,
  extra: Record<string, string | number> = {},
): string {
  const nav = navigator as Navigator & { deviceMemory?: number };
  const { renderer, software } = gpuInfo();
  const lines: Record<string, string | number> = {
    ...extra,
    version: version ?? "unknown",
    browser: navigator.userAgent,
    gpu: renderer,
    softwareRendering: software ? "yes" : "no",
    devicePixelRatio: window.devicePixelRatio,
    window: `${window.innerWidth}x${window.innerHeight}`,
    cpuThreads: navigator.hardwareConcurrency ?? "unknown",
    memoryGb: nav.deviceMemory ?? "unknown",
    ...(engine?.() ?? { engine: "not running" }),
    ...sessionHealth(),
  };
  return Object.entries(lines)
    .map(([key, value]) => `${key}: ${value}`)
    .join("\n");
}

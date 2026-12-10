import { gpuInfo } from "lib/utils/renderDiagnostics";

/**
 * [Settings > GPU acceleration]. Off, the farm engine assumes every frame is
 * drawn by the CPU: a lower frame rate and a 1x canvas [engineHost.ts,
 * rendering.ts].
 *
 * Until the player picks, it follows the browser: off when WebGL is
 * software-rendered (hardware acceleration disabled or a blocklisted
 * driver), so turning the browser's acceleration back on restores it.
 */
const LOCAL_STORAGE_KEY = "settings.gpuAcceleration";

export function cacheGpuAccelerationSetting(on: boolean) {
  localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(on));
}

export function getGpuAccelerationSetting(): boolean {
  try {
    const cached = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (cached) return JSON.parse(cached) === true;
  } catch {
    // Storage blocked or a corrupt value: fall back to the browser's answer.
  }
  return !gpuInfo().software;
}

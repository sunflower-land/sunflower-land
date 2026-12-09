import React, { useEffect, useState } from "react";

import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { BootCover, BOOT_COVER_FADE_MS } from "./BootCover";
import { loadProgress } from "../core/assets";
import type { FarmScene } from "../scenes/FarmScene";

/**
 * What the player sees while a surface's first textures arrive.
 *
 * The scene itself starts veiled and dissolves in when it is ready
 * [FarmScene.revealWhenReady], so this component only has to cover what the
 * canvas can't:
 *
 * - Cold boot (the engine was just created): an opaque cover above the
 *   HUD but under modals — the HUD would otherwise sit over an empty world —
 *   showing the loading screen's ocean [BootCover], crossfading into the
 *   scene as it dissolves in.
 * - Warm hop (farm <-> interior on a running engine): nothing at all. The
 *   surface being left stays on screen until the new one has drawn and
 *   swaps in [FarmPhaser holdScene]. Only if a surface's first visit is
 *   slow does a small label appear, so the wait never reads as a hang.
 *
 * Readiness and progress are the scene's real state, not a guess: the first
 * version polled the loader every 150ms for two idle readings behind a bar
 * easing toward 90%, with a 600ms minimum — up to a second of cover over a
 * world that was already drawn.
 */

/** Warm hop: how long the veil may sit bare before the label explains it. */
const HOP_LABEL_DELAY_MS = 600;
const PROGRESS_POLL_MS = 80;

type Phase = "covering" | "fading" | "done";

export const FarmLoading: React.FC<{
  /** The mounted scene, once the engine has started it. */
  scene: FarmScene | undefined;
  /** True when the engine was already running (a hop, not a boot). */
  warm: boolean;
}> = ({ scene, warm }) => {
  const { t } = useAppTranslation();
  const [phase, setPhase] = useState<Phase>("covering");
  const [showDetail, setShowDetail] = useState(false);
  const [progress, setProgress] = useState(0);

  // Lift with the scene's own reveal.
  useEffect(() => {
    if (!scene) return;
    let cancelled = false;
    scene.revealed.then(() => {
      if (cancelled) return;
      performance.mark("farm:cover-lift");
      setProgress(100);
      setPhase("fading");
    });
    return () => {
      cancelled = true;
    };
  }, [scene]);

  useEffect(() => {
    if (phase !== "fading") return;
    const timer = setTimeout(() => setPhase("done"), BOOT_COVER_FADE_MS);
    return () => clearTimeout(timer);
  }, [phase]);

  // Warm hop: the label only appears if the wait is long enough to notice.
  // (The cold cover times its own panel [BootCover].)
  useEffect(() => {
    if (phase !== "covering" || !warm) return;
    const timer = setTimeout(() => setShowDetail(true), HOP_LABEL_DELAY_MS);
    return () => clearTimeout(timer);
  }, [phase, warm]);

  // Real progress: files settled over files asked for. The total grows as
  // renderers queue their slices, so only ever move the bar forward.
  useEffect(() => {
    if (phase !== "covering" || !scene || warm) return;
    const interval = setInterval(() => {
      const { requested, settled } = loadProgress(scene);
      if (!requested) return;
      const percentage = Math.min(99, (settled / requested) * 100);
      setProgress((current) => Math.max(current, percentage));
    }, PROGRESS_POLL_MS);
    return () => clearInterval(interval);
  }, [phase, scene, warm]);

  if (phase === "done") return null;

  if (warm) {
    if (!showDetail || phase !== "covering") return null;
    return (
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        <span className="text-sm text-white text-shadow">{t("loading")}</span>
      </div>
    );
  }

  return <BootCover fading={phase === "fading"} progress={progress} />;
};

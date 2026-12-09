import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { SUNNYSIDE } from "assets/sunnyside";
import { ITEM_DETAILS } from "features/game/types/images";
import { PIXEL_SCALE } from "features/game/lib/constants";
import { Panel } from "components/ui/Panel";
import { ResizableBar } from "components/ui/ProgressBar";
import { useAppTranslation } from "lib/i18n/useAppTranslations";

/**
 * The cold-boot cover over the Phaser farm. Kept free of engine imports: it is
 * also the Suspense fallback while the engine chunk downloads [lazyFarm.tsx],
 * then FarmLoading keeps showing it until the scene is ready.
 *
 * It draws the same ocean as the game's loading screen [Ocean.tsx], tile for
 * tile, so the loading screen hands over to it without a visible change, and
 * it then crossfades straight into the farm.
 */

/**
 * Hold the panel back so a fast load only shows the ocean. Longer than a
 * typical warm-cache boot (~350ms): at that length the panel faded in just as
 * the farm was ready and flashed for a couple of hundred ms.
 */
const PANEL_DELAY_MS = 900;
/** Long enough to read as a crossfade, short enough not to hold up play. */
export const BOOT_COVER_FADE_MS = 500;
/** Above the HUD (z-10), below Modal (z-50) — see the portal below. */
const COVER_Z_INDEX = 49;

/**
 * When the cover first appeared. The fallback and FarmLoading are separate
 * mounts of this cover, so the panel delay counts from the first of them,
 * not restart at the handover.
 */
let shownSince: number | undefined;

export const BootCover: React.FC<{
  fading?: boolean;
  /** 0-100; empty while the engine itself is still downloading. */
  progress?: number;
}> = ({ fading = false, progress }) => {
  const { t } = useAppTranslation();
  // Already past the delay at the fallback -> FarmLoading handover: start
  // shown, so the panel doesn't blink out and back in.
  const [showDetail, setShowDetail] = useState(
    () =>
      shownSince !== undefined &&
      performance.now() - shownSince >= PANEL_DELAY_MS,
  );

  useEffect(() => {
    shownSince ??= performance.now();
    const wait = Math.max(0, PANEL_DELAY_MS - (performance.now() - shownSince));
    const timer = setTimeout(() => setShowDetail(true), wait);
    return () => clearTimeout(timer);
  }, []);

  // The next boot (a remount of the farm) starts its own delay.
  useEffect(() => {
    if (fading) shownSince = undefined;
  }, [fading]);

  // Own body portal: the HUD portals to <body> with its own z-index, so the
  // cover must too (a child z-index inside the engine wrapper loses).
  //
  // It sits above the HUD (HudContainer z-10) but BELOW every Modal (z-50):
  // the farm shows load-time popups and auto-opened modals at once
  // [Game.tsx], so they must never sit hidden behind the cover with only
  // their open sound to say they're there.
  return createPortal(
    <div
      className="fixed inset-0 overflow-hidden flex items-center justify-center transition-opacity ease-in-out"
      style={{
        zIndex: COVER_Z_INDEX,
        opacity: fading ? 0 : 1,
        transitionDuration: `${BOOT_COVER_FADE_MS}ms`,
        pointerEvents: fading ? "none" : "auto",
      }}
    >
      {/* The loading screen's ocean [Ocean.tsx]: same tiling, island and tone. */}
      <div
        className="absolute inset-0"
        style={{
          backgroundColor: "#63c74d",
          backgroundRepeat: "repeat",
          backgroundImage: `url(${SUNNYSIDE.decorations.ocean})`,
          backgroundSize: `${64 * PIXEL_SCALE}px`,
          imageRendering: "pixelated",
          filter: "brightness(0.7)",
        }}
      >
        <img
          src={SUNNYSIDE.brand.water_landing}
          alt=""
          style={{
            position: "absolute",
            top: "50%",
            left: "50%",
            transform: "translate(-50%, -50%)",
            width: `${PIXEL_SCALE * 640}px`,
            maxWidth: "none",
            maxHeight: "none",
          }}
        />
      </div>

      <div
        className="relative w-72 max-w-[80vw] transition-opacity duration-200"
        style={{ opacity: showDetail && !fading ? 1 : 0 }}
      >
        <Panel>
          <div className="flex flex-col items-center p-3 gap-3">
            <img
              src={ITEM_DETAILS.Sunflower.image}
              alt=""
              className="w-10 animate-pulsate"
              style={{ imageRendering: "pixelated" }}
            />
            <span className="text-sm">{t("loading")}</span>
            <ResizableBar
              percentage={progress ?? 0}
              type="progress"
              outerDimensions={{ width: 60, height: 8 }}
            />
          </div>
        </Panel>
      </div>
    </div>,
    document.body,
  );
};

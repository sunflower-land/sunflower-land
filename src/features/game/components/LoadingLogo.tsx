import React from "react";

import { SUNNYSIDE } from "assets/sunnyside";
import { Label } from "components/ui/Label";
import { PIXEL_SCALE, TEST_FARM } from "features/game/lib/constants";
import { CONFIG } from "lib/config";
import { hasFeatureAccess } from "lib/flags";
import { useAppTranslation } from "lib/i18n/useAppTranslations";

/**
 * The logo and version label above the loading panel. Shared by the loading
 * screen [Game.tsx] and the farm's boot cover [BootCover.tsx], which must lay
 * it out identically so the logo doesn't move when one hands over to the
 * other.
 */
export const LoadingLogo: React.FC = () => {
  const { t } = useAppTranslation();
  const isEaster = hasFeatureAccess(TEST_FARM, "EASTER");

  return (
    <div className="relative flex items-center justify-center mb-4 w-full -mt-12 max-w-xl">
      <div className="w-[90%] relative">
        <img
          src={SUNNYSIDE.fx.sparkle}
          className="absolute animate-pulse"
          style={{
            width: `${PIXEL_SCALE * 8}px`,
            top: `${PIXEL_SCALE * 0}px`,
            right: `${PIXEL_SCALE * 0}px`,
          }}
        />
        <img
          id="logo"
          src={isEaster ? SUNNYSIDE.brand.easterlogo : SUNNYSIDE.brand.logo}
          className="w-full"
        />
        <div className="flex justify-center">
          <Label type="default" className="font-secondary">
            {CONFIG.RELEASE_VERSION?.split("-")[0]}
          </Label>
          {isEaster && (
            <Label
              secondaryIcon={SUNNYSIDE.icons.stopwatch}
              type="vibrant"
              className="ml-2"
            >
              {t("event.Easter")}
            </Label>
          )}
        </div>
      </div>
    </div>
  );
};

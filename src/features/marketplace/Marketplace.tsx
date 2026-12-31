import { SUNNYSIDE } from "assets/sunnyside";
import React, { useContext, useEffect, useCallback, useRef } from "react";
import sflIcon from "assets/icons/flower_token.webp";
import { MarketplaceNavigation } from "./components/home/MarketplaceHome";
import { useLocation, useNavigate } from "react-router";
import { PIXEL_SCALE } from "features/game/lib/constants";
import { OuterPanel } from "components/ui/Panel";
import { Context } from "features/game/GameProvider";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import type { MachineState } from "features/game/lib/gameMachine";
import { useSelector } from "@xstate/react";
import { MarketplaceIntroduction } from "./components/MarketplaceIntroduction";
import { formatNumber } from "lib/utils/formatNumber";
import { PlayerModal } from "features/social/PlayerModal";
import * as Auth from "features/auth/lib/Provider";
import { useSound } from "lib/utils/hooks/useSound";
import { noteControlSound } from "lib/utils/soundVariation";
import { getMarketplaceNavigationState } from "./lib/navigation";
import { getMarketplaceReturnRoute } from "./lib/marketplaceReturnRoute";

const _balance = (state: MachineState) => state.context.state.balance;
const _farmId = (state: MachineState) => state.context.farmId ?? 0;

export const Marketplace: React.FC = () => {
  const { gameService, fromRoute } = useContext(Context);
  const { authService } = useContext(Auth.Context);
  const balance = useSelector(gameService, _balance);
  const farmId = useSelector(gameService, _farmId);
  const token =
    (authService.getSnapshot().context.user?.rawToken as string) ?? "";
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useAppTranslation();
  // Product navigation replaces location.state, so retain the state from when
  // the marketplace was opened until it is closed.
  const marketplaceNavigation = useRef(
    getMarketplaceNavigationState(location.state),
  );

  // A page, not a Modal, so it plays the panel close sound itself
  const closeSound = useSound("close");
  const handleClose = useCallback(() => {
    closeSound.play();
    // Closing can bring the inventory back: it opens silently after this sound
    noteControlSound();
    const returnTo = getMarketplaceReturnRoute({
      pathname: location.pathname,
      navigation: marketplaceNavigation.current,
      fromRoute,
    });

    navigate(returnTo, {
      replace: true,
      state: marketplaceNavigation.current?.restore
        ? { marketplaceRestore: marketplaceNavigation.current.restore }
        : undefined,
    });
  }, [closeSound, location.pathname, fromRoute, navigate]);

  // exit marketplace if Escape key is pressed
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        handleClose();
      }
    };

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [handleClose]);

  return (
    <>
      <PlayerModal
        loggedInFarmId={farmId}
        token={token}
        hasAirdropAccess={false}
      />
      <MarketplaceIntroduction />
      <div className="bg-[#181425] w-full h-full safe-area-inset-top safe-area-inset-bottom">
        <OuterPanel className="h-full">
          <div
            className="relative flex w-full justify-between pr-10 items-center  mr-auto h-[70px]  mb-0.5"
            style={{}}
          >
            <div
              className="absolute inset-0 w-full h-full -z-0 rounded-sm"
              // Repeating pixel art image background
              style={{
                backgroundImage: `url(${SUNNYSIDE.announcement.marketplace})`,

                imageRendering: "pixelated",
                backgroundSize: "320px",
                backgroundPosition: "center",
              }}
            />
            <div className="z-10 pl-4">
              <p className="text-lg text-white z-10 text-shadow">
                {t("marketplace")}
              </p>
              <p className="text-xs text-white z-10 text-shadow">
                {t("marketplace.buy")}
              </p>
            </div>

            <div className="flex items-center z-10">
              <img src={sflIcon} className="w-8 mr-1" />
              <p className="text-sm text-white">
                {formatNumber(balance, { decimalPlaces: 4 })}
              </p>
            </div>
            <img
              src={SUNNYSIDE.icons.close}
              className="flex-none cursor-pointer absolute right-2"
              onClick={handleClose}
              style={{
                width: `${PIXEL_SCALE * 11}px`,
                height: `${PIXEL_SCALE * 11}px`,
              }}
            />
          </div>

          <div style={{ height: "calc(100% - 70px)" }}>
            <MarketplaceNavigation />
          </div>
        </OuterPanel>
      </div>
    </>
  );
};

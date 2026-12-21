import { hasFeatureAccess } from "lib/flags";
import {
  ARCHIVE_ISLAND_LEVEL,
  hasArchiveIslandAccess,
} from "features/game/types/archive";
import classNames from "classnames";
import React, { useContext, useState } from "react";

import worldMap from "assets/map/world_map.png";
import holiday2026WorldMap from "assets/map/holiday_2026_world_map.png";

import { Context } from "features/game/GameProvider";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { SUNNYSIDE } from "assets/sunnyside";
import { useNavigate, useLocation } from "react-router";
import { OuterPanel } from "components/ui/Panel";
import { useSound } from "lib/utils/hooks/useSound";
import {
  getAscensionLevel,
  meetsLevelRequirement,
} from "features/game/lib/level";
import { Label } from "components/ui/Label";
import { isMobile } from "mobile-device-detect";
import { useSelector } from "@xstate/react";
import { hasPlazaAccess } from "features/island/delivery/lib/onboarding";
import { isAsciiText } from "lib/utils/textSupport";
import { PIXEL_SCALE } from "features/game/lib/constants";
import {
  useIsStarterPointerTurn,
  useStarterWeatherItem,
} from "features/game/expansion/components/temperateSeason/useStarterWeatherItem";
import { useTimeBasedFeatureAccess } from "lib/utils/hooks/useTimeBasedFeatureAccess";

const showDebugBorders = false;

const MapLabel: React.FC<{ children: string }> = ({ children }) => (
  <span
    className="map-text text-xxs sm:text-sm"
    style={{
      fontFamily: isAsciiText(children) ? undefined : "var(--font-family)",
    }}
  >
    {children}
  </span>
);

export const WorldMap: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { gameService } = useContext(Context);
  const state = useSelector(gameService, (state) => state.context.state);
  const { t } = useAppTranslation();

  const navigate = useNavigate();

  const travel = useSound("travel");

  const [showPopup, setShowPopup] = useState(false);

  const [reqLvl, setReqLvl] = useState(1);

  const ascension = getAscensionLevel({
    experience: state.bumpkin.experience ?? 0,
    ascensionLevel: state.island.ascensionLevel ?? 0,
  });
  const hasLevel = (level: number) =>
    meetsLevelRequirement(ascension, { ascension: 0, level });
  // The plaza opens early for tutorial players with Sunflowers to deliver
  const plazaAccess = hasPlazaAccess(state);
  // The free weather item waits at Bailey's in the Plaza, after any other
  // tutorial pointer, the calendar's included. Only from the farm: in the
  // world the player is on their way already.
  const starter = useStarterWeatherItem();
  const isStarterPointerTurn = useIsStarterPointerTurn();
  const inWorld = useLocation().pathname.startsWith("/world");
  const showPlazaHelper =
    plazaAccess && !!starter && !inWorld && isStarterPointerTurn;
  const hasFaction = state.faction;
  const hasArchive = hasFeatureAccess(state, "ARCHIVE_ISLAND");
  const canVisitArchive = hasArchiveIslandAccess(state);
  const canTeleportToFactionHouse = hasLevel(7) && hasFaction;
  const isHoliday2026EventActive = useTimeBasedFeatureAccess(
    "HOLIDAY_2026_EVENT_FLAG",
  );

  const getFactionHouseRoute = () => {
    switch (hasFaction?.name) {
      case "bumpkins":
        return "/world/bumpkin_house";
      case "goblins":
        return "/world/goblin_house";
      case "nightshades":
        return "/world/nightshade_house";
      case "sunflorians":
        return "/world/sunflorian_house";
      default:
        return "";
    }
  };

  return (
    <OuterPanel className="w-full relative shadow-xl">
      <img
        src={isHoliday2026EventActive ? holiday2026WorldMap : worldMap}
        className="w-full"
      />
      {!plazaAccess && (
        <Label
          type="danger"
          className="absolute bottom-2"
          icon={SUNNYSIDE.icons.lock}
          style={{ left: "50%", transform: "translateX(-50%)" }}
        >
          <span className="text-xxs sm:text-sm">
            {t("world.intro.levelUpToTravel")}
          </span>
        </Label>
      )}

      <img
        src={SUNNYSIDE.icons.close}
        className="w-8 absolute top-2 right-2 cursor-pointer"
        onClick={onClose}
      />

      {/* Infernos */}
      <div
        style={{
          width: "18%",
          height: "24%",
          border: showDebugBorders ? "2px solid red" : "",
          position: "absolute",
          left: "3%",
          bottom: "62%",
        }}
        className={`flex justify-center items-center cursor-pointer ${
          hasLevel(30) ? "cursor-pointer" : "cursor-not-allowed"
        }`}
        onClick={() => {
          if (!hasLevel(30)) return;
          travel.play();
          navigate("/world/infernos");
          onClose();
        }}
      >
        {!hasLevel(30) ? (
          isMobile ? (
            <img
              src={SUNNYSIDE.icons.lock}
              className="h-4 sm:h-6 ml-1 img-highlight"
              onClick={() => {
                setShowPopup(true);
                setReqLvl(30);
                setTimeout(() => {
                  setShowPopup(false);
                }, 1300);
              }}
            />
          ) : (
            <Label
              type="default"
              icon={SUNNYSIDE.icons.lock}
              className="text-sm"
            >
              {t("world.lvl.requirement", { lvl: 30 })}
            </Label>
          )
        ) : (
          <MapLabel>{t("world.infernos")}</MapLabel>
        )}
      </div>
      <div
        style={{
          width: "18%",
          height: "24%",
          border: showDebugBorders ? "2px solid red" : "",
          position: "absolute",
          left: "78.5%",
          bottom: "52%",
        }}
        className={classNames("flex justify-center items-center", {
          "cursor-pointer": canVisitArchive,
          "cursor-not-allowed": hasArchive && !canVisitArchive,
        })}
        onClick={() => {
          if (!canVisitArchive) return;
          travel.play();
          navigate("/world/archive_island");
          onClose();
        }}
      >
        {canVisitArchive ? (
          <MapLabel>{t("world.archiveIsland")}</MapLabel>
        ) : hasArchive && !isMobile ? (
          <Label type="default" icon={SUNNYSIDE.icons.lock} className="text-sm">
            {t("world.lvl.requirement", { lvl: ARCHIVE_ISLAND_LEVEL.level })}
          </Label>
        ) : (
          <img
            src={SUNNYSIDE.icons.lock}
            className="h-4 sm:h-6 ml-1 img-highlight"
            onClick={() => {
              if (!hasArchive) return;
              setShowPopup(true);
              setReqLvl(ARCHIVE_ISLAND_LEVEL.level);
              setTimeout(() => {
                setShowPopup(false);
              }, 1300);
            }}
          />
        )}
      </div>

      <div
        style={{
          width: "27%",
          height: "34%",
          border: showDebugBorders ? "2px solid red" : "",
          position: "absolute",
          left: 0,
          bottom: 0,
        }}
        className="flex justify-center items-center cursor-pointer"
        onClick={() => {
          travel.play();
          navigate("/");
          onClose();
        }}
      >
        <MapLabel>{t("world.home")}</MapLabel>
      </div>

      <div
        style={{
          width: "18%",
          height: "24%",
          border: showDebugBorders ? "2px solid red" : "",
          position: "absolute",
          left: "35%",
          bottom: "20%",
        }}
        className={`flex justify-center items-center ${
          plazaAccess ? "cursor-pointer" : "cursor-not-allowed"
        }`}
        onClick={() => {
          if (!plazaAccess) return;
          travel.play();
          navigate("/world/plaza");
          onClose();
        }}
      >
        {!plazaAccess ? (
          isMobile ? (
            <img
              src={SUNNYSIDE.icons.lock}
              className="h-4 sm:h-6 ml-1 img-highlight"
              onClick={() => {
                setShowPopup(true);
                setReqLvl(2);
                setTimeout(() => {
                  setShowPopup(false);
                }, 1300);
              }}
            />
          ) : (
            <Label
              type="default"
              icon={SUNNYSIDE.icons.lock}
              className="text-sm"
            >
              {t("world.lvl.requirement", { lvl: 2 })}
            </Label>
          )
        ) : (
          <MapLabel>{t("world.plaza")}</MapLabel>
        )}
        {showPlazaHelper && (
          <img
            className="absolute z-30 animate-pulsate pointer-events-none"
            src={SUNNYSIDE.icons.click_icon}
            style={{
              width: `${PIXEL_SCALE * 14}px`,
              right: `${PIXEL_SCALE * -2}px`,
              bottom: `${PIXEL_SCALE * -2}px`,
            }}
          />
        )}
      </div>

      <div
        style={{
          width: "18%",
          height: "15%",
          border: showDebugBorders ? "2px solid red" : "",
          position: "absolute",
          left: "35%",
          bottom: "61%",
        }}
        className={`flex justify-center items-center ${
          hasLevel(7) ? "cursor-pointer" : "cursor-not-allowed"
        }`}
        onClick={() => {
          if (!hasLevel(7)) return;
          travel.play();
          navigate("/world/kingdom");
          onClose();
        }}
      >
        {!hasLevel(7) ? (
          isMobile ? (
            <img
              src={SUNNYSIDE.icons.lock}
              className="h-4 sm:h-6 ml-1 img-highlight"
              onClick={() => {
                setShowPopup(true);
                setReqLvl(7);
                setTimeout(() => {
                  setShowPopup(false);
                }, 1300);
              }}
            />
          ) : (
            <Label
              type="default"
              icon={SUNNYSIDE.icons.lock}
              className="text-sm"
            >
              {t("world.lvl.requirement", { lvl: 7 })}
            </Label>
          )
        ) : (
          <MapLabel>{t("world.kingdom")}</MapLabel>
        )}
      </div>

      <div
        style={{
          width: "18%",
          height: "15%",
          border: showDebugBorders ? "2px solid red" : "",
          position: "absolute",
          left: "35%",
          bottom: "46%",
        }}
        className={`flex justify-center items-center ${
          canTeleportToFactionHouse ? "cursor-pointer" : "cursor-not-allowed"
        }`}
        onClick={() => {
          if (!canTeleportToFactionHouse) return;
          travel.play();
          navigate(getFactionHouseRoute());
          onClose();
        }}
      >
        {!canTeleportToFactionHouse ? (
          !isMobile && !hasLevel(7) ? (
            <Label
              type="default"
              icon={SUNNYSIDE.icons.lock}
              className="text-sm"
            >
              {t("world.lvl.requirement", { lvl: 7 })}
            </Label>
          ) : (
            <img
              src={SUNNYSIDE.icons.lock}
              className="h-4 sm:h-6 ml-1 img-highlight"
              onClick={() => {
                setShowPopup(true);
                setReqLvl(7);
                setTimeout(() => {
                  setShowPopup(false);
                }, 1300);
              }}
            />
          )
        ) : (
          <MapLabel>{t("world.faction")}</MapLabel>
        )}
      </div>

      <div
        style={{
          width: "12%",
          height: "38%",
          border: showDebugBorders ? "2px solid red" : "",
          position: "absolute",
          left: "22%",
          bottom: "15%",
        }}
        className={`flex justify-center items-center ${
          hasLevel(4) ? "cursor-pointer" : "cursor-not-allowed"
        }`}
        onClick={() => {
          if (!hasLevel(4)) return;
          travel.play();
          navigate("/world/beach", {
            state: { previousSceneId: "default" },
          });
          onClose();
        }}
      >
        {!hasLevel(4) ? (
          isMobile ? (
            <img
              src={SUNNYSIDE.icons.lock}
              className="h-4 sm:h-6 ml-1 img-highlight"
              onClick={() => {
                setShowPopup(true);
                setReqLvl(4);
                setTimeout(() => {
                  setShowPopup(false);
                }, 1300);
              }}
            />
          ) : (
            <Label
              type="default"
              icon={SUNNYSIDE.icons.lock}
              className="text-sm"
            >
              {t("world.lvl.requirement", { lvl: 4 })}
            </Label>
          )
        ) : (
          <MapLabel>{t("world.beach")}</MapLabel>
        )}
      </div>

      {/* Digging — north-west of the beach hot-spot, same level gate */}
      <div
        style={{
          width: "10%",
          height: "16%",
          border: showDebugBorders ? "2px solid red" : "",
          position: "absolute",
          left: "22%",
          bottom: "45%",
        }}
        className={`flex justify-center items-center ${
          hasLevel(4) ? "cursor-pointer" : "cursor-not-allowed"
        }`}
        onClick={() => {
          if (!hasLevel(4)) return;
          travel.play();
          navigate("/world/beach", {
            state: { previousSceneId: "digging" },
          });
          onClose();
        }}
      >
        {!hasLevel(4) ? (
          isMobile ? (
            <img
              src={SUNNYSIDE.icons.lock}
              className="h-4 sm:h-6 ml-1 img-highlight"
              onClick={() => {
                setShowPopup(true);
                setReqLvl(4);
                setTimeout(() => {
                  setShowPopup(false);
                }, 1300);
              }}
            />
          ) : (
            <Label
              type="default"
              icon={SUNNYSIDE.icons.lock}
              className="text-sm"
            >
              {t("world.lvl.requirement", { lvl: 4 })}
            </Label>
          )
        ) : (
          <MapLabel>{t("world.digging")}</MapLabel>
        )}
      </div>

      <div
        style={{
          width: "35%",
          height: "34%",
          border: showDebugBorders ? "2px solid red" : "",
          position: "absolute",
          right: "0%",
          bottom: "0%",
        }}
        className={`flex justify-center items-center ${
          hasLevel(5) ? "cursor-pointer" : "cursor-not-allowed"
        }`}
        onClick={() => {
          if (!hasLevel(5)) return;
          travel.play();
          navigate("/world/retreat");
          onClose();
        }}
      >
        {!hasLevel(5) ? (
          isMobile ? (
            <img
              src={SUNNYSIDE.icons.lock}
              className="h-4 sm:h-6 ml-1 img-highlight"
              onClick={() => {
                setShowPopup(true);
                setReqLvl(5);
                setTimeout(() => {
                  setShowPopup(false);
                }, 1300);
              }}
            />
          ) : (
            <Label
              type="default"
              icon={SUNNYSIDE.icons.lock}
              className="text-sm"
            >
              {t("world.lvl.requirement", { lvl: 5 })}
            </Label>
          )
        ) : (
          <MapLabel>{t("world.retreat")}</MapLabel>
        )}
      </div>

      {isHoliday2026EventActive && (
        <div
          style={{
            width: "22%",
            height: "16%",
            border: showDebugBorders ? "2px solid red" : "",
            position: "absolute",
            left: "40%",
            bottom: "0%",
          }}
          className={`flex justify-center items-center ${
            hasLevel(2) ? "cursor-pointer" : "cursor-not-allowed"
          }`}
          onClick={() => {
            if (!hasLevel(2)) return;
            travel.play();
            navigate("/world/holiday_island_2026");
            onClose();
          }}
        >
          {!hasLevel(2) ? (
            isMobile ? (
              <img
                src={SUNNYSIDE.icons.lock}
                className="h-4 sm:h-6 ml-1 img-highlight"
                onClick={() => {
                  setShowPopup(true);
                  setReqLvl(2);
                  setTimeout(() => {
                    setShowPopup(false);
                  }, 1300);
                }}
              />
            ) : (
              <Label
                type="default"
                icon={SUNNYSIDE.icons.lock}
                className="text-sm"
              >
                {t("world.lvl.requirement", { lvl: 2 })}
              </Label>
            )
          ) : (
            <MapLabel>{t("world.holidayEvent")}</MapLabel>
          )}
        </div>
      )}

      {showPopup && (
        <Label
          type="default"
          icon={SUNNYSIDE.icons.lock}
          style={{
            position: "absolute",
            left: "50%",
            top: "3%",
            transform: "translateX(-50%)",
            width: "max-content",
          }}
          className="transition duration-400 pointer-events-none"
        >
          <span className="text-xxs sm:text-sm">
            {reqLvl === 7 && hasLevel(7) && !hasFaction
              ? t("world.factionMembersOnly")
              : t("warning.level.required", { lvl: reqLvl })}
          </span>
        </Label>
      )}
    </OuterPanel>
  );
};

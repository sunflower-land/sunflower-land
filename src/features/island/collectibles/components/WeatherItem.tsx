import React, { useCallback, useContext, useState } from "react";
import { useSelector } from "@xstate/react";
import { Popover, PopoverButton, PopoverPanel } from "@headlessui/react";
import { Context } from "features/game/GameProvider";
import { useVisiting } from "lib/utils/visitUtils";
import {
  ITEM_DETAILS,
  getTranslatedItemName,
} from "features/game/types/images";
import { setImageWidth } from "lib/images";
import type { CollectibleProps } from "../Collectible";
import { SUNNYSIDE } from "assets/sunnyside";
import { PIXEL_SCALE } from "features/game/lib/constants";
import type { MachineState } from "features/game/lib/gameMachine";
import {
  getLureTier,
  WEATHER_ITEM_EVENTS,
  type WeatherItemName,
} from "features/game/types/weatherItems";
import { getCollectiblesAcrossLocations } from "features/game/lib/getCollectiblesAcrossLocations";
import {
  getUsedUntil,
  getWeatherEvents,
} from "features/game/lib/weatherItemCover";
import { RenewWeatherItem } from "features/game/components/RenewWeatherItem";
import { UpgradeWildflowerLure } from "features/game/components/UpgradeWildflowerLure";
import { useNow } from "lib/utils/hooks/useNow";
import { PRE_ACTION_TICK_MS } from "features/game/lib/timerDisplay";
import {
  SFTDetailPopoverBuffs,
  SFTDetailPopoverInnerPanel,
  SFTDetailPopoverLabel,
  SFTDetailPopoverTradeDetails,
} from "components/ui/SFTDetailPopover";
import { Label } from "components/ui/Label";
import { useAppTranslation } from "lib/i18n/useAppTranslations";

const _lureTier = (state: MachineState) => getLureTier(state.context.state);

type Props = CollectibleProps & {
  name: WeatherItemName;
};

/**
 * ready: unused, waiting for its next event. active: covering the event
 * running now. used: used on an event that has ended, shown greyed out.
 */
export type WeatherItemStatus = "ready" | "active" | "used";

/**
 * A placed weather item's status as of `now`. Exported for the Phaser farm
 * [farmEngine CollectibleRenderer].
 */
export const getWeatherItemStatus = (
  game: MachineState["context"]["state"],
  name: WeatherItemName,
  id: string,
  now: number,
): WeatherItemStatus => {
  const placement = getCollectiblesAcrossLocations(game, name).find(
    (collectible) => collectible.id === id,
  );
  if (!placement) return "ready";

  const usedUntil = getUsedUntil({
    game,
    item: name,
    placement,
    events: getWeatherEvents(game),
    now,
  });

  if (usedUntil === undefined) return "ready";

  return usedUntil <= now ? "used" : "active";
};

/** Exported for the Phaser farm's SFT popover [farmEngine SftPopoverUI]. */
export const WeatherItemStatusLabel: React.FC<{
  name: WeatherItemName;
  status: WeatherItemStatus;
  canRenew: boolean;
  className?: string;
}> = ({ name, status, canRenew, className }) => {
  const { t } = useAppTranslation();
  const event = t(`weather.events.${WEATHER_ITEM_EVENTS[name]}`);

  const label = {
    ready: {
      type: "default",
      text: t("weatherItem.status.ready", { event }),
    },
    active: {
      type: "success",
      text: t("weatherItem.status.active", { event }),
    },
    used: {
      type: "formula",
      text: canRenew
        ? t("weatherItem.status.usedRenew", { event })
        : t("weatherItem.status.used", { event }),
    },
  } as const;

  return (
    <Label type={label[status].type} className={className}>
      <span className="text-xs">{label[status].text}</span>
    </Label>
  );
};

const WeatherItemDetails: React.FC<{
  name: WeatherItemName;
  status: WeatherItemStatus;
  canRenew: boolean;
}> = ({ name, status, canRenew }) => {
  return (
    <SFTDetailPopoverInnerPanel>
      <SFTDetailPopoverLabel name={name} />
      <WeatherItemStatusLabel
        name={name}
        status={status}
        canRenew={canRenew}
        className="mx-2"
      />
      <SFTDetailPopoverBuffs name={name} />
      <SFTDetailPopoverTradeDetails name={name} />
    </SFTDetailPopoverInnerPanel>
  );
};

/**
 * A weather item on the farm. Once it has been used on an event that has
 * ended it shows greyed out, and clicking it opens the renew modal. Clicking
 * an unused Wildflower Lure opens its upgrade window.
 */
export const WeatherItem: React.FC<Props> = ({ name, id, location }) => {
  const { gameService, showAnimations } = useContext(Context);
  const { isVisiting } = useVisiting();
  const [showRenewModal, setShowRenewModal] = useState(false);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const lureTier = useSelector(gameService, _lureTier);
  const [isHovered, setIsHovered] = useState(false);
  // Live, so the status changes when its event starts or ends without a
  // reload.
  const now = useNow({ live: true, intervalMs: PRE_ACTION_TICK_MS });

  const status = useSelector(
    gameService,
    useCallback(
      (state: MachineState): WeatherItemStatus =>
        getWeatherItemStatus(state.context.state, name, id, now),
      [name, id, now],
    ),
  );

  // An unused Lure below the top tier opens the upgrade window on click, so
  // its details show on hover and its status in the window.
  if (
    status !== "used" &&
    name === "Wildflower Lure" &&
    !isVisiting &&
    lureTier < 4
  ) {
    return (
      <>
        <Popover>
          <PopoverButton
            as="div"
            className="cursor-pointer"
            onClick={() => {
              setIsHovered(false);
              setShowUpgradeModal(true);
            }}
            onMouseEnter={() => setIsHovered(true)}
            onMouseLeave={() => setIsHovered(false)}
          >
            <img
              src={ITEM_DETAILS[name].image}
              className="absolute left-1/2 transform -translate-x-1/2"
              alt={getTranslatedItemName(name)}
              style={{
                maxWidth: "none",
                bottom: 0,
              }}
              onLoad={(e) => {
                setImageWidth(e.currentTarget);
              }}
            />
          </PopoverButton>
          {isHovered && !showUpgradeModal && (
            <PopoverPanel
              static
              anchor={{ to: "left start" }}
              className="flex pointer-events-none"
            >
              <WeatherItemDetails
                name={name}
                status={status}
                canRenew={false}
              />
            </PopoverPanel>
          )}
        </Popover>

        <UpgradeWildflowerLure
          show={showUpgradeModal}
          onHide={() => setShowUpgradeModal(false)}
          id={id}
          location={location}
          status={
            <WeatherItemStatusLabel
              name={name}
              status={status}
              canRenew={false}
            />
          }
        />
      </>
    );
  }

  if (status !== "used") {
    return (
      <Popover>
        <PopoverButton as="div" className="cursor-pointer">
          <img
            src={ITEM_DETAILS[name].image}
            className="absolute left-1/2 transform -translate-x-1/2"
            alt={getTranslatedItemName(name)}
            style={{
              maxWidth: "none",
              bottom: 0,
            }}
            onLoad={(e) => {
              setImageWidth(e.currentTarget);
            }}
          />
        </PopoverButton>
        <PopoverPanel
          anchor={{ to: "left start" }}
          className="flex pointer-events-none"
        >
          <WeatherItemDetails name={name} status={status} canRenew={false} />
        </PopoverPanel>
      </Popover>
    );
  }

  // Clicking a used item opens the renew modal, so its details show on hover.
  return (
    <>
      <Popover>
        <PopoverButton
          as="div"
          className={isVisiting ? undefined : "cursor-pointer"}
          onClick={
            isVisiting
              ? undefined
              : () => {
                  setIsHovered(false);
                  setShowRenewModal(true);
                }
          }
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => setIsHovered(false)}
        >
          <div
            className="flex justify-center absolute w-full pointer-events-none z-30"
            style={{
              top: `${PIXEL_SCALE * -12}px`,
            }}
          >
            <img
              src={SUNNYSIDE.icons.expression_alerted}
              alt=""
              className={showAnimations ? "ready" : ""}
              style={{
                width: `${PIXEL_SCALE * 4}px`,
              }}
            />
          </div>

          <img
            src={ITEM_DETAILS[name].image}
            className="absolute left-1/2 transform -translate-x-1/2"
            alt={getTranslatedItemName(name)}
            style={{
              maxWidth: "none",
              bottom: 0,
              filter: "grayscale(100%)",
            }}
            onLoad={(e) => {
              setImageWidth(e.currentTarget);
            }}
          />
        </PopoverButton>
        {isVisiting ? (
          // Visitors can't renew, so a tap opens the details as usual.
          <PopoverPanel
            anchor={{ to: "left start" }}
            className="flex pointer-events-none"
          >
            <WeatherItemDetails name={name} status={status} canRenew={false} />
          </PopoverPanel>
        ) : (
          isHovered &&
          !showRenewModal && (
            <PopoverPanel
              static
              anchor={{ to: "left start" }}
              className="flex pointer-events-none"
            >
              <WeatherItemDetails name={name} status={status} canRenew />
            </PopoverPanel>
          )
        )}
      </Popover>

      <RenewWeatherItem
        show={showRenewModal}
        onHide={() => setShowRenewModal(false)}
        name={name}
        id={id}
        location={location}
      />
    </>
  );
};

import React from "react";
import type { MachineState } from "features/game/lib/gameMachine";
import {
  WEATHER_ITEM_EVENTS,
  type WeatherItemName,
} from "features/game/types/weatherItems";
import { getCollectiblesAcrossLocations } from "features/game/lib/getCollectiblesAcrossLocations";
import {
  getUsedUntil,
  getWeatherEvents,
} from "features/game/lib/weatherItemCover";
import { Label } from "components/ui/Label";
import { useAppTranslation } from "lib/i18n/useAppTranslations";

/**
 * ready: unused, waiting for its next event. active: covering the event
 * running now. used: used on an event that has ended, shown greyed out.
 */
export type WeatherItemStatus = "ready" | "active" | "used";

/** A placed weather item's status at `now`. */
export const getWeatherItemStatus = ({
  game,
  name,
  id,
  now,
}: {
  game: MachineState["context"]["state"];
  name: WeatherItemName;
  id: string;
  now: number;
}): WeatherItemStatus => {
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

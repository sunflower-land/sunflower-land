import Decimal from "decimal.js-light";
import React, { useContext, useState } from "react";
import { useSelector } from "@xstate/react";

import { Button } from "components/ui/Button";
import { Label } from "components/ui/Label";
import { StackedPanelView } from "components/ui/StackedPanelView";
import { Context } from "features/game/GameProvider";
import type { MachineState } from "features/game/lib/gameMachine";
import type { GameState, InventoryItemName } from "features/game/types/game";
import { COLLECTIBLE_BUFF_LABELS } from "features/game/types/collectibleItemBuffs";
import {
  ITEM_DETAILS,
  getTranslatedItemName,
} from "features/game/types/images";
import {
  WEATHER_ITEM_RECIPES,
  type WeatherItemName,
} from "features/game/types/weatherItems";
import { PIXEL_SCALE } from "features/game/lib/constants";
import { SUNNYSIDE } from "assets/sunnyside";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { getKeys } from "lib/object";
import {
  useIsStarterPointerTurn,
  useStarterWeatherItem,
} from "./useStarterWeatherItem";
import {
  canAffordItem,
  useWeatherItemPick,
  withLureFlower,
  WeatherItemChoice,
  WeatherItemRequirements,
} from "./WeatherItemRecipe";
import { playActionSound } from "lib/utils/actionSounds";

const ITEMS = getKeys(WEATHER_ITEM_RECIPES);

const _game = (state: MachineState) => state.context.state;

const owned = (game: GameState, item: InventoryItemName) =>
  game.inventory[item] ?? new Decimal(0);

interface Props {
  /** After the free item is claimed. */
  onClaimed?: () => void;
}

export const WeatherItemShop: React.FC<Props> = ({ onClaimed }) => {
  const { gameService } = useContext(Context);
  const { t } = useAppTranslation();
  const game = useSelector(gameService, _game);
  // Ticks every second so Claim goes as soon as the threat ends
  const starter = useStarterWeatherItem(1000);
  const isStarterPointerTurn = useIsStarterPointerTurn();

  // Opens on the free item, while there is one.
  const [selected, setSelected] = useState<WeatherItemName>(
    () => starter?.item ?? "Sandbag",
  );
  const pick = useWeatherItemPick(game, selected);
  const isFree = starter?.item === selected;

  const hasItem = owned(game, selected).gte(1);
  // A Lure's labels show what the picked flower gives.
  const labelGame = withLureFlower(game, pick.ingredient);
  const canCraft = !hasItem && pick.canPay;

  const craft = () => {
    gameService.send({
      type: "weatherItem.crafted",
      item: selected,
      ingredient: pick.ingredient,
    });
    playActionSound("buy");
  };

  const claim = () => {
    if (!starter) return;

    gameService.send({
      type: "weatherItem.claimed",
      startAt: starter.event.startAt,
    });
    const { context } = gameService.getSnapshot();
    // Only once it's in the chest: a captcha check can hold the claim back.
    if (context.state.weather?.starterItem?.startAt === starter.event.startAt) {
      playActionSound("claim_reward");
      onClaimed?.();
    }
  };

  return (
    <StackedPanelView
      title={getTranslatedItemName(selected)}
      titleIcon={ITEM_DETAILS[selected].image}
      selected
      details={
        <>
          {COLLECTIBLE_BUFF_LABELS[selected]?.(labelGame).map((label) => (
            <Label
              key={label.shortDescription}
              type={label.labelType}
              className="text-xs ml-1"
              icon={label.boostTypeIcon}
              secondaryIcon={label.boostedItemIcon}
            >
              {label.shortDescription}
            </Label>
          ))}
          <p className="text-xs mx-1">{ITEM_DETAILS[selected].description}</p>
          <p className="text-xxs mx-1 mb-1">{t("weatherShop.onePerFarm")}</p>
        </>
      }
      options={ITEMS.map((item) => ({
        id: item,
        image: ITEM_DETAILS[item].image,
        count: game.inventory[item],
        selected: selected === item,
        onClick: () => setSelected(item),
        // No ✓: players read it as "owned". Owned items show their count.
        status:
          owned(game, item).gte(1) ||
          canAffordItem(game, item) ||
          starter?.item === item
            ? undefined
            : "missing",
      }))}
      panels={[
        !isFree &&
          !!WEATHER_ITEM_RECIPES[selected].choice && {
            id: "choice",
            content: (
              <WeatherItemChoice game={game} item={selected} pick={pick} />
            ),
          },
        {
          id: "requirements",
          title: t("requirements"),
          content: isFree ? (
            <Label type="success">{t("free")}</Label>
          ) : (
            <WeatherItemRequirements
              game={game}
              ingredients={pick.ingredients}
            />
          ),
        },
      ]}
      action={
        isFree ? (
          <div className="relative">
            <Button onClick={claim}>{t("claim")}</Button>
            {isStarterPointerTurn && (
              <img
                className="absolute pointer-events-none z-30 animate-pulsate"
                src={SUNNYSIDE.icons.click_icon}
                style={{
                  width: `${PIXEL_SCALE * 18}px`,
                  right: `${PIXEL_SCALE * -4}px`,
                  top: `${PIXEL_SCALE * 2}px`,
                }}
              />
            )}
          </div>
        ) : (
          <Button disabled={!canCraft} onClick={craft}>
            {hasItem ? t("weatherShop.owned") : t("craft")}
          </Button>
        )
      }
    />
  );
};

import Decimal from "decimal.js-light";
import React, { useMemo, useState } from "react";

import { Label } from "components/ui/Label";
import {
  StackedOptionGrid,
  type StackedOption,
} from "components/ui/StackedPanelView";
import { RequirementLabel } from "components/ui/RequirementsLabel";
import type { GameState, InventoryItemName } from "features/game/types/game";
import {
  ITEM_DETAILS,
  getTranslatedItemName,
} from "features/game/types/images";
import {
  getWeatherItemIngredients,
  LURE_FLOWER_TIERS,
  type LureTier,
  WEATHER_ITEM_RECIPES,
  type WeatherItemName,
} from "features/game/types/weatherItems";
import type { FlowerName } from "features/game/types/flowers";
import { COLLECTIBLE_BUFF_LABELS } from "features/game/types/collectibleItemBuffs";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { getKeys } from "lib/object";
import { formatNumber } from "lib/utils/formatNumber";
import { getChestItemCount } from "features/island/hud/components/inventory/utils/inventory";

type Ingredients = Partial<Record<InventoryItemName, number>>;

const LURE_TIERS: LureTier[] = [1, 2, 3, 4];

// Flowers in the game's order, grouped by type (Pansy, Cosmos, ...).
const FLOWER_ORDER = getKeys(LURE_FLOWER_TIERS);
const flowerType = (flower: InventoryItemName) =>
  flower.replace(/^(Red|Yellow|Purple|White|Blue) /, "");
const FLOWER_TYPE_ORDER = [...new Set(FLOWER_ORDER.map(flowerType))];
const byFlowerType = (a: InventoryItemName, b: InventoryItemName) =>
  FLOWER_TYPE_ORDER.indexOf(flowerType(a)) -
    FLOWER_TYPE_ORDER.indexOf(flowerType(b)) ||
  FLOWER_ORDER.indexOf(a as FlowerName) - FLOWER_ORDER.indexOf(b as FlowerName);

/** What the player can spend: placed items (flowers, for one) don't count. */
export const available = (game: GameState, item: InventoryItemName) =>
  getChestItemCount(game, item);

const canAffordOption = (
  game: GameState,
  item: WeatherItemName,
  option: InventoryItemName,
) =>
  available(game, option).gte(WEATHER_ITEM_RECIPES[item].choice?.[option] ?? 0);

/**
 * Every option `item` offers, the ones the player can afford first (flowers
 * by how many the player holds).
 */
const sortOptions = (
  game: GameState,
  item: WeatherItemName,
): InventoryItemName[] => {
  const { choice } = WEATHER_ITEM_RECIPES[item];
  if (!choice) return [];

  const options =
    item === "Wildflower Lure"
      ? getKeys(choice).sort((a, b) =>
          available(game, b).cmp(available(game, a)),
        )
      : getKeys(choice);

  return [
    ...options.filter((option) => canAffordOption(game, item, option)),
    ...options.filter((option) => !canAffordOption(game, item, option)),
  ];
};

/**
 * The farm as it would be with a Wildflower Lure made from `ingredient`, so
 * the Lure's labels show what that flower gives. Unchanged for anything that
 * isn't a flower.
 */
export const withLureFlower = (
  game: GameState,
  ingredient: InventoryItemName | undefined,
): GameState =>
  ingredient &&
  Object.prototype.hasOwnProperty.call(LURE_FLOWER_TIERS, ingredient)
    ? {
        ...game,
        weather: {
          forecast: [],
          overlays: [],
          ...game.weather,
          lureFlower: ingredient as FlowerName,
        },
      }
    : game;

/** Whether the player can pay for `item` with at least one of its options. */
export const canAffordItem = (game: GameState, item: WeatherItemName) => {
  const { ingredients, choice } = WEATHER_ITEM_RECIPES[item];
  const fixed = getKeys(ingredients).every((name) =>
    available(game, name).gte(ingredients[name] ?? 0),
  );
  if (!choice) return fixed;

  return fixed && getKeys(choice).some((o) => canAffordOption(game, item, o));
};

/**
 * The player's pick for `item`'s recipe and what it costs. Only an option the
 * player can pay for can be picked; the pick holds while it still can be,
 * else it falls back to `preferred`, then to the first one that can.
 */
export function useWeatherItemPick(
  game: GameState,
  item: WeatherItemName,
  /** Lure only: flowers below this tier can't be picked. */
  minLureTier: LureTier = 1,
  /** Picked first while it can be, e.g. the Lure's current flower. */
  preferred?: InventoryItemName,
) {
  const [pick, setPick] = useState<{
    item: WeatherItemName;
    option: InventoryItemName;
  }>();

  // Sorted when the item changes, not on every count change, so paying never
  // moves the options under the player.
  const options = useMemo(
    () => sortOptions(game, item),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [item],
  );

  const canPick = (option: InventoryItemName) =>
    canAffordOption(game, item, option) &&
    (item !== "Wildflower Lure" ||
      LURE_FLOWER_TIERS[option as FlowerName] >= minLureTier);
  const picked = pick?.item === item ? pick.option : undefined;
  const ingredient =
    picked && canPick(picked)
      ? picked
      : preferred && canPick(preferred)
        ? preferred
        : options.find(canPick);

  // With nothing pickable, still show the fixed ingredients; canPay stays
  // false because the recipe needs a pick.
  const ingredients: Ingredients =
    getWeatherItemIngredients(item, ingredient) ??
    WEATHER_ITEM_RECIPES[item].ingredients;

  const canPay =
    (!WEATHER_ITEM_RECIPES[item].choice || !!ingredient) &&
    getKeys(ingredients).every((name) =>
      available(game, name).gte(ingredients[name] ?? 0),
    );

  return {
    options,
    ingredient,
    ingredients,
    canPick,
    canPay,
    setPick: (option: InventoryItemName) => setPick({ item, option }),
  };
}

/**
 * The beetle or flower picker for a recipe with a choice. `showLureBonus`
 * adds what the picked flower makes the Lure give, for screens that don't
 * show the Lure's labels already. Pass the same `minLureTier` given to
 * `useWeatherItemPick`.
 */
export const WeatherItemChoice: React.FC<{
  game: GameState;
  item: WeatherItemName;
  pick: ReturnType<typeof useWeatherItemPick>;
  showLureBonus?: boolean;
  /** Lure only: tiers below this one aren't shown. */
  minLureTier?: LureTier;
}> = ({ game, item, pick, showLureBonus = false, minLureTier = 1 }) => {
  const { t } = useAppTranslation();
  const { choice } = WEATHER_ITEM_RECIPES[item];
  if (!choice) return null;

  const { options, ingredient, canPick, setPick } = pick;
  const toOption = (option: InventoryItemName): StackedOption => ({
    id: option,
    image: ITEM_DETAILS[option].image,
    count: available(game, option),
    selected: ingredient === option,
    onClick: () => setPick(option),
    disabled: !canPick(option),
    status: canPick(option) ? undefined : "missing",
    caption: t("weatherShop.amount", {
      amount: formatNumber(choice[option] ?? 0),
    }),
  });

  const lureBonus =
    showLureBonus && item === "Wildflower Lure" && ingredient
      ? COLLECTIBLE_BUFF_LABELS["Wildflower Lure"]?.(
          withLureFlower(game, ingredient),
        )[0]
      : undefined;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-1 ml-1 mb-1">
        <Label type="default" className="text-xs">
          {item === "Wildflower Lure"
            ? t("weatherShop.chooseFlower")
            : t("weatherShop.chooseBeetle")}
        </Label>
        {ingredient && (
          <Label
            type="default"
            className="text-xs"
            icon={ITEM_DETAILS[ingredient].image}
          >
            {t("weatherShop.ingredientAmount", {
              item: getTranslatedItemName(ingredient),
              amount: formatNumber(choice[ingredient] ?? 0),
            })}
          </Label>
        )}
      </div>
      {lureBonus && (
        <Label
          type={lureBonus.labelType}
          className="text-xs ml-1 mb-1"
          icon={lureBonus.boostTypeIcon}
          secondaryIcon={lureBonus.boostedItemIcon}
        >
          {lureBonus.shortDescription}
        </Label>
      )}
      {item === "Wildflower Lure" ? (
        <>
          <p className="text-xxs mx-1 mb-1">{t("weatherShop.lureTiers")}</p>
          <div className="overflow-auto max-h-48 scrollable">
            {LURE_TIERS.filter((tier) => tier >= minLureTier).map((tier) => {
              const inTier = options
                .filter(
                  (option) => LURE_FLOWER_TIERS[option as FlowerName] === tier,
                )
                .sort(byFlowerType);
              if (inTier.length === 0) return null;

              return (
                <div key={tier}>
                  <Label type="default" className="text-xxs ml-1 mb-1">
                    {t("weatherShop.lureTier", { tier })}
                  </Label>
                  <StackedOptionGrid
                    options={inTier.map(toOption)}
                    scroll={false}
                  />
                </div>
              );
            })}
          </div>
        </>
      ) : (
        <StackedOptionGrid options={options.map(toOption)} />
      )}
    </>
  );
};

/** The recipe's ingredients against what the player can spend. */
export const WeatherItemRequirements: React.FC<{
  game: GameState;
  ingredients: Ingredients;
}> = ({ game, ingredients }) => (
  <div className="flex flex-wrap p-2 gap-2">
    {getKeys(ingredients).map((name) => (
      <RequirementLabel
        key={name}
        type="item"
        item={name}
        balance={available(game, name)}
        requirement={new Decimal(ingredients[name] ?? 0)}
      />
    ))}
  </div>
);

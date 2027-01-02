import { useSelector } from "@xstate/react";
import {
  ANIMAL_FEED_BUFF_ITEMS,
  isAnimalFeedBuffItem,
} from "features/game/events/landExpansion/applyAnimalFeedBuff";
import { useNow } from "lib/utils/hooks/useNow";
import { CraftingRequirements } from "components/ui/layouts/CraftingRequirements";
import { Modal } from "components/ui/Modal";
import { SplitScreenView } from "components/ui/SplitScreenView";
import { CloseButtonPanel } from "features/game/components/CloseablePanel";
import { Context } from "features/game/GameProvider";
import type {
  AnimalFeedBuffName,
  AnimalFoodName,
  AnimalMedicineName,
  GameState,
  InventoryItemName,
} from "features/game/types/game";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import React, { useContext, useState } from "react";
import { getKeys } from "lib/object";
import { Box } from "components/ui/Box";
import { ITEM_DETAILS } from "features/game/types/images";
import { Button } from "components/ui/Button";
import { Checkbox } from "components/ui/Checkbox";
import { InnerPanel, OuterPanel } from "components/ui/Panel";
import classNames from "classnames";
import { SUNNYSIDE } from "assets/sunnyside";
import { PIXEL_SCALE } from "features/game/lib/constants";
import { SmallBox } from "components/ui/SmallBox";
import { RequirementLabel } from "components/ui/RequirementsLabel";
import { getWearableImage } from "features/game/lib/getWearableImage";
import Decimal from "decimal.js-light";
import {
  ANIMAL_FOODS,
  type AnimalBuildingType,
  type AnimalType,
  type Feed,
  type FeedType,
} from "features/game/types/animals";
import { Label } from "components/ui/Label";
import { getIngredients, getMaxFeedMixAmount } from "./feedMixed";
import { InventoryItemDetails } from "components/ui/layouts/InventoryItemDetails";
import {
  getBulkMixRequirements,
  canMixAsOmnifeed,
  getBulkMixEntries,
  getBulkMixEntriesCost,
  getPigFeedIngredientOptions,
} from "./getBulkMixRequirements";
import {
  isPigFeed,
  PIG_FEEDS,
  type PigFeedName,
} from "features/game/types/pigFeeds";
import { formatNumber } from "lib/utils/formatNumber";
import { BulkMixModal } from "./BulkMixModal";
import { BEETLES, type BeetleName } from "features/game/types/beetles";
import { MAX_BULK_MIX_AMOUNT } from "./bulkMixFeed";
import { PigFeedMixer } from "./PigFeedMixer";
import { playActionSound } from "lib/utils/actionSounds";
import { useSound } from "lib/utils/hooks/useSound";

interface Props {
  show: boolean;
  onClose: () => void;
  building: AnimalBuildingType;
}

type FeederQuickItem = AnimalFeedBuffName | BeetleName | "Mud";

type BulkMixItem = AnimalFoodName | AnimalMedicineName;

const FOOD_TYPE_TERMS = {
  food: "feeder.foodTypes.food",
  medicine: "feeder.foodTypes.medicine",
} as const;

type Tab = "food" | "care" | "automaticMixer";

/**
 * The feeds a building's Feeder mixes: the Pigpen mixes the Pig Slops plus the
 * medicine that cures a sick Pig, and the other buildings never mix the Slops.
 */
const isBuildingFeed = (building: AnimalBuildingType, item: BulkMixItem) =>
  building === "Pigpen"
    ? isPigFeed(item) || ANIMAL_FOODS[item].type === "medicine"
    : !isPigFeed(item);

export const FeederMachineModal: React.FC<Props> = ({
  show,
  onClose,
  building,
}) => {
  const { t } = useAppTranslation();
  const button = useSound("button");
  const { gameService, shortcutItem, shortcutItems } = useContext(Context);
  const state = useSelector(gameService, (state) => state.context.state);
  // Feed costs depend on temporary boosts (Collie/Bantam Shrine), which expire
  // on their own, and the bulk-mix count depends on animals waking at arbitrary
  // times. A mount snapshot would keep showing a discount the reducer no longer
  // applies and under-count Mix All, so tick every second while the modal is
  // open (recomputing is cheap) - and only while it is open, since this
  // component's body runs even when hidden.
  const now = useNow({ live: show, intervalMs: 1000 });
  const [tab, setTab] = useState<Tab>("food");
  const [selectedRecipes, setSelectedRecipes] = useState<
    Record<"food" | "care", BulkMixItem>
  >({
    food: building === "Pigpen" ? "Basic Slop" : "Hay",
    care: "Barn Delight",
  });
  const selectedName = selectedRecipes[tab === "care" ? "care" : "food"];
  // The input the player picked for each Slop; unset means the best option.
  const [pigFeedInputs, setPigFeedInputs] = useState<
    Partial<Record<PigFeedName, InventoryItemName>>
  >({});
  // The default input is the one with the most left, which changes as a mix
  // spends it. Pin the inputs a mix used so the next mix doesn't switch; an
  // input the player picked is kept.
  const pinPigFeedInputs = (
    mixed: { item: BulkMixItem; ingredient?: InventoryItemName }[],
  ) =>
    setPigFeedInputs((prev) => {
      const next = { ...prev };
      mixed.forEach(({ item, ingredient }) => {
        if (isPigFeed(item) && ingredient && !next[item]) {
          next[item] = ingredient;
        }
      });
      return next;
    });
  const [storedQuickItem, setSelectedQuickItem] = useState<FeederQuickItem>();
  const selectedQuickItem =
    tab === "care" &&
    storedQuickItem &&
    (!isAnimalFeedBuffItem(storedQuickItem) ||
      state.inventory[storedQuickItem]?.gt(0))
      ? storedQuickItem
      : undefined;
  const [showMixInfo, setShowMixInfo] = useState(false);
  const [showBulkMixModal, setShowBulkMixModal] = useState(false);
  // Foods the player chose to cover with Omnifeed in the Bulk Mixer.
  const [omnifeedFoods, setOmnifeedFoods] = useState<
    Partial<Record<BulkMixItem, boolean>>
  >({});
  // The feed whose input picker (Slop input, or recipe vs Omnifeed) is open
  // in the Bulk Mixer.
  const [pickingInputFor, setPickingInputFor] = useState<BulkMixItem>();
  const [customMixAmount, setCustomMixAmount] = useState(new Decimal(0));
  const { coins } = ANIMAL_FOODS[selectedName];

  const pigFeedOptions = isPigFeed(selectedName)
    ? getPigFeedIngredientOptions(selectedName, state.inventory)
    : [];
  const ingredient = isPigFeed(selectedName)
    ? (pigFeedInputs[selectedName] ?? pigFeedOptions[0])
    : undefined;
  const { ingredients } = getIngredients({
    state,
    name: selectedName,
    ingredient,
  });
  const maxMixAmount = getMaxFeedMixAmount({
    state,
    name: selectedName,
    ingredient,
  });
  const spices = ANIMAL_FEED_BUFF_ITEMS.filter((item) =>
    state.inventory[item]?.gt(0),
  );
  const hasSpices = spices.length > 0;
  const { requests, feeds, animalsWaiting, freeFeedBoosts } =
    getBulkMixRequirements(state, building, now, pigFeedInputs, omnifeedFoods);

  // Only feeds that still need mixing are listed - a feed the inventory
  // already covers is not something the player has to act on.
  const mixableFeeds = feeds.filter(
    (feed) => feed.missing.gt(0) && isBuildingFeed(building, feed.item),
  );

  // Track which feeds the player has toggled OFF. Everything mixable is
  // selected by default, so storing only the deselections keeps the default
  // in sync as requests change without a state-resetting effect.
  const [deselectedFeeds, setDeselectedFeeds] = useState<
    Partial<Record<BulkMixItem, boolean>>
  >({});

  const isFeedSelected = (item: BulkMixItem) => !deselectedFeeds[item];
  const toggleFeed = (item: BulkMixItem) =>
    setDeselectedFeeds((prev) => ({ ...prev, [item]: !prev[item] }));

  // The checkbox stops its click reaching the panel, so it dismisses the mix
  // explainer itself to match every other click in the modal.
  const selectFeed = (item: BulkMixItem) => {
    setShowMixInfo(false);
    toggleFeed(item);
  };

  const groupedItems = getKeys(ANIMAL_FOODS)
    .filter(
      (item) =>
        isBuildingFeed(building, item) &&
        ANIMAL_FOODS[item].type === (tab === "care" ? "medicine" : "food"),
    )
    .reduce(
      (acc, item) => {
        const type = ANIMAL_FOODS[item].type;
        if (!acc[type]) {
          acc[type] = [];
        }
        acc[type].push(ANIMAL_FOODS[item]);
        return acc;
      },
      {} as Record<FeedType, Feed[]>,
    );

  const onSelect = (item: AnimalFoodName | AnimalMedicineName) => {
    setSelectedRecipes((prev) => ({
      ...prev,
      [tab === "care" ? "care" : "food"]: item,
    }));
    setSelectedQuickItem(undefined);
    setCustomMixAmount(new Decimal(0));
    shortcutItem(item);
  };

  const onSelectQuickItem = (item: FeederQuickItem) => {
    setSelectedQuickItem(item);
    shortcutItem(item);
  };

  const lessIngredients = (amount = 1) =>
    getKeys(ingredients).some((name) =>
      ingredients[name]?.mul(amount).greaterThan(state.inventory[name] || 0),
    );

  const lessFunds = (amount = 1) => {
    if (!coins) return;

    return state.coins < coins * amount;
  };

  const mix = (amount = 1) => {
    gameService.send({
      type: "feed.mixed",
      item: selectedName,
      ingredient,
      amount,
    });
    playActionSound("craft_start");

    pinPigFeedInputs([{ item: selectedName, ingredient }]);

    shortcutItem(selectedName);
  };

  const closeBulkMixModal = () => {
    setShowBulkMixModal(false);
    setCustomMixAmount(new Decimal(0));
  };

  const mixCustomAmount = () => {
    if (
      !customMixAmount.isInteger() ||
      customMixAmount.lessThanOrEqualTo(0) ||
      customMixAmount.greaterThan(maxMixAmount)
    ) {
      return;
    }

    mix(customMixAmount.toNumber());
    closeBulkMixModal();
  };

  const hasFeedRequests = getKeys(requests).some((item) =>
    isBuildingFeed(building, item),
  );
  const hasMixableFeeds = mixableFeeds.length > 0;
  // Requests exist, but the player's inventory already covers every one.
  const allCovered = hasFeedRequests && !hasMixableFeeds;
  // No requests because a boost feeds/cures these animals for free.
  const freeFeeding = !hasFeedRequests && freeFeedBoosts.length > 0;
  // A wearable (Oracle Syringe) is curing sick animals for free.
  const curesSickForFree = freeFeedBoosts.some(
    (boost) => boost.source === "wearable",
  );

  const freeFeedLabel = (animalType: AnimalType) => {
    switch (animalType) {
      case "Chicken":
        return t("feeder.freeFeed.Chicken");
      case "Cow":
        return t("feeder.freeFeed.Cow");
      case "Sheep":
        return t("feeder.freeFeed.Sheep");
    }
  };

  const getFeedIngredientShortfalls = (feed: (typeof mixableFeeds)[number]) =>
    getKeys(feed.ingredients).reduce(
      (shortfalls, ingredient) => {
        const required = feed.ingredients[ingredient] ?? new Decimal(0);
        const available = state.inventory[ingredient] ?? new Decimal(0);
        const shortfall = required.sub(available);

        if (shortfall.gt(0)) {
          shortfalls[ingredient] = shortfall;
        }

        return shortfalls;
      },
      {} as GameState["inventory"],
    );

  // A feed with insufficient ingredients is shown for planning, but cannot be
  // selected because the bulk action cannot produce it yet.
  const canMixFeed = (feed: (typeof mixableFeeds)[number]) =>
    getKeys(getFeedIngredientShortfalls(feed)).length === 0;

  // Only feasible feeds the player has left selected contribute to the mix.
  const selectedFeeds = mixableFeeds.filter(
    (feed) => canMixFeed(feed) && isFeedSelected(feed.item),
  );

  // Capped per item at the event's limit; anything left over shows up as a
  // shortfall again once this mix lands, so the player mixes the rest next.
  const { entries: bulkMixEntries, capped: bulkMixCapped } =
    getBulkMixEntries(selectedFeeds);

  // What the submitted (combined, capped) entries need, so affordability
  // matches what is actually mixed.
  const { ingredients: selectedIngredients, coins: selectedCoins } =
    getBulkMixEntriesCost(state, bulkMixEntries);

  // Ingredients where the player is short of what the selection requires.
  const ingredientShortfalls = getKeys(selectedIngredients).reduce(
    (acc, ingredient) => {
      const need = selectedIngredients[ingredient] ?? new Decimal(0);
      const have = state.inventory[ingredient] ?? new Decimal(0);
      const short = need.sub(have);

      if (short.gt(0)) {
        acc[ingredient] = short;
      }
      return acc;
    },
    {} as GameState["inventory"],
  );

  const hasShortfall = getKeys(ingredientShortfalls).length > 0;
  const hasEnoughCoins = state.coins >= selectedCoins;
  const nothingSelected = selectedFeeds.length === 0;
  const blocked = nothingSelected || hasShortfall || !hasEnoughCoins;

  const formatIngredientList = (list: GameState["inventory"]) =>
    getKeys(list)
      .map(
        (ingredient) => `${formatNumber(list[ingredient] ?? 0)} ${ingredient}`,
      )
      .join(", ");

  const bulkMix = () => {
    const entries = bulkMixEntries;
    const mixedItems = entries.map(({ item }) => item);

    gameService.send({ type: "feeds.bulkMixed", feeds: entries });
    playActionSound("craft_start");
    pinPigFeedInputs(entries);

    if (mixedItems.length === 1) {
      shortcutItem(mixedItems[0]);
      return;
    }

    shortcutItems(mixedItems as InventoryItemName[], { activateFirst: false });
  };

  // This component stays mounted while the modal is hidden, so the explainer
  // has to be reset on the way out or it reappears on the next open.
  const closeModal = () => {
    setShowMixInfo(false);
    setPickingInputFor(undefined);
    closeBulkMixModal();
    onClose();
  };

  return (
    <Modal show={show} onHide={closeModal}>
      {/* A click anywhere in the panel dismisses the mix explainer. The popup
          and its icon stop propagation so they are not caught by this. The
          modal stops mouse events reaching the document, so this cannot be a
          document-level listener. */}
      <div onClick={() => setShowMixInfo(false)}>
        <CloseButtonPanel
          onClose={closeModal}
          container={OuterPanel}
          tabs={[
            {
              id: "food",
              icon: ITEM_DETAILS.Hay.image,
              name: t("feeder.foodTypes.food"),
            },
            {
              id: "care",
              icon: ITEM_DETAILS["Honey Treat"].image,
              name: t("feeder.care"),
            },
            {
              id: "automaticMixer",
              icon: ITEM_DETAILS["Mixed Grain"].image,
              name: t("feeder.bulkMixer"),
            },
          ]}
          currentTab={tab}
          setCurrentTab={setTab}
        >
          {tab === "food" && building === "Pigpen" && (
            <PigFeedMixer
              state={state}
              selected={isPigFeed(selectedName) ? selectedName : "Basic Slop"}
              ingredient={ingredient ?? pigFeedOptions[0]}
              ingredients={ingredients}
              maxMixAmount={maxMixAmount}
              onSelect={onSelect}
              onSelectIngredient={(item) =>
                isPigFeed(selectedName) &&
                setPigFeedInputs((prev) => ({
                  ...prev,
                  [selectedName]: item,
                }))
              }
              onMix={mix}
              onMixInBulk={() => setShowBulkMixModal(true)}
            />
          )}
          {(tab === "care" || (tab === "food" && building !== "Pigpen")) && (
            <SplitScreenView
              panel={
                selectedQuickItem ? (
                  <InventoryItemDetails
                    game={state}
                    details={{ item: selectedQuickItem }}
                  />
                ) : (
                  <CraftingRequirements
                    gameState={state}
                    details={{ item: selectedName }}
                    requirements={{
                      coins,
                      resources: ingredients,
                    }}
                    actionView={
                      <div className="flex flex-col w-full">
                        <div className="flex space-x-1 sm:space-x-0 sm:space-y-1 sm:flex-col w-full">
                          <Button
                            disabled={lessFunds() || lessIngredients()}
                            onClick={() => mix()}
                          >
                            {t("mix.one")}
                          </Button>
                          <Button
                            disabled={lessFunds(10) || lessIngredients(10)}
                            onClick={() => mix(10)}
                          >
                            {t("mix.ten")}
                          </Button>
                        </div>
                        {maxMixAmount > 10 && (
                          <Button
                            className="mt-1"
                            onClick={() => setShowBulkMixModal(true)}
                          >
                            {t("feeder.mixInBulk")}
                          </Button>
                        )}
                      </div>
                    }
                  />
                )
              }
              content={
                <div className="flex flex-col">
                  {Object.entries(groupedItems).map(([type, items]) => (
                    <div key={type} className="flex flex-col">
                      <Label type="default" className="mb-1">
                        {t(FOOD_TYPE_TERMS[type as FeedType])}
                      </Label>
                      <div className="flex flex-wrap mb-2">
                        {items.map((item) => (
                          <Box
                            key={item.name}
                            isSelected={
                              !selectedQuickItem && selectedName === item.name
                            }
                            onClick={() => onSelect(item.name)}
                            image={ITEM_DETAILS[item.name].image}
                            count={state.inventory[item.name]}
                          />
                        ))}
                        {type === "medicine" && building === "Pigpen" && (
                          <Box
                            isSelected={selectedQuickItem === "Mud"}
                            onClick={() => onSelectQuickItem("Mud")}
                            image={ITEM_DETAILS.Mud.image}
                            count={state.inventory.Mud}
                          />
                        )}
                      </div>
                    </div>
                  ))}
                  {tab === "care" && hasSpices && (
                    <div className="flex flex-col">
                      <Label
                        type="default"
                        icon={ITEM_DETAILS["Honey Treat"].image}
                        className="mb-1"
                      >
                        {t("spices")}
                      </Label>
                      <div className="flex flex-wrap mb-2">
                        {spices.map((item) => (
                          <Box
                            key={item}
                            isSelected={selectedQuickItem === item}
                            onClick={() => onSelectQuickItem(item)}
                            image={ITEM_DETAILS[item].image}
                            count={state.inventory[item]}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                  {tab === "care" && (
                    <div className="flex flex-col">
                      <Label type="default" className="mb-1">
                        {t("feeder.beetles")}
                      </Label>
                      <div className="flex flex-wrap mb-2">
                        {BEETLES.map((item) => (
                          <Box
                            key={item}
                            isSelected={selectedQuickItem === item}
                            onClick={() => onSelectQuickItem(item)}
                            image={ITEM_DETAILS[item].image}
                            count={state.inventory[item]}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              }
            />
          )}
          {tab === "automaticMixer" && (
            <InnerPanel className="flex flex-col gap-2 p-1 w-full">
              {freeFeeding ? (
                <>
                  <Label type="success">{t("feeder.freeFeedingActive")}</Label>
                  <p className="text-xs">
                    {t("feeder.freeFeedingDescription", { building })}
                  </p>
                  <div className="flex flex-col gap-1">
                    {freeFeedBoosts.map((boost) => (
                      <InnerPanel
                        key={boost.item}
                        className="flex gap-1 items-center w-full"
                      >
                        <SmallBox
                          image={
                            boost.source === "collectible"
                              ? ITEM_DETAILS[boost.item].image
                              : getWearableImage(boost.item)
                          }
                        />
                        <div className="flex flex-col flex-1 justify-center -mt-0.5">
                          <p className="text-xs mb-0.5">{boost.item}</p>
                          <p className="text-xxs">
                            {boost.source === "collectible"
                              ? freeFeedLabel(boost.animalType)
                              : t("feeder.freeCureLabel")}
                          </p>
                        </div>
                      </InnerPanel>
                    ))}
                  </div>
                  {/* Barn Delight footnote only applies when sick animals
                      aren't already being cured for free. */}
                  {!curesSickForFree && (
                    <p className="text-xxs">
                      {t("feeder.freeFeedSickFootnote")}
                    </p>
                  )}
                </>
              ) : allCovered ? (
                <>
                  <Label type="success">
                    {t("feeder.allRequestsCoveredLabel")}
                  </Label>
                  <p className="text-xs">
                    {t("feeder.canFeedAnimals", { count: animalsWaiting })}
                  </p>
                  <p className="text-xxs">
                    {t("feeder.headToBuildingToFeed", { building })}
                  </p>
                </>
              ) : !hasFeedRequests ? (
                <>
                  <p className="text-xs">{t("feeder.noRequestsForBuilding")}</p>
                  <p className="text-xs">
                    {t("feeder.bulkMixerEmptyDescription")}
                  </p>
                </>
              ) : (
                <>
                  <div className="flex items-center justify-between gap-1 relative">
                    <Label type="default">{t("feeder.selectFoodsToMix")}</Label>
                    {/* Where the amounts come from - the requirement is
                        planned per animal, so it is not obvious. */}
                    <button
                      type="button"
                      className="flex cursor-pointer pr-1"
                      aria-label={t("info")}
                      onClick={(e) => {
                        e.stopPropagation();
                        button.play();
                        setShowMixInfo((visible) => !visible);
                      }}
                    >
                      <img
                        src={SUNNYSIDE.icons.expression_confused}
                        alt=""
                        style={{ width: `${PIXEL_SCALE * 7}px` }}
                      />
                    </button>
                    {showMixInfo && (
                      <InnerPanel
                        className="absolute top-6 left-0 z-10 w-full p-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <span className="text-xxs">
                          {t("feeder.ingredientsExplainer")}
                        </span>
                      </InnerPanel>
                    )}
                  </div>

                  {/* There are only ever a handful of feeds, so the list needs
                      no scroll container of its own - the modal scrolls. */}
                  <div className="flex flex-col gap-1">
                    {mixableFeeds.map((feed) => {
                      const feedCanBeMixed = canMixFeed(feed);
                      const selected =
                        feedCanBeMixed && isFeedSelected(feed.item);
                      const slop = isPigFeed(feed.item) ? feed.item : undefined;
                      const omnifeedable = canMixAsOmnifeed(feed.item);
                      const hasPicker = !!slop || omnifeedable;
                      const requirements = (
                        <div className="flex flex-col gap-1">
                          {getKeys(feed.ingredients).map((ingredient) => (
                            <RequirementLabel
                              key={`${feed.item}-${ingredient}`}
                              type="item"
                              item={ingredient}
                              balance={
                                state.inventory[ingredient] ?? new Decimal(0)
                              }
                              requirement={
                                feed.ingredients[ingredient] ?? new Decimal(0)
                              }
                            />
                          ))}
                        </div>
                      );

                      return (
                        <InnerPanel
                          key={feed.item}
                          className={classNames("flex flex-col gap-1", {
                            "cursor-pointer": feedCanBeMixed,
                          })}
                          onClick={
                            feedCanBeMixed
                              ? () => {
                                  button.play();
                                  toggleFeed(feed.item);
                                }
                              : undefined
                          }
                        >
                          <div className="flex gap-1 items-center">
                            <SmallBox image={ITEM_DETAILS[feed.mixAs].image} />
                            <div className="flex flex-col flex-1 justify-center -mt-0.5">
                              <p className="text-xs">
                                {`${feed.mixAs} x${formatNumber(feed.missing)}`}
                              </p>
                              {feed.mixAs !== feed.item && (
                                <p className="text-xxs">
                                  {t("feeder.insteadOf", { feed: feed.item })}
                                </p>
                              )}
                            </div>
                            {/* Selecting a feed confirms the player can afford
                              it, so the requirement labels carry the whole
                              story - they turn red on the ones falling
                              short. A Slop's input is a button that opens
                              its picker. */}
                            {hasPicker ? (
                              <button
                                type="button"
                                className="flex items-center gap-1 cursor-pointer"
                                aria-label={
                                  omnifeedable
                                    ? t("feeder.chooseMix", {
                                        feed: feed.item,
                                      })
                                    : `${t("feeder.chooseSlopInput")}: ${formatIngredientList(feed.ingredients)}`
                                }
                                aria-expanded={pickingInputFor === feed.item}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  button.play();
                                  setShowMixInfo(false);
                                  setPickingInputFor((open) =>
                                    open === feed.item ? undefined : feed.item,
                                  );
                                }}
                              >
                                {requirements}
                                <img
                                  src={
                                    pickingInputFor === feed.item
                                      ? SUNNYSIDE.icons.chevron_up
                                      : SUNNYSIDE.icons.chevron_down
                                  }
                                  alt=""
                                  style={{ width: `${PIXEL_SCALE * 5}px` }}
                                />
                              </button>
                            ) : (
                              requirements
                            )}
                            {/* The panel is a click target too, so keep the
                              checkbox's own click from bubbling into it and
                              toggling a second time. */}
                            <div
                              className="flex-none"
                              onClick={(event) => {
                                // A disabled checkbox toggles nothing, so let the
                                // click through to dismiss the explainer like any
                                // other click.
                                if (feedCanBeMixed) {
                                  event.stopPropagation();
                                }
                              }}
                            >
                              <Checkbox
                                checked={selected}
                                disabled={!feedCanBeMixed}
                                onChange={() => selectFeed(feed.item)}
                                aria-label={feed.item}
                              />
                            </div>
                          </div>
                          {omnifeedable && pickingInputFor === feed.item && (
                            <div
                              className="flex flex-wrap gap-1 cursor-default"
                              onClick={(event) => event.stopPropagation()}
                            >
                              {([feed.item, "Omnifeed"] as const).map(
                                (option) => (
                                  <Box
                                    key={option}
                                    image={ITEM_DETAILS[option].image}
                                    count={state.inventory[option]}
                                    isSelected={feed.mixAs === option}
                                    onClick={() => {
                                      setOmnifeedFoods((prev) => ({
                                        ...prev,
                                        [feed.item]: option === "Omnifeed",
                                      }));
                                      setPickingInputFor(undefined);
                                    }}
                                  />
                                ),
                              )}
                            </div>
                          )}
                          {slop && pickingInputFor === slop && (
                            <div
                              className="flex flex-wrap gap-1 overflow-auto max-h-48 scrollable cursor-default"
                              onClick={(event) => event.stopPropagation()}
                            >
                              {getKeys(PIG_FEEDS[slop].ingredients).map(
                                (item) => (
                                  <Box
                                    key={item}
                                    image={ITEM_DETAILS[item].image}
                                    count={state.inventory[item]}
                                    isSelected={feed.ingredient === item}
                                    onClick={() => {
                                      setPigFeedInputs((prev) => ({
                                        ...prev,
                                        [slop]: item,
                                      }));
                                      setPickingInputFor(undefined);
                                    }}
                                    secondaryImage={
                                      (
                                        state.inventory[item] ?? new Decimal(0)
                                      ).gte(
                                        feed.missing.mul(
                                          PIG_FEEDS[slop].ingredients[item] ??
                                            0,
                                        ),
                                      )
                                        ? SUNNYSIDE.icons.confirm
                                        : SUNNYSIDE.icons.cancel
                                    }
                                  />
                                ),
                              )}
                            </div>
                          )}
                        </InnerPanel>
                      );
                    })}
                  </div>

                  {/* Each feed is affordable on its own, so a shortfall here
                      only appears when the selection shares an ingredient. */}
                  {bulkMixCapped && (
                    <Label type="info">
                      {t("feeder.bulkMixLimit", { max: MAX_BULK_MIX_AMOUNT })}
                    </Label>
                  )}
                  {hasShortfall && (
                    <Label type="danger">
                      {t("feeder.missingIngredientsSummary", {
                        ingredients: formatIngredientList(ingredientShortfalls),
                      })}
                    </Label>
                  )}

                  <Button disabled={blocked} onClick={bulkMix}>
                    {t("feeder.bulkMix")}
                  </Button>
                </>
              )}
            </InnerPanel>
          )}
        </CloseButtonPanel>
      </div>
      <BulkMixModal
        show={showBulkMixModal}
        onClose={closeBulkMixModal}
        ingredients={ingredients}
        maxAmount={maxMixAmount}
        amount={customMixAmount}
        setAmount={setCustomMixAmount}
        onMix={mixCustomAmount}
      />
    </Modal>
  );
};

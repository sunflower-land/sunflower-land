import React, { useContext, useEffect, useState } from "react";
import { QuickSelect } from "features/greenhouse/QuickSelect";
import {
  PATCH_FRUIT,
  PATCH_FRUIT_SEEDS,
  type PatchFruitSeedName,
} from "features/game/types/fruits";
import { SEASONAL_SEEDS } from "features/game/types/seeds";
import { isFullMoonBerry } from "features/game/events/landExpansion/seedBought";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { playSound } from "../core/sounds";
import type { QuickSelectRequest } from "../bridge/GameBridge";
import { useSelector } from "@xstate/react";

import { InnerPanel } from "components/ui/Panel";
import { TimeLeftPanel } from "components/ui/TimeLeftPanel";
import Decimal from "decimal.js-light";
import { getRequiredPickaxeAmount } from "features/game/events/landExpansion/stoneMine";
import { TimerPopover } from "features/island/common/TimerPopover";
import { InfoPopover } from "features/island/common/InfoPopover";
import { getRequiredAxeAmount as getRequiredFruitAxeAmount } from "features/game/events/landExpansion/fruitTreeRemoved";
import { ChestReward } from "features/island/common/chest-reward/ChestReward";
import { Context } from "features/game/GameProvider";
import type { MachineState } from "features/game/lib/gameMachine";
import { PIXEL_SCALE, TREE_RECOVERY_TIME } from "features/game/lib/constants";
import type { GameState, InventoryItemName } from "features/game/types/game";
import {
  getTranslatedItemName,
  ITEM_DETAILS,
} from "features/game/types/images";
import {
  computeReadyAt,
  getFruitBoostWindows,
  getMineBoostWindows,
  getOilBoostWindows,
  getTreeBoostWindows,
  getTurbofruitMixWindows,
  type BoostWindow,
} from "features/game/lib/boostWindows";
import { SUNNYSIDE } from "assets/sunnyside";
import { getFruitTreeStatus } from "features/island/fruit/FruitTree";
import { getFlowerReadyAt } from "features/game/lib/flowerBedReadiness";
import { DEFAULT_HONEY_PRODUCTION_TIME } from "features/game/lib/updateBeehives";
import { getCurrentHoneyProduced } from "features/game/lib/beehiveProduction";
import {
  getMaxStoredSaltCharges,
  getNextSaltChargeInSeconds,
  getSaltChargeGenerationTime,
  getStoredSaltCharges,
  materializeSaltRegen,
} from "features/game/types/salt";
import { CRUSTACEANS } from "features/game/types/crustaceans";
import { isWearableActive } from "features/game/lib/wearables";
import { isCollectibleBuilt } from "features/game/lib/collectibleBuilt";
import { getKeys } from "lib/object";
import { formatNumber } from "lib/utils/formatNumber";
import { useNow } from "lib/utils/hooks/useNow";
import { RESOURCE_RECOVERY_TIME } from "features/game/lib/resourceNodes";
import {
  getRequiredOilDrillAmount,
  OIL_RESERVE_RECOVERY_TIME,
} from "features/game/events/landExpansion/drillOilReserve";
import { getRequiredAxeAmount } from "features/game/events/landExpansion/chop";
import { useNodeTimer } from "features/game/lib/useNodeTimer";
import type {
  GameBridge,
  HoveredEntity,
  PendingChestReward,
  ResourceHoverKind,
} from "../bridge/GameBridge";
import { useWorldAnchor } from "../bridge/useWorldAnchor";

/**
 * The React half of resource nodes: HOVER-ONLY UI (recovery TimerPopover on
 * depleted nodes, the no-tool craft warning) plus the chest-reward host.
 * Everything rendered persistently on the game layer lives in the renderers.
 */

type NodeReading = {
  /** Undefined when the id doesn't resolve for this kind. */
  node?: { minedAt: number; baseDurationMs?: number };
  windows: BoostWindow[];
  recoverySeconds: number;
  image: string;
  description: string;
  popoverTop: number;
  tilesWide: number;
  hasTool: boolean;
  noToolText: string;
};

const readNode = (
  kind: ResourceHoverKind,
  id: string,
  game: GameState,
  t: (key: "craft") => string,
): NodeReading | undefined => {
  switch (kind) {
    case "tree": {
      const node = game.trees[id];
      if (!node) return undefined;
      return {
        node: {
          minedAt: node.wood.choppedAt,
          baseDurationMs: node.wood.baseDurationMs,
        },
        windows: getTreeBoostWindows(game),
        recoverySeconds: TREE_RECOVERY_TIME,
        image: ITEM_DETAILS.Wood.image,
        description: getTranslatedItemName(node.name ?? "Tree"),
        popoverTop: -10,
        tilesWide: 2,
        // [Tree.tsx] the click rule: boosts can need several axes, or none.
        hasTool: (() => {
          const { amount } = getRequiredAxeAmount(game.inventory, game, id);
          return amount.lte(0) || !!game.inventory.Axe?.gte(amount);
        })(),
        noToolText: `${t("craft")} ${getTranslatedItemName("Axe").toLowerCase()}`,
      };
    }
    case "stone":
    case "iron":
    case "gold": {
      const record =
        kind === "stone"
          ? game.stones
          : kind === "iron"
            ? game.iron
            : game.gold;
      const node = record[id];
      if (!node) return undefined;
      const fallback =
        kind === "stone"
          ? "Stone Rock"
          : kind === "iron"
            ? "Iron Rock"
            : "Gold Rock";
      const name = (node as { name?: string }).name ?? fallback;
      const item =
        kind === "stone" ? "Stone" : kind === "iron" ? "Iron" : "Gold";
      const tool =
        kind === "stone"
          ? "Pickaxe"
          : kind === "iron"
            ? "Stone Pickaxe"
            : "Iron Pickaxe";
      // [Stone.tsx / Iron.tsx / Gold.tsx] a strike can cost several picks
      // (rock multiplier; none with a Quarry for stone), and the hint names
      // how many more to craft.
      const required =
        kind === "stone"
          ? getRequiredPickaxeAmount(game, id).amount
          : new Decimal(node.multiplier ?? 1);
      const owned = game.inventory[tool] ?? new Decimal(0);
      return {
        node: node.stone,
        windows: getMineBoostWindows(game, name as never),
        recoverySeconds:
          RESOURCE_RECOVERY_TIME[name as keyof typeof RESOURCE_RECOVERY_TIME],
        image: ITEM_DETAILS[item].image,
        description: getTranslatedItemName(name as InventoryItemName),
        popoverTop: -20,
        tilesWide: 1,
        hasTool: required.lte(0) || owned.gte(required),
        noToolText: `${t("craft")} ${required.sub(owned).toString()} ${getTranslatedItemName(tool).toLowerCase()}`,
      };
    }
    case "crimstone": {
      const node = game.crimstones[id];
      if (!node) return undefined;
      return {
        node: node.stone,
        windows: getMineBoostWindows(game, "Crimstone Rock"),
        recoverySeconds: RESOURCE_RECOVERY_TIME["Crimstone Rock"],
        image: ITEM_DETAILS.Crimstone.image,
        description: getTranslatedItemName("Crimstone Rock"),
        popoverTop: -20,
        tilesWide: 2,
        // [Crimstone.tsx HasTool] Crimstone Spikes Hair mines without one.
        hasTool:
          isWearableActive({ name: "Crimstone Spikes Hair", game }) ||
          !!game.inventory["Gold Pickaxe"]?.gte(1),
        noToolText: `${t("craft")} ${getTranslatedItemName("Gold Pickaxe").toLowerCase()}`,
      };
    }
    case "sunstone": {
      const node = game.sunstones[id];
      if (!node) return undefined;
      return {
        node: node.stone,
        windows: [],
        recoverySeconds: RESOURCE_RECOVERY_TIME["Sunstone Rock"],
        image: ITEM_DETAILS.Sunstone.image,
        description: getTranslatedItemName("Sunstone Rock"),
        popoverTop: -20,
        tilesWide: 2,
        // [Crimstone.tsx HasTool] Crimstone Spikes Hair mines without one.
        hasTool:
          isWearableActive({ name: "Crimstone Spikes Hair", game }) ||
          !!game.inventory["Gold Pickaxe"]?.gte(1),
        noToolText: `${t("craft")} ${getTranslatedItemName("Gold Pickaxe").toLowerCase()}`,
      };
    }
    case "ascensionCrystal": {
      const node = game.ascensionCrystals[id];
      if (!node) return undefined;
      return {
        node: undefined, // never depleted
        windows: [],
        recoverySeconds: 0,
        image: ITEM_DETAILS["Ascension Shard"].image,
        description: "Ascension Crystal",
        popoverTop: -14,
        tilesWide: 2,
        // [Crimstone.tsx HasTool] Crimstone Spikes Hair mines without one.
        hasTool:
          isWearableActive({ name: "Crimstone Spikes Hair", game }) ||
          !!game.inventory["Gold Pickaxe"]?.gte(1),
        noToolText: `${t("craft")} ${getTranslatedItemName("Gold Pickaxe").toLowerCase()}`,
      };
    }
    case "oil": {
      const node = game.oilReserves[id];
      if (!node) return undefined;
      return {
        node: {
          minedAt: node.oil.drilledAt,
          baseDurationMs: node.oil.baseDurationMs,
        },
        windows: getOilBoostWindows(game),
        recoverySeconds: OIL_RESERVE_RECOVERY_TIME,
        image: ITEM_DETAILS.Oil.image,
        description: getTranslatedItemName("Oil Reserve"),
        popoverTop: -16,
        tilesWide: 2,
        // [OilReserve.tsx] the click rule: boosts change the drills needed.
        hasTool: !!game.inventory["Oil Drill"]?.gte(
          getRequiredOilDrillAmount(game).amount,
        ),
        noToolText: `${t("craft")} ${getTranslatedItemName("Oil Drill").toLowerCase()}`,
      };
    }
  }
};

const _state = (state: MachineState) => state.context.state;

/** Position + zoom-scale children over an anchored node box. */
const AnchoredScaled: React.FC<
  React.PropsWithChildren<{
    anchorId: string;
    tilesWide: number;
    pointerEvents?: boolean;
  }>
> = ({ anchorId, tilesWide, pointerEvents = false, children }) => {
  const rect = useWorldAnchor(anchorId);
  if (!rect || !rect.visible) return null;
  const boxCss = tilesWide * 16 * PIXEL_SCALE;

  return (
    <div
      className={`absolute ${pointerEvents ? "pointer-events-auto" : "pointer-events-none"}`}
      style={{
        left: `${rect.left}px`,
        top: `${rect.top}px`,
        width: 0,
        height: 0,
        transform: `scale(${rect.width / boxCss})`,
        transformOrigin: "0 0",
      }}
    >
      <div className="absolute" style={{ width: `${boxCss}px` }}>
        {children}
      </div>
    </div>
  );
};

/** Phase-4 compound nodes: bespoke hover content per kind. */
const CompoundPopover: React.FC<{
  kind: ResourceHoverKind;
  id: string;
}> = ({ kind, id }) => {
  const { gameService } = useContext(Context);
  const game = useSelector(gameService, _state);
  const now = useNow({ live: true });
  const { t } = useAppTranslation();

  const anchorId = `${kind}-${id}`;

  if (kind === "fruitPatch") {
    const node = game.fruitPatches[id];
    if (!node) return null;
    const windows = [
      ...getFruitBoostWindows(game),
      ...getTurbofruitMixWindows(node.fertiliser),
    ];
    const status = getFruitTreeStatus(node.fruit, now, windows);
    if (status.stage === "Dead") {
      // [DeadTree.tsx] the no-axe warning; same axe rule as the chop click.
      const { amount: axesNeeded } = getRequiredFruitAxeAmount(
        game.inventory,
        game,
      );
      if (axesNeeded <= 0 || game.inventory.Axe?.gte(axesNeeded)) return null;
      return (
        <AnchoredScaled anchorId={anchorId} tilesWide={2}>
          <div
            className="flex justify-center absolute w-full"
            style={{ top: `${PIXEL_SCALE * -14}px` }}
          >
            <InfoPopover showPopover>
              <div className="flex flex-1 items-center text-xxs justify-center px-2 py-1 whitespace-nowrap">
                <img src={SUNNYSIDE.tools.axe} className="w-4 mr-1" />
                <span>{t("warning.noAxe")}</span>
              </div>
            </InfoPopover>
          </div>
        </AnchoredScaled>
      );
    }
    if (status.stage !== "Seedling" && status.stage !== "Replenishing") {
      return null;
    }
    const name = node.fruit?.name ?? "";
    const translatedName = node.fruit
      ? getTranslatedItemName(node.fruit.name)
      : "";
    // [ReplenishingTree.tsx / FruitSeedling.tsx]
    const description =
      status.stage === "Replenishing"
        ? t("fruitPatch.replenishing", { name: translatedName })
        : name === "Banana" || name === "Tomato" || name === "Lemon"
          ? t("fruitPatch.plantGrowing", { name: translatedName })
          : name === "Blueberry"
            ? t("fruitPatch.bushGrowing", { name: translatedName })
            : t("fruitPatch.treeGrowing", { name: translatedName });
    // Wall-clock countdown [FruitTree.tsx useNodeTimer]: the ready time is
    // derived live from the boost windows; a fruit with no marker reads as
    // its raw base duration.
    const fruitCountdown = node.fruit
      ? Math.max(
          (computeReadyAt({
            startedAt: node.fruit.harvestedAt || node.fruit.plantedAt,
            baseDurationMs:
              node.fruit.baseDurationMs ??
              PATCH_FRUIT_SEEDS[PATCH_FRUIT[node.fruit.name].seed]
                .plantSeconds * 1000,
            windows,
          }) -
            now) /
            1000,
          0,
        )
      : 0;
    return (
      <AnchoredScaled anchorId={anchorId} tilesWide={2}>
        <div
          className="flex justify-center absolute w-full"
          style={{ top: `${PIXEL_SCALE * -16}px` }}
        >
          <TimerPopover
            image={ITEM_DETAILS[name as InventoryItemName]?.image}
            description={description}
            showPopover={true}
            timeLeft={fruitCountdown}
          />
        </div>
      </AnchoredScaled>
    );
  }

  if (kind === "flowerBed") {
    const node = game.flowers.flowerBeds[id];
    const flower = node?.flower;
    if (!flower || flower.dirty) return null;
    // Wall-clock countdown [FlowerBed.tsx useNodeTimer countdownSeconds]; a
    // flower with no marker reads as its raw grow time.
    const flowerReadyAt = getFlowerReadyAt(flower, game);
    const secondsLeft = Math.max((flowerReadyAt - now) / 1000, 0);
    if (secondsLeft <= 0) return null;
    const known = (game.farmActivity[`${flower.name} Harvested`] ?? 0) > 0;
    return (
      <AnchoredScaled anchorId={anchorId} tilesWide={3}>
        <div
          className="flex justify-center absolute w-full"
          style={{ top: `${PIXEL_SCALE * -18}px` }}
        >
          <TimerPopover
            image={
              known ? ITEM_DETAILS[flower.name].image : SUNNYSIDE.icons.search
            }
            description={
              known ? getTranslatedItemName(flower.name) : t("unknown")
            }
            showPopover={true}
            timeLeft={secondsLeft}
          />
        </div>
      </AnchoredScaled>
    );
  }

  if (kind === "beehive") {
    const hive = game.beehives[id];
    if (!hive) return null;
    const produced = getCurrentHoneyProduced(hive, now);
    const ready = produced >= DEFAULT_HONEY_PRODUCTION_TIME;
    if (ready) return null;
    const percentage = `${formatNumber(
      (produced / DEFAULT_HONEY_PRODUCTION_TIME) * 100,
      { decimalPlaces: 2, showTrailingZeros: true },
    )}%`;
    const noFlowers = hive.flowers.length === 0 && !produced;
    // [Beehive.tsx] InfoPopover: "no flowers", or the honey level with a jar.
    return (
      <AnchoredScaled anchorId={anchorId} tilesWide={1}>
        <div
          className="flex justify-center absolute w-full"
          style={{ top: `${PIXEL_SCALE * -19}px` }}
        >
          <InfoPopover showPopover>
            <div className="flex flex-1 items-center text-xxs justify-center px-2 py-1 whitespace-nowrap">
              {noFlowers ? (
                <span>{t("beehive.noFlowersGrowing")}</span>
              ) : (
                <>
                  <img src={ITEM_DETAILS.Honey.image} className="w-4 mr-1" />
                  <span>{`${t("honey")}: ${percentage} ${t("full")}`}</span>
                </>
              )}
            </div>
          </InfoPopover>
        </div>
      </AnchoredScaled>
    );
  }

  if (kind === "salt") {
    const node = game.saltFarm.nodes[id];
    if (!node) return null;
    const { chargeGenerationTimeMs } = getSaltChargeGenerationTime({
      gameState: game,
    });
    const maxCharges = getMaxStoredSaltCharges(
      (game as { sculptures?: Record<string, { level?: number }> })
        .sculptures?.["Salt Sculpture"]?.level ?? 0,
    );
    const charges = getStoredSaltCharges(node, now, {
      chargeIntervalMs: chargeGenerationTimeMs,
      maxCharges,
    });
    const rakeFree = isCollectibleBuilt({ name: "Ascended Idol", game });
    const rakes = Math.floor(game.inventory["Salt Rake"]?.toNumber() ?? 0);

    // [SaltNode.tsx] next-charge countdown, or the missing-rake note.
    if (charges === 0) {
      const { nextChargeAt } = materializeSaltRegen(node.salt, now, {
        chargeIntervalMs: chargeGenerationTimeMs,
        maxCharges,
      });
      return (
        <AnchoredScaled anchorId={anchorId} tilesWide={1}>
          <div
            className="flex justify-center absolute w-full"
            style={{ top: `${PIXEL_SCALE * -25}px` }}
          >
            <TimeLeftPanel
              text={t("saltHarvest.nextChargeIn")}
              timeLeft={getNextSaltChargeInSeconds({ nextChargeAt, now })}
              showTimeLeft
            />
          </div>
        </AnchoredScaled>
      );
    }
    if (rakeFree || rakes > 0) return null;
    return (
      <AnchoredScaled anchorId={anchorId} tilesWide={1}>
        <div
          className="flex justify-center absolute w-full"
          style={{ top: `${PIXEL_SCALE * -25}px` }}
        >
          <InnerPanel
            className="absolute w-fit z-50"
            style={{ width: `${PIXEL_SCALE * 40}px` }}
          >
            <p className="text-xxs p-1">
              {t("saltHarvest.blockedReason.notEnoughSaltRakes")}
            </p>
          </InnerPanel>
        </div>
      </AnchoredScaled>
    );
  }

  if (kind === "waterTrap") {
    const spot = game.crabTraps.trapSpots?.[id];
    const waterTrap = spot?.waterTrap;
    if (!waterTrap || waterTrap.readyAt <= now) return null;
    // [WaterTrapSpot.tsx] only a recorded catch, and only a crustacean the
    // player has caught before, is named.
    const caught = waterTrap.caught ? getKeys(waterTrap.caught)[0] : undefined;
    const known =
      !!caught &&
      CRUSTACEANS.includes(caught as never) &&
      (game.farmActivity[`${caught} Caught`] ?? 0) > 0;
    return (
      <AnchoredScaled anchorId={anchorId} tilesWide={1}>
        <div
          className="flex justify-center absolute w-full"
          style={{ top: `${PIXEL_SCALE * -18}px` }}
        >
          <TimerPopover
            image={
              known && caught
                ? ITEM_DETAILS[caught as InventoryItemName]?.image
                : SUNNYSIDE.icons.expression_confused
            }
            description={
              known && caught
                ? getTranslatedItemName(caught as InventoryItemName)
                : ""
            }
            showPopover={true}
            timeLeft={Math.max((waterTrap.readyAt - now) / 1000, 0)}
          />
        </div>
      </AnchoredScaled>
    );
  }

  return null;
};

const COMPOUND_KINDS: ResourceHoverKind[] = [
  "fruitPatch",
  "flowerBed",
  "beehive",
  "salt",
  "waterTrap",
];

const ResourcePopover: React.FC<{
  kind: ResourceHoverKind;
  id: string;
}> = ({ kind, id }) => {
  const { gameService } = useContext(Context);
  const { t } = useAppTranslation();
  const game = useSelector(gameService, _state);
  const reading = readNode(kind, id, game, t);

  const timing = reading?.node;
  const { now, readyAt, countdownSeconds } = useNodeTimer({
    startedAt: timing?.minedAt ?? 0,
    // A node with no marker reads as its raw recovery time [Stone.tsx].
    baseDurationMs: timing
      ? (timing.baseDurationMs ?? (reading?.recoverySeconds ?? 0) * 1000)
      : undefined,
    windows: reading?.windows ?? [],
    live: !!timing,
  });

  if (!reading) return null;

  const depleted = !!timing && now <= readyAt;
  const anchorId = `${kind === "oil" ? "oil" : kind}-${id}`;

  if (depleted) {
    return (
      <AnchoredScaled anchorId={anchorId} tilesWide={reading.tilesWide}>
        <div
          className="flex justify-center absolute w-full"
          style={{ top: `${PIXEL_SCALE * reading.popoverTop}px` }}
        >
          <TimerPopover
            image={reading.image}
            description={reading.description}
            showPopover={true}
            timeLeft={countdownSeconds}
          />
        </div>
      </AnchoredScaled>
    );
  }

  if (!reading.hasTool) {
    return (
      <AnchoredScaled anchorId={anchorId} tilesWide={reading.tilesWide}>
        <div
          className="flex justify-center absolute w-full"
          style={{ top: `${PIXEL_SCALE * reading.popoverTop}px` }}
        >
          <InnerPanel className="absolute whitespace-nowrap w-fit z-50">
            <div className="text-xs mx-1 p-1">{reading.noToolText}</div>
          </InnerPanel>
        </div>
      </AnchoredScaled>
    );
  }

  return null;
};

/** [FruitPatch.tsx] the quick-select disc row over an empty patch. */
const FruitQuickSelect: React.FC<{
  bridge: GameBridge;
  anchorId: string;
  patchId: string;
}> = ({ bridge, anchorId, patchId }) => {
  const { gameService, showFullMoonSeedsInQuickSelect } = useContext(Context);
  const season = useSelector(
    gameService,
    (state: MachineState) => state.context.state.season.season,
  );
  const { t } = useAppTranslation();

  return (
    <AnchoredScaled anchorId={anchorId} tilesWide={2} pointerEvents>
      {/* [FruitPatch.tsx] bottom-20 left-10 against the 84px patch div —
          the wrapper here is zero-height at the anchor TOP, so the same
          geometry is bottom: -(84 - 80) = -4px. */}
      <div
        className="flex absolute z-40"
        style={{ bottom: "-4px", left: "40px" }}
      >
        <QuickSelect
          options={getKeys(PATCH_FRUIT_SEEDS)
            .filter(
              (seed) =>
                SEASONAL_SEEDS[season].includes(seed) ||
                (showFullMoonSeedsInQuickSelect && isFullMoonBerry(seed)),
            )
            .map((seed) => ({
              name: seed as InventoryItemName,
              icon: PATCH_FRUIT_SEEDS[seed].yield as InventoryItemName,
              showSecondaryImage: true,
            }))}
          onClose={() => bridge.quickSelect.set(null)}
          onSelected={(seed) => {
            bridge.dispatch("fruit.planted", {
              index: patchId,
              seed: seed as PatchFruitSeedName,
            });
            playSound("plant");
            bridge.quickSelect.set(null);
          }}
          type={t("quickSelect.cropSeeds")}
          showExpanded
        />
      </div>
    </AnchoredScaled>
  );
};

export const ResourcesUI: React.FC<{ bridge: GameBridge }> = ({ bridge }) => {
  const [hovered, setHovered] = useState<HoveredEntity>(bridge.hover.get());
  const [reward, setReward] = useState<PendingChestReward>(
    bridge.chestReward.get(),
  );
  const [quickSelect, setQuickSelect] = useState<QuickSelectRequest>(
    bridge.quickSelect.get(),
  );

  useEffect(() => bridge.hover.subscribe(setHovered), [bridge]);
  useEffect(() => bridge.chestReward.subscribe(setReward), [bridge]);
  useEffect(() => bridge.quickSelect.subscribe(setQuickSelect), [bridge]);

  return (
    <>
      {quickSelect && (
        <FruitQuickSelect
          bridge={bridge}
          anchorId={quickSelect.anchorId}
          patchId={quickSelect.patchId}
        />
      )}
      {hovered?.type === "resource" &&
        (COMPOUND_KINDS.includes(hovered.kind) ? (
          <CompoundPopover kind={hovered.kind} id={hovered.id} />
        ) : (
          <ResourcePopover kind={hovered.kind} id={hovered.id} />
        ))}

      {reward && (
        <AnchoredScaled anchorId={reward.anchorId} tilesWide={1} pointerEvents>
          <ChestReward
            collectedItem={reward.collectedItem}
            reward={reward.reward}
            onCollected={(success) => reward.onResult(success)}
            onOpen={() => {
              // reward applies inside the collect event; chest animation only
            }}
          />
        </AnchoredScaled>
      )}
    </>
  );
};

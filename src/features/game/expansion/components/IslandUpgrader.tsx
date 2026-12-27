import React, { useContext, useEffect, useState } from "react";

import { NPC_WEARABLES } from "lib/npcs";
import { CloseButtonPanel } from "features/game/components/CloseablePanel";
import { Context } from "features/game/GameProvider";
import { loadLayouts } from "features/game/actions/loadLayouts";
import { Checkbox } from "components/ui/Checkbox";
import { MAX_SAVED_LAYOUTS } from "features/game/types/game";
import { Button } from "components/ui/Button";
import { SUNNYSIDE } from "assets/sunnyside";
import {
  ITEM_DETAILS,
  getTranslatedItemName,
} from "features/game/types/images";
import coinsIcon from "assets/icons/coins.webp";
import { Label } from "components/ui/Label";
import { Panel } from "components/ui/Panel";
import { useSelector } from "@xstate/react";
import {
  ISLAND_UPGRADE,
  isLandUpgradable,
  getAscensionUpgradeCost,
  ASCENSION_BUMPKIN_LEVEL,
} from "features/game/events/landExpansion/upgradeFarm";
import {
  getAscensionLevel,
  LEVELS_PER_ASCENSION,
} from "features/game/lib/level";
import type { CollectibleName } from "features/game/types/craftables";
import { getKeys } from "lib/object";
import type { IslandType } from "features/game/types/game";
import { ASCENSION_ISLANDS } from "features/game/types/game";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { translate } from "lib/i18n/translate";
import { EXPIRY_COOLDOWNS } from "features/game/lib/collectibleBuilt";
import { hasRequiredIslandExpansion } from "features/game/lib/hasRequiredIslandExpansion";
import type { MachineState } from "features/game/lib/gameMachine";

const _gameMachineState = (state: MachineState) => state;

export const UPGRADE_RAFTS: Record<IslandType, string | null> = {
  basic: SUNNYSIDE.land.springRaft,
  spring: SUNNYSIDE.land.desertRaft,
  desert: SUNNYSIDE.land.volcanoRaft,
  volcano: SUNNYSIDE.land.swampRaft,
  swamp: SUNNYSIDE.land.spookyRaft,
  spooky: SUNNYSIDE.land.crystalRaft,
  crystal: SUNNYSIDE.land.galaxyRaft,
  galaxy: SUNNYSIDE.land.marbleRaft,
  marble: SUNNYSIDE.land.marbleRaft,
};

export const UPGRADE_PREVIEW: Record<IslandType, string | null> = {
  basic: null,
  spring: SUNNYSIDE.announcement.springPrestige,
  desert: SUNNYSIDE.announcement.desertPrestige,
  volcano: SUNNYSIDE.announcement.volcanoPrestige,
  swamp: SUNNYSIDE.announcement.volcanoPrestige,
  // Ascension islands (spooky onward) reuse the swamp value for now.
  spooky: SUNNYSIDE.announcement.volcanoPrestige,
  crystal: SUNNYSIDE.announcement.volcanoPrestige,
  galaxy: SUNNYSIDE.announcement.volcanoPrestige,
  marble: SUNNYSIDE.announcement.volcanoPrestige,
};

export const UPGRADE_MESSAGES: Record<IslandType, string | null> = {
  basic: null,
  spring: translate("islandupgrade.welcomePetalParadise"),
  desert: translate("islandupgrade.welcomeDesertIsland"),
  volcano: translate("islandupgrade.welcomeVolcanoIsland"),
  swamp: translate("islandupgrade.welcomeVolcanoIsland"),
  // Ascension islands (spooky onward) reuse the swamp value for now.
  spooky: translate("islandupgrade.welcomeVolcanoIsland"),
  crystal: translate("islandupgrade.welcomeVolcanoIsland"),
  galaxy: translate("islandupgrade.welcomeVolcanoIsland"),
  marble: translate("islandupgrade.welcomeVolcanoIsland"),
};

export const UPGRADE_DESCRIPTIONS: Record<IslandType, string | null> = {
  basic: null,
  spring: translate("islandupgrade.exoticResourcesDescription"),
  desert: translate("islandupgrade.desertResourcesDescription"),
  volcano: translate("islandupgrade.volcanoResourcesDescription"),
  swamp: translate("islandupgrade.volcanoResourcesDescription"),
  // Ascension islands (spooky onward) reuse the swamp value for now.
  spooky: translate("islandupgrade.volcanoResourcesDescription"),
  crystal: translate("islandupgrade.volcanoResourcesDescription"),
  galaxy: translate("islandupgrade.volcanoResourcesDescription"),
  marble: translate("islandupgrade.volcanoResourcesDescription"),
};

/**
 * Where the upgrade raft sits for the current island + expansion count. Pure —
 * shared with the Phaser farm's BoatsLayer, which renders the same raft.
 */
export const getUpgradeRaftPosition = (
  islandType: IslandType,
  expansionCount: number,
): { x: number; y: number } => {
  const nextExpansion = expansionCount + 1;

  if (islandType === "basic") {
    switch (nextExpansion) {
      case 10:
        return { x: 1, y: -5 };
      case 11:
        return { x: 0, y: 2 };
      case 12:
        return { x: 0, y: 8 };
      case 13:
        return { x: -1, y: 14 };
      case 14:
        return { x: -7, y: 14 };
      case 15:
        return { x: -14, y: 14 };
      case 16:
        return { x: -20, y: 14 };
      case 17:
        return { x: -26, y: 14 };
      case 18:
        return { x: -27, y: 8 };
      case 19:
        return { x: -27, y: 2 };
      case 20:
        return { x: -28, y: -4 };
      case 21:
        return { x: -28, y: -10 };
      case 22:
        return { x: -22, y: -10 };
      case 23:
        return { x: -17, y: -10 };
      case 24:
        return { x: -11, y: -10 };
    }
  }

  if (islandType === "spring") {
    switch (nextExpansion) {
      case 17:
        return { x: -26, y: 14 };
      case 18:
        return { x: -27, y: 8 };
      case 19:
        return { x: -27, y: 2 };
      case 20:
        return { x: -28, y: -4 };
      case 21:
        return { x: -28, y: -10 };
    }
  }
  if (islandType === "desert" && nextExpansion === 26) {
    return { x: 1, y: -11 };
  }
  // Until the volcano cap (30 expansions) the raft sits on the side and the
  // modal blocks the upgrade ("X Expansions Remaining"); once maxed it moves
  // to the top-right scaffolding, ready to prestige to swamp.
  // TODO: confirm the scaffolding coordinate in-game.
  if (islandType === "volcano") {
    return nextExpansion === 31 ? { x: -1, y: 20 } : { x: 9, y: 9 };
  }

  if (hasRequiredIslandExpansion(islandType, "swamp") && nextExpansion === 43) {
    return { x: -40, y: -16 };
  }

  return { x: 7, y: 0 };
};

// Swamp ascension launch date — shown as a teaser on the locked "coming soon"
// label until the upgrade opens to everyone.
const SWAMP_LAUNCH_DATE = new Date("2026-08-03"); // 3rd August 2026

// Swamp (terminal ascension island) isn't in ISLAND_UPGRADE, so fall back to an
// empty upgrade to keep the unconditional reads below type-safe and crash-free.
const NO_ISLAND_UPGRADE: Pick<
  (typeof ISLAND_UPGRADE)[keyof typeof ISLAND_UPGRADE],
  "items" | "expansions"
> = { expansions: 0, items: {} };

export const IslandUpgraderModal: React.FC<{
  onClose: () => void;
  onUpgrade: (options: { saveLayout: boolean }) => void;
}> = ({ onClose, onUpgrade }) => {
  "use no memo";

  const { gameService } = useContext(Context);
  const gameState = useSelector(gameService, _gameMachineState);

  const [showConfirmation, setShowConfirmation] = useState(false);
  // "Save my current layout" prompt (ascensions only). The save is a normal
  // cap-counted layout, so the slot state decides checkbox vs hint.
  const [saveLayout, setSaveLayout] = useState(true);
  const [layoutSlotsFull, setLayoutSlotsFull] = useState(false);

  const { island, inventory, collectibles, home, coins, bumpkin } =
    gameState.context.state;

  const upgrade = isLandUpgradable(island.type)
    ? ISLAND_UPGRADE[island.type]
    : NO_ISLAND_UPGRADE;
  const { t } = useAppTranslation();

  const remainingExpansions =
    upgrade.expansions - (inventory["Basic Land"]?.toNumber() ?? 0);

  // Computed up here so the confirmation panel below can switch its copy too.
  const nextIsland = isLandUpgradable(island.type)
    ? ISLAND_UPGRADE[island.type].upgrade
    : undefined;
  const isAscensionUpgrade =
    !!nextIsland &&
    (ASCENSION_ISLANDS as readonly string[]).includes(nextIsland);

  // Ascension islands also require a minimum Bumpkin level.
  // Mirror the server gate: maxed current band — level 150 for the first
  // ascension (band 0), level 50 of the current band for every re-ascension.
  const hasRequiredLevel =
    !isAscensionUpgrade ||
    getAscensionLevel({
      experience: bumpkin.experience ?? 0,
      ascensionLevel: island.ascensionLevel ?? 0,
    }).isReadyToAscend;

  useEffect(() => {
    if (!isAscensionUpgrade) return;

    let cancelled = false;
    const token = gameService.getSnapshot().context.rawToken as string;

    loadLayouts({ token })
      .then((data) => {
        if (cancelled) return;
        setLayoutSlotsFull(data.layouts.length >= MAX_SAVED_LAYOUTS);
      })
      // Best-effort — on failure the checkbox stays and the save may no-op.
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [isAscensionUpgrade]);

  if (showConfirmation) {
    return (
      <Panel>
        <Label type="danger" className="m-1 mb-0">
          {t("warning")}
        </Label>
        <div className="p-2">
          <p className="text-sm">
            {isAscensionUpgrade
              ? t("islandupgrade.confirmAscend")
              : t("islandupgrade.confirmUpgrade")}
          </p>
          {/* First ascension (volcano onward) keeps the arrangement in place;
              later ascensions reset to the initial land, with an explicit
              re-apply offer afterwards - see transitionToIsland. */}
          <p className="text-xs mt-2">
            {isAscensionUpgrade
              ? island.type === "volcano"
                ? t("islandupgrade.warningAscend")
                : t("islandupgrade.warningAscendReset")
              : t("islandupgrade.warning1")}
          </p>
          {isAscensionUpgrade &&
            (layoutSlotsFull ? (
              <p className="text-xs mt-2">
                {t("islandupgrade.saveLayoutSlotsFull")}
              </p>
            ) : (
              <div className="flex items-center gap-2 mt-2">
                <Checkbox
                  checked={saveLayout}
                  onChange={setSaveLayout}
                  aria-label={t("islandupgrade.saveLayoutPrompt")}
                />
                <span className="text-xs">
                  {t("islandupgrade.saveLayoutPrompt")}
                </span>
              </div>
            ))}
        </div>

        <div className="flex">
          <Button onClick={() => setShowConfirmation(false)}>{t("no")}</Button>
          <Button
            className="ml-1"
            onClick={() => {
              onUpgrade({
                saveLayout:
                  isAscensionUpgrade && !layoutSlotsFull && saveLayout,
              });
            }}
          >
            {t("yes")}
          </Button>
        </div>
      </Panel>
    );
  }

  const hasUnexpiredItemsPlaced = () => {
    const temporaryCollectibles = getKeys(EXPIRY_COOLDOWNS).reduce(
      (acc, name) => {
        const items = collectibles[name as CollectibleName] ?? [];
        const homeItems = home.collectibles[name as CollectibleName] ?? [];

        const count = [...items, ...homeItems].length;

        if (count > 0) {
          return {
            ...acc,
            [name]: count,
          };
        }

        return acc;
      },
      {} as Record<string, number>,
    );

    return getKeys(temporaryCollectibles).length > 0;
  };

  const hasUpgrade = isLandUpgradable(island.type);

  // Ascension upgrades carry their (level-scaled) cost in getAscensionUpgradeCost,
  // not in ISLAND_UPGRADE[...].items (which is empty for them).
  const { items: upgradeItems, coins: upgradeCoins } = isAscensionUpgrade
    ? getAscensionUpgradeCost((island.ascensionLevel ?? 0) + 1)
    : { items: upgrade.items, coins: 0 };

  // Localised launch date (US vs rest-of-world ordering from the browser locale).
  // SWAMP_LAUNCH_DATE is parsed as UTC midnight, so format in UTC too — otherwise
  // negative-UTC locales (the Americas) render the previous calendar day.
  const comingSoonDate = SWAMP_LAUNCH_DATE.toLocaleDateString(
    navigator.language,
    { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" },
  );

  const hasResources =
    getKeys(upgradeItems).every(
      (name) => inventory[name]?.gte(upgradeItems[name] ?? 0) ?? false,
    ) && coins >= upgradeCoins;

  return (
    <CloseButtonPanel bumpkinParts={NPC_WEARABLES.grubnuk} onClose={onClose}>
      <div className="p-2">
        <div className="flex items-center  mb-2 ">
          <p className="text-sm mr-2">
            {isAscensionUpgrade
              ? t("islandupgrade.ascendIsland")
              : t("islandupgrade.upgradeIsland")}
          </p>
          <img src={SUNNYSIDE.icons.heart} className="h-6" />
        </div>
        <p className="text-xs mb-2">
          {isAscensionUpgrade
            ? t("islandupgrade.ascendIntro")
            : t("islandupgrade.newOpportunities")}
        </p>
        <p className="text-xs mb-2">
          {isAscensionUpgrade
            ? t("islandupgrade.ascendConfirmation")
            : t("islandupgrade.confirmation")}
        </p>
        <img
          src={UPGRADE_PREVIEW[gameState.context.state.island.type] as string}
          className="w-full rounded-md"
        />

        {!hasUpgrade && (
          <Label
            icon={SUNNYSIDE.icons.lock}
            type="danger"
            className="mr-3 my-2"
          >
            {isAscensionUpgrade
              ? t("islandupgrade.comingSoon", { date: comingSoonDate })
              : t("coming.soon")}
          </Label>
        )}

        {hasUpgrade && (
          <>
            <div className="flex items-center mt-2 mb-1 flex-wrap gap-x-2 gap-y-1">
              {remainingExpansions > 0 && (
                <Label
                  icon={SUNNYSIDE.land.island}
                  type="danger"
                  className="whitespace-nowrap"
                >
                  {t("islandupgrade.expansionsRemaining", {
                    remaining: remainingExpansions,
                  })}
                </Label>
              )}

              {!hasRequiredLevel && (
                <Label
                  icon={SUNNYSIDE.icons.player}
                  type="danger"
                  className="whitespace-nowrap"
                >
                  {island.ascensionLevel
                    ? t("islandupgrade.ascensionLevelRequired", {
                        level: LEVELS_PER_ASCENSION,
                      })
                    : t("islandupgrade.levelRequired", {
                        level: ASCENSION_BUMPKIN_LEVEL,
                      })}
                </Label>
              )}

              {hasUnexpiredItemsPlaced() && (
                <Label icon={SUNNYSIDE.icons.expression_alerted} type="danger">
                  {t("islandupgrade.tempItemWarning")}
                </Label>
              )}
              {getKeys(upgradeItems).map((name) => (
                <Label
                  key={name}
                  icon={ITEM_DETAILS[name].image}
                  className="whitespace-nowrap"
                  type={
                    inventory[name]?.gte(upgradeItems[name] ?? 0)
                      ? "default"
                      : "danger"
                  }
                >{`${upgradeItems[name]} x ${getTranslatedItemName(name)}`}</Label>
              ))}
              {upgradeCoins > 0 && (
                <Label
                  icon={coinsIcon}
                  className="whitespace-nowrap"
                  type={coins >= upgradeCoins ? "default" : "danger"}
                >
                  {`${upgradeCoins} x ${t("coins")}`}
                </Label>
              )}
            </div>
          </>
        )}
      </div>
      <Button
        disabled={
          !hasUpgrade ||
          !hasResources ||
          !hasRequiredLevel ||
          remainingExpansions > 0
        }
        onClick={() => setShowConfirmation(true)}
      >
        {t("continue")}
      </Button>
    </CloseButtonPanel>
  );
};

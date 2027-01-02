import React, { useContext, useState } from "react";
import { useSelector } from "@xstate/react";
import Decimal from "decimal.js-light";
import { SUNNYSIDE } from "assets/sunnyside";
import { Button } from "components/ui/Button";
import { Checkbox } from "components/ui/Checkbox";
import { Label } from "components/ui/Label";
import { Modal } from "components/ui/Modal";
import { InnerPanel, OuterPanel } from "components/ui/Panel";
import { RequirementLabel } from "components/ui/RequirementsLabel";
import { SquareIcon } from "components/ui/SquareIcon";
import { getChestItemCount } from "features/island/hud/components/inventory/utils/inventory";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { getKeys } from "lib/object";
import { playActionSound } from "lib/utils/actionSounds";
import { useNow } from "lib/utils/hooks/useNow";
import { useSound } from "lib/utils/hooks/useSound";
import { secondsToString } from "lib/utils/time";
import { Context } from "../GameProvider";
import {
  canAffordShrines,
  getBulkShrineCost,
  getDefaultShrineSelection,
  getPlacedShrines,
  isShrineMaxed,
  type PlacedShrine,
  type ShrineName,
} from "../lib/bulkShrines";
import { EXPIRY_COOLDOWNS } from "../lib/collectibleBuilt";
import { getExtensionCost } from "../lib/collectibleExtension";
import type { MachineState } from "../lib/gameMachine";
import type { GameState } from "../types/game";
import { ITEM_DETAILS, getTranslatedItemName } from "../types/images";
import { CloseButtonPanel } from "./CloseablePanel";

const _gameState = (state: MachineState) => state.context.state;

type ShrineTab = "renew" | "extend";

/**
 * Top up several shrines at once: the expired ones in the Renew tab, the active
 * ones in the Extend tab. Opened from a single shrine's own renew or extend
 * modal, on the tab that shrine is in.
 */
export const BulkShrineModal: React.FC<{
  show: boolean;
  onClose: () => void;
  /** The key of the shrine the player came from, see `getShrineKey`. */
  openedKey?: string;
}> = ({ show, onClose, openedKey }) => (
  <Modal show={show} onHide={onClose}>
    <BulkShrineContent onClose={onClose} openedKey={openedKey} />
  </Modal>
);

const BulkShrineContent: React.FC<{
  onClose: () => void;
  openedKey?: string;
}> = ({ onClose, openedKey }) => {
  const { t } = useAppTranslation();
  const { gameService } = useContext(Context);
  const game = useSelector(gameService, _gameState);
  const now = useNow({ live: true });

  const placed = getPlacedShrines(game);
  const groups: Record<ShrineTab, PlacedShrine[]> = {
    renew: placed.filter(({ expiresAt }) => expiresAt <= now),
    extend: placed
      .filter(({ expiresAt }) => expiresAt > now)
      .sort((a, b) => a.expiresAt - b.expiresAt),
  };

  const [tab, setTab] = useState<ShrineTab>(() =>
    groups.extend.some(({ key }) => key === openedKey) ? "extend" : "renew",
  );
  // Each tab is paid for on its own, so each starts with what it can afford.
  const [selectedKeys, setSelectedKeys] = useState(() =>
    [groups.renew, groups.extend].flatMap((shrines) =>
      getDefaultShrineSelection({ game, shrines, opened: openedKey, now }),
    ),
  );
  // Fixed when the confirm step opens, so a shrine that expires while the player
  // decides stays in. The event renews it instead, for the same price.
  const [confirming, setConfirming] = useState<PlacedShrine[]>();
  // The modal stays clickable while it fades out, so a double tap must not pay
  // twice.
  const [submitted, setSubmitted] = useState(false);

  const shrines = groups[tab];
  const selected =
    confirming ?? shrines.filter(({ key }) => selectedKeys.includes(key));
  const names = selected.map(({ name }) => name);
  const canConfirm = selected.length > 0 && canAffordShrines(game, names);

  const toggle = ({ key }: PlacedShrine) =>
    setSelectedKeys((keys) =>
      keys.includes(key)
        ? keys.filter((other) => other !== key)
        : [...keys, key],
    );

  const toggleAll = (group: PlacedShrine[], checked: boolean) => {
    const groupKeys = group.map(({ key }) => key);
    setSelectedKeys((keys) => [
      ...keys.filter((key) => !groupKeys.includes(key)),
      ...(checked ? groupKeys : []),
    ]);
  };

  const handleConfirm = () => {
    if (submitted) return;
    setSubmitted(true);

    gameService.send({
      type: "shrines.bulkRenewed",
      shrines: selected.map(({ name, id, location }) => ({
        name,
        id,
        location,
      })),
    });
    playActionSound("confirm");
    onClose();
  };

  if (confirming) {
    return (
      <CloseButtonPanel onClose={onClose} container={OuterPanel}>
        <InnerPanel className="flex flex-col gap-2 mb-1">
          <Label type="warning">
            {tab === "renew" ? t("confirm.renew") : t("confirm.extend")}
          </Label>
          <p className="text-xs">
            {tab === "renew"
              ? t("bulkShrines.confirm.renew", { amount: selected.length })
              : t("bulkShrines.confirm.extend", { amount: selected.length })}
          </p>
          <div className="flex flex-wrap gap-1">
            {selected.map(({ name, key }) => (
              <SquareIcon
                key={key}
                icon={ITEM_DETAILS[name].image}
                width={14}
              />
            ))}
          </div>
          <Label type="default">{t("tools.batchBuyTotalCost")}</Label>
          <TotalCost game={game} names={names} />
        </InnerPanel>
        <div className="flex justify-between gap-1">
          <Button onClick={() => setConfirming(undefined)}>
            {t("cancel")}
          </Button>
          <Button onClick={handleConfirm} disabled={!canConfirm}>
            {tab === "renew" ? t("renew") : t("extend")}
          </Button>
        </div>
      </CloseButtonPanel>
    );
  }

  return (
    <CloseButtonPanel<ShrineTab>
      container={OuterPanel}
      onClose={onClose}
      tabs={[
        { id: "renew", icon: SUNNYSIDE.icons.stopwatch, name: t("renew") },
        { id: "extend", icon: SUNNYSIDE.icons.plus, name: t("extend") },
      ]}
      currentTab={tab}
      setCurrentTab={setTab}
    >
      {shrines.length === 0 ? (
        <InnerPanel>
          <p className="text-xs p-1">
            {tab === "renew"
              ? t("bulkShrines.noExpired")
              : t("bulkShrines.noActive")}
          </p>
        </InnerPanel>
      ) : (
        <>
          <ShrineList
            tab={tab}
            shrines={shrines}
            selectedKeys={selectedKeys}
            now={now}
            onToggle={toggle}
            onToggleAll={toggleAll}
          />
          <InnerPanel className="mb-1">
            <div className="flex flex-wrap items-center justify-between gap-1 p-1">
              <Label type="default">{t("tools.batchBuyTotalCost")}</Label>
              <span className="text-xxs">
                {t("bulkShrines.selected", { amount: selected.length })}
              </span>
            </div>
            {selected.length > 0 ? (
              <TotalCost game={game} names={names} />
            ) : (
              <p className="text-xs p-1">
                {tab === "renew"
                  ? t("bulkShrines.empty.renew")
                  : t("bulkShrines.empty.extend")}
              </p>
            )}
          </InnerPanel>
          <Button
            disabled={!canConfirm}
            onClick={() => setConfirming(selected)}
          >
            {tab === "renew"
              ? t("bulkShrines.renew", { amount: selected.length })
              : t("bulkShrines.extend", { amount: selected.length })}
          </Button>
        </>
      )}
    </CloseButtonPanel>
  );
};

const ShrineList: React.FC<{
  tab: ShrineTab;
  shrines: PlacedShrine[];
  selectedKeys: string[];
  now: number;
  onToggle: (shrine: PlacedShrine) => void;
  onToggleAll: (shrines: PlacedShrine[], checked: boolean) => void;
}> = ({ tab, shrines, selectedKeys, now, onToggle, onToggleAll }) => {
  const { t } = useAppTranslation();
  const selectable = shrines.filter((shrine) => !isShrineMaxed(shrine, now));
  const allSelected = selectable.every(({ key }) => selectedKeys.includes(key));

  return (
    <InnerPanel className="mb-1">
      <div className="flex items-center justify-between gap-2 p-1">
        <Label
          type={tab === "renew" ? "danger" : "success"}
          icon={SUNNYSIDE.icons.stopwatch}
          className="ml-2"
        >
          {tab === "renew"
            ? t("bulkShrines.expired", { amount: shrines.length })
            : t("bulkShrines.active", { amount: shrines.length })}
        </Label>
        {selectable.length > 1 && (
          <Button
            className="!w-auto whitespace-nowrap"
            onClick={() => onToggleAll(selectable, !allSelected)}
          >
            {allSelected ? t("clear") : t("bulkShrines.selectAll")}
          </Button>
        )}
      </div>
      <div className="px-1 max-h-[45vh] overflow-y-auto scrollable">
        {shrines.map((shrine) => (
          <ShrineRow
            key={shrine.key}
            shrine={shrine}
            checked={selectedKeys.includes(shrine.key)}
            now={now}
            onToggle={() => onToggle(shrine)}
          />
        ))}
      </div>
    </InnerPanel>
  );
};

const ShrineRow: React.FC<{
  shrine: PlacedShrine;
  checked: boolean;
  now: number;
  onToggle: () => void;
}> = ({ shrine, checked, now, onToggle }) => {
  const { t } = useAppTranslation();
  const button = useSound("button");
  const { name, expiresAt } = shrine;
  const maxed = isShrineMaxed(shrine, now);
  const { ingredients } = getExtensionCost(name);
  const displayName = getTranslatedItemName(name);

  return (
    <div
      className={`flex items-center gap-2 py-1 ${
        maxed ? "opacity-60" : "cursor-pointer"
      }`}
      onClick={
        maxed
          ? undefined
          : () => {
              button.play();
              onToggle();
            }
      }
    >
      {/* The whole row takes the tap, so the box itself must not take it too. */}
      <div className="flex-none pointer-events-none">
        <Checkbox
          checked={checked}
          disabled={maxed}
          onChange={onToggle}
          aria-label={displayName}
        />
      </div>
      <SquareIcon icon={ITEM_DETAILS[name].image} width={13} />
      <div className="flex-1 min-w-0">
        <p className="text-xs mb-1">{displayName}</p>
        {maxed ? (
          <p className="text-xxs">{t("extend.collectible.maxReached")}</p>
        ) : (
          <div className="flex flex-wrap gap-x-2">
            {getKeys(ingredients).map((item) => (
              <div key={item} className="flex items-center gap-1">
                <SquareIcon icon={ITEM_DETAILS[item].image} width={6} />
                <span className="text-xxs">
                  {ingredients[item]?.toString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="flex-none flex flex-col items-end">
        {expiresAt > now && (
          <Label type="info" icon={SUNNYSIDE.icons.stopwatch}>
            {secondsToString((expiresAt - now) / 1000, {
              length: "medium",
              isShortFormat: true,
              removeTrailingZeros: true,
            })}
          </Label>
        )}
        {!maxed && (
          <span className="text-xxs">
            {t("bulkShrines.addedTime", {
              time: secondsToString(EXPIRY_COOLDOWNS[name] / 1000, {
                length: "short",
                removeTrailingZeros: true,
              }),
            })}
          </span>
        )}
      </div>
    </div>
  );
};

const TotalCost: React.FC<{ game: GameState; names: ShrineName[] }> = ({
  game,
  names,
}) => {
  const { coins, ingredients } = getBulkShrineCost(names);

  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1 px-1">
      {coins > 0 && (
        <RequirementLabel
          type="coins"
          balance={game.coins}
          requirement={coins}
        />
      )}
      {getKeys(ingredients).map((item) => (
        <RequirementLabel
          key={item}
          type="item"
          item={item}
          balance={getChestItemCount(game, item)}
          requirement={ingredients[item] ?? new Decimal(0)}
        />
      ))}
    </div>
  );
};

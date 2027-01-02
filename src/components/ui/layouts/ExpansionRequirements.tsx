import Decimal from "decimal.js-light";
import {
  getAscensionLevel,
  meetsLevelRequirement,
} from "features/game/lib/level";
import { getKeys } from "lib/object";
import type {
  BoostName,
  Bumpkin,
  GameState,
  ExpansionRequirements as IExpansionRequirements,
  Inventory,
} from "features/game/types/game";
import React, { useContext, useEffect, useRef, useState } from "react";
import { RequirementLabel } from "../RequirementsLabel";
import { InlineDialogue } from "features/world/ui/TypingMessage";
import { SUNNYSIDE } from "assets/sunnyside";

import { Label } from "../Label";
import { SquareIcon } from "../SquareIcon";
import { InnerPanel } from "../Panel";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { useCountdown } from "lib/utils/hooks/useCountdown";
import { ResizableBar } from "../ProgressBar";
import { TimerDisplay } from "features/retreat/components/auctioneer/AuctionDetails";
import { Button } from "../Button";
import { ITEM_DETAILS } from "features/game/types/images";
import { useSpeedUpPayment } from "features/game/lib/useSpeedUpPayment";
import { SpeedUpPaymentSelector } from "features/game/components/SpeedUpPaymentSelector";
import { gameAnalytics } from "lib/gameAnalytics";
import { Context } from "features/game/GameProvider";
import { craftingRequirementsMet } from "features/game/lib/craftingRequirement";
import { hasRequiredIslandExpansion } from "features/game/lib/hasRequiredIslandExpansion";
import vipIcon from "assets/icons/vip.webp";
import coinsIcon from "assets/icons/coins.webp";
import { formatNumber } from "lib/utils/formatNumber";
import { secondsToString } from "lib/utils/time";
import {
  useExpansionCoinCostWithVip,
  useVipAccess,
} from "lib/utils/hooks/useVipAccess";
import { BoostsDisplay } from "./BoostsDisplay";
import { getNextExpansionNodePreview } from "features/game/types/expansions";
import { ExpansionNodePreview } from "./ExpansionNodePreview";
import { playActionSound } from "lib/utils/actionSounds";

/**
 * The props for the component.
 * @param gameState The game state.
 * @param details The expansion details.
 * @param requirements The expansion requirement.
 * @param actionView The view for displaying the expansion action.
 */
interface Props {
  inventory: Inventory;
  coins: number;
  bumpkin: Bumpkin;
  details: DetailsProps;
  requirements: IExpansionRequirements;
  /** Build time before any time boost, shown in the boost details. */
  baseTimeSeconds: number;
  /** Time boosts behind the shortened build, listed in the boosts popover. */
  timeBoostsUsed: { name: BoostName; value: string }[];
  state: GameState;
  onClose: () => void;
}

/**
 * The props for the details.
 * @param title The title.
 * @param description The description.
 */
interface DetailsProps {
  description: string;
}

/**
 * The view for displaying expansion details, requirements and action.
 * @props The component props.
 */
export const ExpansionRequirements: React.FC<Props> = ({
  inventory,
  bumpkin,
  details,
  requirements,
  baseTimeSeconds,
  timeBoostsUsed,
  coins,
  state,
  onClose,
}: Props) => {
  const { t } = useAppTranslation();
  const { gameService } = useContext(Context);
  const [showTimeBoosts, setShowTimeBoosts] = useState(false);
  const timeBoostsRef = useRef<HTMLDivElement>(null);

  // Compare the player's standing against the (ascension, level) requirement —
  // matching the `expandLand` gate.
  const ascensionLevel = state.island.ascensionLevel ?? 0;
  const hasLevel = meetsLevelRequirement(
    getAscensionLevel({ experience: bumpkin.experience, ascensionLevel }),
    requirements.bumpkinLevel,
  );

  const fullCoinRequirement = requirements.coins ?? 0;
  const effectiveCoinCost = useExpansionCoinCostWithVip({
    coins: requirements.coins,
    game: state,
  });
  const hasVip = useVipAccess({ game: state });
  const showVipDiscount =
    !!fullCoinRequirement && hasVip && effectiveCoinCost < fullCoinRequirement;
  const requirementsWithVipCoins = {
    ...requirements,
    coins: effectiveCoinCost,
  };

  // `requirements.seconds` already carries any shortening (Ascension Monument,
  // VIP) — show it against the original, with the boosts behind the tap.
  const isTimeBoosted =
    timeBoostsUsed.length > 0 && requirements.seconds < baseTimeSeconds;

  const onExpand = () => {
    gameService.send({ type: "land.expanded" });
    gameService.send({ type: "SAVE" });
    // The land arriving has its own sound; the press only pays for it
    playActionSound("buy");

    const blockBucks = requirements?.resources["Gem"] ?? 0;
    if (blockBucks) {
      gameAnalytics.trackSink({
        currency: "Gem",
        amount: blockBucks,
        item: "Basic Land",
        type: "Fee",
      });
    }

    const expansions = (state.inventory["Basic Land"]?.toNumber() ?? 3) + 1;

    gameAnalytics.trackMilestone({
      event: `Farm:Expanding:Expansion${expansions}`,
    });

    onClose();
  };

  const canExpand = craftingRequirementsMet(state, requirementsWithVipCoins);
  const expansionNodes = getNextExpansionNodePreview({ game: state });

  return (
    <>
      <InnerPanel className="flex flex-col justify-center p-2 mb-1">
        <Label
          type="default"
          icon={SUNNYSIDE.icons.player}
          className="capitalize mb-2"
        >
          {`Grimbly`}
        </Label>
        <div style={{ minHeight: "50px" }} className="p-1">
          <InlineDialogue trail={25} message={details.description} />
        </div>
      </InnerPanel>
      <InnerPanel className="relative flex flex-col mb-1">
        <div className="p-1 flex justify-between items-center mb-1">
          <Label type={"default"} icon={SUNNYSIDE.icons.basket}>
            {t("requirements")}
          </Label>
          <div
            ref={timeBoostsRef}
            className={`flex flex-row items-center ${
              isTimeBoosted ? "cursor-pointer" : ""
            }`}
            onClick={
              isTimeBoosted
                ? () => setShowTimeBoosts(!showTimeBoosts)
                : undefined
            }
          >
            {isTimeBoosted ? (
              <RequirementLabel
                type="time"
                waitSeconds={requirements.seconds}
                boosted
              />
            ) : (
              <RequirementLabel type="time" waitSeconds={baseTimeSeconds} />
            )}
            <BoostsDisplay
              boosts={timeBoostsUsed}
              base={{
                value: secondsToString(baseTimeSeconds, {
                  length: "medium",
                  removeTrailingZeros: true,
                }),
                icon: SUNNYSIDE.icons.stopwatch,
              }}
              show={showTimeBoosts}
              state={state}
              onClick={() => setShowTimeBoosts(!showTimeBoosts)}
              anchorRef={timeBoostsRef}
            />
          </div>
        </div>

        {!!requirements.coins && !showVipDiscount && (
          <RequirementLabel
            type="coins"
            balance={coins}
            showLabel
            requirement={effectiveCoinCost}
          />
        )}
        {!!requirements.coins && showVipDiscount && (
          <div
            key={"coins"}
            className="flex justify-between items-center min-h-[26px]"
          >
            <div className="flex items-center">
              <SquareIcon icon={coinsIcon} width={7} />
              <span className="text-xs ml-1">{t("coins")}</span>
            </div>
            <div className="flex items-center gap-1">
              <span className="line-through text-xs">
                {requirements.coins.toLocaleString()}
              </span>
              <Label
                className="whitespace-nowrap font-secondary"
                type={coins >= effectiveCoinCost ? "transparent" : "danger"}
              >
                {formatNumber(effectiveCoinCost)}
              </Label>
              <img
                src={vipIcon}
                alt="VIP"
                className="h-4 w-4"
                title="VIP discount"
              />
            </div>
          </div>
        )}
        {getKeys(requirements.resources).map((itemName) => {
          return (
            <RequirementLabel
              key={itemName}
              type="item"
              item={itemName}
              balance={inventory[itemName] ?? new Decimal(0)}
              showLabel
              requirement={new Decimal(requirements.resources[itemName] ?? 0)}
            />
          );
        })}
      </InnerPanel>

      <ExpansionNodePreview nodes={expansionNodes} />

      {!hasLevel && (
        <InnerPanel className="mb-1">
          <Label type="danger" icon={SUNNYSIDE.icons.lock}>
            {t("warning.level.required", {
              lvl: requirements.bumpkinLevel.level,
            })}
          </Label>
          <p className="text-xs">{t("statements.visit.firePit")}</p>
        </InnerPanel>
      )}
      <Button onClick={onExpand} disabled={!canExpand}>
        {t("expand")}
      </Button>
    </>
  );
};

export const Expanding: React.FC<{
  state: GameState;
  onClose: () => void;
  onInstantExpanded: (cost: number, paymentMethod?: "gems" | "coins") => void;
  readyAt: number;
}> = ({ state, onClose, onInstantExpanded, readyAt }) => {
  const { t } = useAppTranslation();

  // Read the length of the build from the construction itself rather than
  // re-deriving it — boosts (Ascension Monument, VIP speed) are baked into
  // `readyAt` when the expansion starts and may no longer apply now.
  const construction = state.expansionConstruction;
  const totalSeconds = construction
    ? (construction.readyAt - construction.createdAt) / 1000
    : 0;
  const { totalSeconds: secondsTillReady, ...ready } = useCountdown(
    readyAt ?? 0,
  );

  const hasAccess = !hasRequiredIslandExpansion(state.island.type, "swamp");

  const payment = useSpeedUpPayment({ readyAt, game: state });
  const expansionNodes = getNextExpansionNodePreview({ game: state });
  const cost =
    payment.paymentMethod === "coins" ? payment.coinCost : payment.gemCost;
  const costIcon =
    payment.paymentMethod === "coins"
      ? SUNNYSIDE.ui.coins
      : ITEM_DETAILS.Gem.image;

  useEffect(() => {
    const interval = setInterval(() => {
      if (Date.now() > readyAt) {
        onClose();
      }
    }, 1000);

    return () => clearInterval(interval);
  }, []);

  return (
    <>
      <div className="p-1 ">
        <Label type="default" icon={SUNNYSIDE.icons.stopwatch}>
          {t("crafting.inProgress")}
        </Label>
        <p className="text-sm my-2">{t("crafting.expansionSoon")}</p>
        <div className="flex items-center mb-1">
          <div>
            <div className="relative flex flex-col w-full">
              <div className="flex items-center gap-x-1">
                <ResizableBar
                  percentage={(1 - secondsTillReady! / totalSeconds) * 100}
                  type="progress"
                />
                <TimerDisplay time={ready} />
              </div>
            </div>
          </div>
        </div>
        {hasAccess && <SpeedUpPaymentSelector payment={payment} />}
      </div>

      <ExpansionNodePreview nodes={expansionNodes} />

      <div className="flex">
        <Button onClick={onClose}>{t("close")}</Button>
        {hasAccess && (
          <Button
            disabled={!payment.canAfford}
            className="relative ml-1"
            onClick={() => onInstantExpanded(cost, payment.paymentMethod)}
          >
            {t("gems.speedUp")}
            {!payment.canPayWithCoins && (
              <Label
                type={payment.canAfford ? "default" : "danger"}
                icon={costIcon}
                className="flex absolute right-0 -top-5"
              >
                {cost}
              </Label>
            )}
          </Button>
        )}
      </div>
    </>
  );
};

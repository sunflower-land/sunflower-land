import { useState } from "react";
import type { GameState } from "features/game/types/game";
import { useNow } from "lib/utils/hooks/useNow";
import {
  COINS_PER_GEM,
  DAILY_COIN_SPEEDUP_LIMIT,
  getCoinsSpentOnSpeedUpsToday,
  hasDinoEggTrophyBoost,
  type SpeedUpPaymentMethod,
  useRealTimeInstantGems,
} from "./getInstantGems";

const PAYMENT_METHOD_STORAGE_KEY = "sunflower_speed_up_payment_method";

export type UseSpeedUpPayment = ReturnType<typeof useSpeedUpPayment>;

/**
 * Pure payment maths behind {@link useSpeedUpPayment}, split out so it can be
 * unit tested without rendering a component.
 */
export function getSpeedUpPaymentOptions({
  game,
  gemCost,
  now,
}: {
  game: GameState;
  gemCost: number;
  now: number;
}) {
  const coinCost = gemCost * COINS_PER_GEM;

  const canPayWithCoins = hasDinoEggTrophyBoost(game);
  const coinsSpentToday = getCoinsSpentOnSpeedUpsToday(game, now);

  // Matches the reducer's gate: `spentToday + coinCost > LIMIT`. Named
  // explicitly so callers can't mistake it for "already at the cap".
  const wouldExceedDailyCoinLimit =
    coinsSpentToday + coinCost > DAILY_COIN_SPEEDUP_LIMIT;

  const hasEnoughGems = !!game.inventory.Gem?.gte(gemCost);
  const hasEnoughCoins = game.coins >= coinCost;
  const coinsAvailable =
    canPayWithCoins && !wouldExceedDailyCoinLimit && hasEnoughCoins;

  // Gems stay the default, but a player who can't cover the gem cost starts on
  // coins when the Dino Egg Trophy makes them payable. Otherwise the speed-up
  // button is disabled on `canAfford`, and in the modals where the payment
  // selector lives *behind* that button (cooking, crafting) a player with no
  // gems can never reach the coin option — the trophy becomes unusable.
  const defaultPaymentMethod: SpeedUpPaymentMethod =
    !hasEnoughGems && coinsAvailable ? "coins" : "gems";

  return {
    coinCost,
    canPayWithCoins,
    coinsSpentToday,
    wouldExceedDailyCoinLimit,
    hasEnoughGems,
    hasEnoughCoins,
    coinsAvailable,
    canAffordAnyMethod: hasEnoughGems || coinsAvailable,
    defaultPaymentMethod,
  };
}

/**
 * Drives the gems/coins choice for a speed-up: live costs, what the player can
 * actually pay with, and the selection the confirmation will be charged for.
 *
 * The selection is held in state so changes to the default as the price ticks
 * down do not change an open confirmation. Screens that hide the selector
 * behind a button call `resetPaymentMethod` to read the latest preference when
 * opening it.
 */
export function useSpeedUpPayment({
  readyAt,
  game,
}: {
  readyAt: number;
  game: GameState;
}) {
  const now = useNow({ live: true, autoEndAt: readyAt });
  const gemCost = useRealTimeInstantGems({ readyAt, game });

  const {
    coinCost,
    canPayWithCoins,
    coinsSpentToday,
    wouldExceedDailyCoinLimit,
    hasEnoughGems,
    hasEnoughCoins,
    coinsAvailable,
    canAffordAnyMethod,
    defaultPaymentMethod,
  } = getSpeedUpPaymentOptions({ game, gemCost, now });

  const getInitialPaymentMethod = (): SpeedUpPaymentMethod => {
    try {
      const savedMethod = localStorage.getItem(PAYMENT_METHOD_STORAGE_KEY);
      if (
        (savedMethod === "coins" && coinsAvailable) ||
        (savedMethod === "gems" && hasEnoughGems)
      ) {
        return savedMethod;
      }
    } catch {
      // Storage can be unavailable in some browsers.
    }

    return defaultPaymentMethod;
  };

  const [paymentMethod, setSelectedMethod] = useState(getInitialPaymentMethod);

  const setPaymentMethod = (method: SpeedUpPaymentMethod) => {
    if (method === "coins" && !coinsAvailable) return;

    setSelectedMethod(method);
    try {
      localStorage.setItem(PAYMENT_METHOD_STORAGE_KEY, method);
    } catch {
      // The current selection still works without storage.
    }
  };

  // Opening the selector can use a fallback without overwriting the preference.
  const resetPaymentMethod = () => setSelectedMethod(getInitialPaymentMethod());

  // Transparently fall back to gems whenever coins aren't actually usable —
  // missing trophy, cap would be exceeded, or insufficient coin balance.
  // Without this, the UI can stay on a coin selection that the reducer will
  // reject, leaving the user stuck on an unfulfillable payment.
  const effectiveMethod: SpeedUpPaymentMethod =
    paymentMethod === "coins" && coinsAvailable ? "coins" : "gems";

  const canAfford =
    effectiveMethod === "coins" ? coinsAvailable : hasEnoughGems;

  return {
    paymentMethod: effectiveMethod,
    setPaymentMethod,
    resetPaymentMethod,
    gemCost,
    coinCost,
    canPayWithCoins,
    coinsSpentToday,
    dailyLimit: DAILY_COIN_SPEEDUP_LIMIT,
    wouldExceedDailyCoinLimit,
    hasEnoughGems,
    hasEnoughCoins,
    canAfford,
    canAffordAnyMethod,
  };
}

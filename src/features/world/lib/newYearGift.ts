import { BONUSES } from "features/game/types/bonuses";
import type { GameState } from "features/game/types/game";

export const NEW_YEAR_TIARA = "2027 Tiara";
export const NEW_YEAR_GIFT = "2027-tiara-wave";

/** New Year Pete and the plaza's popup arrive with the year. */
const NEW_YEAR_STARTS_AT = new Date("2027-01-01T00:00:00Z").getTime();

/** New Year Pete is in the plaza, handing out tiaras. */
export const isNewYearGiftOn = (now: number) =>
  now >= NEW_YEAR_STARTS_AT &&
  now < (BONUSES[NEW_YEAR_GIFT].expiresAt ?? Infinity);

/** They have been given their tiara, or own one some other way. */
export const hasNewYearTiara = (game: GameState) =>
  BONUSES[NEW_YEAR_GIFT].isClaimed(game) ||
  !!game.previousWardrobe[NEW_YEAR_TIARA];

const NOTICE_KEY = "newYear2027.tiaraNotice";

export function hasReadNewYearNotice() {
  try {
    return !!localStorage.getItem(NOTICE_KEY);
  } catch {
    return false;
  }
}

export function acknowledgeNewYearNotice() {
  try {
    localStorage.setItem(NOTICE_KEY, new Date().toISOString());
  } catch {
    // Storage is blocked: they are told again next visit.
  }
}

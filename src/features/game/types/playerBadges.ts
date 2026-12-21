import { hasVipAccess } from "../lib/vipAccess";
import type { GameState } from "./game";

/**
 * A badge a player can show beside their name in the world. Nothing shows
 * until they pick one.
 */
export const PLAYER_BADGES = ["faction", "vip", "island"] as const;
export type PlayerBadge = (typeof PLAYER_BADGES)[number];

export const isPlayerBadge = (badge: unknown): badge is PlayerBadge =>
  PLAYER_BADGES.includes(badge as PlayerBadge);

const isUnlocked: Record<
  PlayerBadge,
  (game: GameState, now: number) => boolean
> = {
  faction: (game) => !!game.faction?.name,
  vip: (game, now) => hasVipAccess({ game, now }),
  island: () => true,
};

/** The badges this farm can show right now, in display order. */
export function getAvailablePlayerBadges({
  game,
  now,
}: {
  game: GameState;
  now: number;
}): PlayerBadge[] {
  return PLAYER_BADGES.filter((badge) => isUnlocked[badge](game, now));
}

export function hasPlayerBadge({
  game,
  badge,
  now,
}: {
  game: GameState;
  badge: PlayerBadge;
  now: number;
}): boolean {
  return isUnlocked[badge](game, now);
}

/**
 * What other players see for this farm's badge: the badge with the detail
 * it draws ("faction:goblins", "vip", "island:volcano"), or undefined when
 * none is picked or the picked one is no longer unlocked (VIP ran out).
 */
export function getPlayerBadgeKey({
  game,
  now,
}: {
  game: GameState;
  now: number;
}): string | undefined {
  const badge = game.settings.badge;
  if (!badge || !isPlayerBadge(badge)) return undefined;
  if (!isUnlocked[badge](game, now)) return undefined;

  if (badge === "faction") return `faction:${game.faction?.name}`;
  if (badge === "island") return `island:${game.island.type}`;

  return badge;
}

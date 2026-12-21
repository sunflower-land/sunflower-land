import type { EventCollectionName } from "./eventCollections";
import type { FishName, MarineMarvelName } from "./fishing";
import type { GameState, InventoryItemName } from "./game";
import { hasFeatureAccess } from "lib/flags";

export type ArchiveEventName =
  | "Christmas"
  | "Easter"
  | "Halloween"
  | "Festival of Colors"
  | "April Fools";

type ArchiveEvent = {
  /** Its Codex sections. Everything in them is sold during the event. */
  collections: EventCollectionName[];
  /** Shown as the event's icon. */
  icon: InventoryItemName;
  /** Fish whose map pieces can be found during the event, whatever the season. */
  marvels: Partial<
    Record<MarineMarvelName, { foundWith: FishName; odds: number }>
  >;
};

/**
 * What each event brings back to the Archive. The shop sells everything in its
 * Codex sections, so to add to an event:
 * - Add a new year's section to `collections`. Its tradable items also need
 *   adding to `replicas.ts`, and its wearables to `wearableReplicas.ts`.
 * - Fish must be one of ARCHIVE_MARVELS, found with a fish that takes a
 *   Fishing Lure and is around in every season.
 *
 * PLACEHOLDER: no odds are agreed. No event has had its own fish yet, so
 * past-chapter fish stand in for them.
 */
export const ARCHIVE_EVENTS: Record<ArchiveEventName, ArchiveEvent> = {
  Christmas: {
    icon: "Holiday Token 2025",
    collections: ["Holiday 2025"],
    marvels: { "Crimson Carp": { foundWith: "Red Snapper", odds: 0.0025 } },
  },
  Easter: {
    icon: "Easter Token 2025",
    collections: ["Easter 2025"],
    marvels: { "Pink Dolphin": { foundWith: "Tuna", odds: 0.0025 } },
  },
  Halloween: {
    icon: "Halloween Token 2026",
    collections: ["Halloween 2026", "Halloween 2025"],
    marvels: { Jellyfish: { foundWith: "Red Snapper", odds: 0.0025 } },
  },
  "Festival of Colors": {
    icon: "Colors Token 2026",
    collections: ["Colors 2026", "Festival of Colors 2025"],
    marvels: { "Longhorn Cowfish": { foundWith: "Tuna", odds: 0.0025 } },
  },
  "April Fools": {
    icon: "April Fools Token 2026",
    collections: ["April Fools 2026"],
    marvels: { "Battle Fish": { foundWith: "Tuna", odds: 0.0025 } },
  },
};

export type ArchiveEventRun = {
  name: ArchiveEventName;
  startsAt: number;
  endsAt: number;
};

/**
 * When events run in the real game. Developers add a run here to bring an
 * event back, for example:
 *   {
 *     name: "Christmas",
 *     startsAt: new Date("2027-12-20T00:00:00Z").getTime(),
 *     endsAt: new Date("2028-01-03T00:00:00Z").getTime(),
 *   }
 * It appears and disappears by itself. Keep it the same in both repos.
 */
export const ARCHIVE_EVENT_SCHEDULE: ArchiveEventRun[] = [];

/** The events running now, soonest to end first. */
export function getActiveArchiveEvents({
  game,
  now,
}: {
  game: GameState;
  now: number;
}): ArchiveEventRun[] {
  // Started from the prototype's Test tab, which only exists in art mode
  const testEvents = hasFeatureAccess(game, "ARCHIVE_TEST_EVENTS")
    ? (game.archive?.testEvents ?? [])
    : [];

  return [...ARCHIVE_EVENT_SCHEDULE, ...testEvents]
    .filter(({ startsAt, endsAt }) => now >= startsAt && now < endsAt)
    .sort((a, b) => a.endsAt - b.endsAt);
}

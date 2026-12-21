import type { BumpkinItem } from "../types/bumpkin";
import type { GameState, InventoryItemName } from "../types/game";
import {
  CHAPTER_COLLECTIONS,
  getChapterCollectionForDisplay,
} from "../types/collections";
import {
  EVENT_COLLECTIONS,
  getEventCollectionForDisplay,
} from "../types/eventCollections";
import {
  type CodexSection,
  type Discovery,
  getCodexSectionItems,
  getDiscoveries,
  getFarmBuffChanges,
  getFarmBuffEntries,
  isDiscoverySection,
} from "../types/codexSections";
import {
  WEARABLE_REPLICAS,
  isWearableReplica,
} from "../types/wearableReplicas";
import { REPLICAS, getReplica } from "../types/archive";
import { FLOWERS, type FlowerName } from "../types/flowers";
import { getKeys } from "lib/object";
import { hasFeatureAccess } from "lib/flags";

let entries:
  | { collectibles: Set<InventoryItemName>; wearables: Set<BumpkinItem> }
  | undefined;

/** Every item with a slot in the Codex collections, built once. */
function getCodexEntries() {
  if (!entries) {
    const collections = [
      ...getKeys(CHAPTER_COLLECTIONS).map((chapter) =>
        getChapterCollectionForDisplay(chapter),
      ),
      ...getKeys(EVENT_COLLECTIONS).map((event) =>
        getEventCollectionForDisplay(event),
      ),
    ];
    entries = {
      collectibles: new Set(
        collections.flatMap(({ collectibles }) => collectibles),
      ),
      wearables: new Set(collections.flatMap(({ wearables }) => wearables)),
    };
  }
  return entries;
}

/**
 * Registers every Codex item the player holds right now. Run on the state
 * after each event, so any way of getting an item registers it, and the first
 * run doubles as the launch snapshot. Returns the same state if nothing is new.
 */
export function registerCodexItems(state: GameState, now: number): GameState {
  if (!hasFeatureAccess(state, "ARCHIVE_ISLAND")) return state;

  const { collectibles, wearables } = getCodexEntries();
  const registered = state.codex?.registered ?? {};
  const added: typeof registered = {};

  getKeys(state.inventory).forEach((name) => {
    if (!state.inventory[name]?.gt(0)) return;

    const entry =
      name in REPLICAS ? REPLICAS[name as keyof typeof REPLICAS] : name;
    if (collectibles.has(entry) && !registered[entry]) added[entry] = now;
  });

  getKeys(state.wardrobe).forEach((name) => {
    if (!state.wardrobe[name]) return;

    const entry = isWearableReplica(name) ? WEARABLE_REPLICAS[name] : name;
    if (wearables.has(entry) && !registered[entry]) added[entry] = now;
  });

  if (!getKeys(added).length) return syncCodexBuff(state, now);

  return syncCodexBuff(
    {
      ...state,
      codex: { ...state.codex, registered: { ...registered, ...added } },
    },
    now,
  );
}

/**
 * Turns the farm buff off when new content leaves the Codex incomplete, and
 * back on once that is complete too. Off until "Codex Legend" is claimed.
 *
 * When a chapter starts, and when its auction items begin to count, is known in
 * advance. The first of those the player isn't ready for is set as the buff's
 * end, so it applies on time even if they are away. Other new content,
 * such as an event's next year, has no date and ends it at the next action.
 */
function syncCodexBuff(state: GameState, now: number): GameState {
  if (!state.milestones["Codex Legend"]) return state;

  const windows = state.codex?.buffWindows ?? [];
  const last = windows[windows.length - 1];
  const isActive = !!last && (last.to === undefined || last.to > now);
  const isCompleteAt = (time: number) =>
    getFarmBuffEntries(time).every((name) => hasCodexEntry(state, name));
  const isComplete = isCompleteAt(now);

  if (!isComplete && !isActive) return state;

  const to = isComplete
    ? getFarmBuffChanges(now).find((time) => !isCompleteAt(time))
    : now;
  if (isActive && last.to === to) return state;

  const current = {
    from: isActive ? last.from : now,
    ...(to === undefined ? {} : { to }),
  };

  return {
    ...state,
    codex: {
      registered: {},
      ...state.codex,
      buffWindows: [...(isActive ? windows.slice(0, -1) : windows), current],
    },
  };
}

const getProgress = (found: number, total: number) => ({
  found,
  total,
  isComplete: total > 0 && found === total,
});

/** Whether a Codex collection entry is complete. */
export function hasCodexEntry(
  state: GameState,
  name: InventoryItemName | BumpkinItem,
): boolean {
  const owned =
    !!state.inventory[name as InventoryItemName]?.gt(0) ||
    (state.wardrobe[name as BumpkinItem] ?? 0) > 0;

  if (owned || !hasFeatureAccess(state, "ARCHIVE_ISLAND")) return owned;

  const replica = getReplica(name as InventoryItemName);
  const wearableReplica = `${name} Replica`;

  return (
    !!state.codex?.registered[name] ||
    (!!replica && !!state.inventory[replica]?.gt(0)) ||
    (isWearableReplica(wearableReplica) && !!state.wardrobe[wearableReplica])
  );
}

/** Whether the Fish or Flowers page shows an entry as found. */
export function hasDiscovered(
  { farmActivity, flowers }: GameState,
  name: Discovery,
): boolean {
  if (name in FLOWERS) {
    const flower = name as FlowerName;
    return (
      !!farmActivity[`${flower} Harvested`] ||
      !!flowers.discovered[flower]?.length
    );
  }

  return !!farmActivity[`${name as Exclude<Discovery, FlowerName>} Caught`];
}

/** How much of a section is found. Every entry it shows has to be. */
export function getCodexSectionProgress(
  state: GameState,
  section: CodexSection,
) {
  if (isDiscoverySection(section)) {
    const names = getDiscoveries(section);
    return getProgress(
      names.filter((name) => hasDiscovered(state, name)).length,
      names.length,
    );
  }

  const { collectibles, wearables } = getCodexSectionItems(section);
  const entries = [...collectibles, ...wearables];
  return getProgress(
    entries.filter((name) => hasCodexEntry(state, name)).length,
    entries.length,
  );
}

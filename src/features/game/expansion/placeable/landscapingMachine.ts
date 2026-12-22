import {
  draftPlacementEvent,
  needsDraftPlacement,
  settlePlacementEvent,
  type LandscapingPlaceable,
  type LandscapingPlaceableType,
} from "./lib/placementEvents";
import type { GameEventName, PlacementEvent } from "features/game/events";
import type { CollectibleName } from "features/game/types/craftables";
import {
  type ActorRefFrom,
  type AnyEventObject,
  assign,
  enqueueActions,
  fromPromise,
  sendParent,
  setup,
  type SnapshotFrom,
} from "xstate";
import type { Coordinates } from "../components/MapPlacement";
import type { Inventory } from "features/game/types/game";
import {
  type Context as GameMachineContext,
  saveGame,
} from "features/game/lib/gameMachine";
import {
  RESOURCE_MOVE_EVENTS,
  RESOURCES_REMOVE_ACTIONS,
} from "features/island/collectibles/MovableComponent";
import type { PlaceableLocation } from "features/game/types/collectibles";
import type { FlipCollectibleAction } from "features/game/events/landExpansion/flipCollectible";
import type { FlipFarmHandAction } from "features/game/events/landExpansion/flipFarmHand";
import type { FlipBumpkinAction } from "features/game/events/landExpansion/flipBumpkin";
import type { FlipNFTAction } from "features/game/events/landExpansion/flipNFT";
import type { NFTName } from "features/game/events/landExpansion/placeNFT";
import { playActionSound } from "lib/utils/actionSounds";

// Placement-event building lives in a leaf module so it can be unit-tested;
// re-exported here because this is where the rest of the app imports it from.
export { placeEvent, RESOURCE_PLACE_EVENTS } from "./lib/placementEvents";
export type {
  LandscapingPlaceable,
  LandscapingPlaceableType,
} from "./lib/placementEvents";

export interface Context {
  action?: GameEventName<PlacementEvent>;
  coordinates: Coordinates;
  collisionDetected: boolean;
  placeable?: LandscapingPlaceableType;

  multiple?: boolean;

  origin?: Coordinates;
  requirements: {
    coins: number;
    ingredients: Inventory;
  };

  moving?: { id: string; name: LandscapingPlaceable };

  maximum?: number;

  /**
   * Bulk-removal mode. When true, the landscaping HUD collapses to a single
   * "exit" button and a red banner, and any click on a placed item dispatches
   * the matching `*.removed` event directly instead of selecting the item.
   */
  removalMode?: boolean;

  /**
   * Landscaping was opened just to place this item (bought from a shop, or
   * placed from the chest), not with the hammer. Once the player is done
   * placing, `placementDone` asks the HUD to save and leave, so the item
   * doesn't sit unsaved in a draft the player never meant to open.
   */
  quickPlace?: boolean;
  /** At least one item was dropped in this quick-place session. */
  quickPlaced?: boolean;
  /** The quick-place session is over; the HUD saves and leaves. */
  placementDone?: boolean;
}

type SelectEvent = {
  type: "SELECT";
  placeable: LandscapingPlaceableType;
  action: GameEventName<PlacementEvent>;
  requirements?: {
    coins: number;
    ingredients: Inventory;
  };
  collisionDetected?: boolean;
  multiple?: boolean;
  maximum?: number;
  location?: PlaceableLocation;
};

type UpdateEvent = {
  type: "UPDATE";
  coordinates: Coordinates;
  collisionDetected: boolean;
};

type PlaceEvent = {
  type: "PLACE";
  nextOrigin?: Coordinates;
  nextWillCollide?: boolean;
  location: PlaceableLocation;
  /** A paint brush keeps its item even from a single-drop select. */
  paint?: boolean;
  /**
   * A shop brush painting with a piece already in the chest (one it just
   * erased): place that piece instead of buying another.
   */
  fromChest?: boolean;
};

type RemoveEvent = {
  type: "REMOVE";
  event: GameEventName<PlacementEvent>;
  id: string;
  name: LandscapingPlaceable;
  location: PlaceableLocation;
};

type RemoveAllEvent = {
  type: "REMOVE_ALL";
  event: "items.removed";
  location: PlaceableLocation;
};

type FlipEvent = {
  type: "FLIP";
  id: string;
  name: CollectibleName | "FarmHand" | "Bumpkin" | NFTName;
  location: PlaceableLocation;
};

type ConstructEvent = {
  type: "CONSTRUCT";
  actionName: PlacementEvent;
};

type MoveEvent = {
  type: "MOVE";
  id: string;
  name: LandscapingPlaceable;
};

export type SaveEvent = {
  type: "SAVE";
  gameMachineContext: GameMachineContext;
  rawToken: string;
  farmId: number;
};

export type BlockchainEvent =
  | { type: "DRAG" }
  | { type: "DROP" }
  | { type: "BUILD" }
  | { type: "BLUR" }
  | SelectEvent
  | ConstructEvent
  | PlaceEvent
  | UpdateEvent
  | SaveEvent
  | MoveEvent
  | RemoveEvent
  | RemoveAllEvent
  | FlipEvent
  | { type: "TOGGLE_REMOVAL_MODE" }
  | { type: "CANCEL" }
  | { type: "BACK" }
  | { type: "PLACEMENT_SETTLED" };

export type BlockchainState = {
  value:
    | "saving"
    | "editing"
    | "close"
    | { saving: "idle" }
    | { saving: "autosaving" }
    | { saving: "close" }
    | { editing: "idle" }
    | { editing: "placing" }
    | { editing: "dragging" }
    | { editing: "close" }
    | { editing: "resetting" };
  context: Context;
};

/** What the game machine hands over when it invokes landscaping. */
export type LandscapingMachineInput = Partial<Context> & {
  location?: PlaceableLocation;
};

/** The game event that removes a placed item. */
const sendRemoval = sendParent<
  Context,
  BlockchainEvent,
  undefined,
  AnyEventObject,
  BlockchainEvent
>(({ event: e }) => {
  const event = e as RemoveEvent;
  const isResource = event.name in RESOURCE_MOVE_EVENTS;
  const isNFT = event.name === "Bud" || event.name === "Pet";
  const isFarmHand = event.name === "FarmHand";
  const isBumpkin = event.name === "Bumpkin";
  const hasLocation = !(event.name in RESOURCES_REMOVE_ACTIONS);

  let nameField = {};
  if (isNFT) nameField = { nft: event.name };
  else if (!isResource && !isFarmHand && !isBumpkin)
    nameField = { name: event.name };

  return {
    type: event.event,
    ...nameField,
    ...(!isBumpkin ? { id: event.id } : {}),
    ...(hasLocation ? { location: event.location } : {}),
  };
});

const playPlaceSound = ({ context }: { context: Context }) =>
  playActionSound(needsDraftPlacement(context) ? "buy" : "place_item");

/** After a drop with more to place: the next piece starts where told. */
const keepPlacing = assign<
  Context,
  BlockchainEvent,
  undefined,
  BlockchainEvent,
  never
>({
  collisionDetected: ({ event: e }) => !!(e as PlaceEvent).nextWillCollide,
  origin: ({ event: e }) => (e as PlaceEvent).nextOrigin ?? { x: 0, y: 0 },
  coordinates: ({ event: e }) => (e as PlaceEvent).nextOrigin ?? { x: 0, y: 0 },
  quickPlaced: ({ context }) => !!context.quickPlace,
});

export const landscapingMachine = setup({
  types: {} as {
    context: Context;
    events: BlockchainEvent;
    input: LandscapingMachineInput;
  },
  actors: {
    saveGame: fromPromise(
      async ({
        input,
      }: {
        input: { context: Context; event: BlockchainEvent };
      }) => {
        const { event } = input;
        const saveEvent = event as SaveEvent;

        const result = await saveGame(
          saveEvent.gameMachineContext,
          undefined,
          saveEvent.farmId,
          saveEvent.rawToken,
        );

        return result;
      },
    ),
  },
}).createMachine({
  id: "placeableMachine",
  type: "parallel",
  context: ({ input }) => ({
    coordinates: { x: 0, y: 0 },
    collisionDetected: true,
    requirements: { coins: 0, ingredients: {} },
    ...input,
  }),
  on: {
    CANCEL: {
      target: [".saving.done", ".editing.done"],
    },
    // The HUD has started the save for a finished quick-place session; from
    // here on this is an ordinary landscaping session.
    PLACEMENT_SETTLED: {
      actions: assign({
        quickPlace: () => false,
        quickPlaced: () => false,
        placementDone: () => false,
      }),
    },
  },
  states: {
    saving: {
      id: "saving",
      initial: "idle",
      states: {
        idle: {
          on: {
            SAVE: { target: "autosaving" },
          },
        },
        autosaving: {
          invoke: {
            src: "saveGame",
            input: ({ context, event }) => ({ context, event }),
            onDone: {
              target: "idle",
              actions: sendParent(({ event }) => ({
                type: "SAVE_SUCCESS",
                data: event.output,
              })),
            },
            onError: {
              actions: sendParent(({ event }) => ({
                type: "SAVE_ERROR",
                data: event.error,
              })),
            },
          },
        },
        done: {
          type: "final",
        },
      },
    },
    editing: {
      initial: "idle",
      states: {
        idle: {
          always: [
            {
              target: "placing",
              guard: ({ context }) => !!context.placeable,
            },
          ],
          on: {
            SELECT: {
              target: "placing",
              actions: assign({
                placeable: ({ event }) => event.placeable,
                action: ({ event }) => event.action,
                requirements: ({ event }) =>
                  event.requirements as Context["requirements"],
                multiple: ({ event }) => event.multiple,
                maximum: ({ event }) => event.maximum,
              }),
            },
            MOVE: {
              actions: assign({
                moving: ({ event }) => ({
                  id: event.id,
                  name: event.name,
                }),
              }),
            },
            BLUR: {
              actions: assign({
                moving: () => undefined,
              }),
            },
            BUILD: {
              target: "idle",
              reenter: true,
            },
            TOGGLE_REMOVAL_MODE: {
              actions: assign({
                removalMode: ({ context }) => !context.removalMode,
                // Entering removal mode should also clear any current
                // selection so the floating action row goes away.
                moving: () => undefined,
              }),
            },
            REMOVE_ALL: {
              target: "idle",
              reenter: true,
              actions: [
                sendParent(({ event }) => ({
                  type: event.event,
                  location: event.location,
                })),
                assign({ moving: () => undefined }),
                () => playActionSound("pickup_item"),
              ],
            },
            FLIP: {
              target: "idle",
              reenter: true,
              actions: [
                sendParent(({ event }) => {
                  if (event.name === "Bud" || event.name === "Pet") {
                    return {
                      type: "nft.flipped",
                      id: event.id,
                      nft: event.name,
                      location: event.location,
                    } as FlipNFTAction;
                  }

                  return {
                    type:
                      event.name === "FarmHand"
                        ? "farmHand.flipped"
                        : event.name === "Bumpkin"
                          ? "bumpkin.flipped"
                          : "collectible.flipped",
                    ...(event.name !== "Bumpkin" ? { id: event.id } : {}),
                    ...(event.name !== "FarmHand" && event.name !== "Bumpkin"
                      ? { name: event.name }
                      : {}),
                    location: event.location,
                  } as
                    | FlipCollectibleAction
                    | FlipFarmHandAction
                    | FlipBumpkinAction;
                }),
                () => playActionSound("place_item"),
              ],
            },
            REMOVE: {
              target: "idle",
              reenter: true,
              actions: [
                sendRemoval,
                assign({ moving: () => undefined }),
                () => playActionSound("pickup_item"),
              ],
            },
          },
        },
        placing: {
          on: {
            UPDATE: {
              actions: assign({
                coordinates: ({ event }) => event.coordinates,
                collisionDetected: ({ event }) => event.collisionDetected,
              }),
            },
            BACK: {
              target: "idle",
              actions: assign({
                placeable: () => undefined,
                // Stopping a quick-place session after dropping something
                // saves what was dropped; backing out before any drop just
                // returns to landscaping as an ordinary session, so later
                // placements there stay a draft until Save.
                placementDone: ({ context }) =>
                  !!context.quickPlace && !!context.quickPlaced,
                quickPlace: ({ context }) =>
                  !!context.quickPlace && !!context.quickPlaced,
              }),
            },
            DRAG: {
              target: "dragging",
            },
            // A paint brush's erase stroke [paintPlacement]: the brush stays.
            REMOVE: {
              actions: [sendRemoval, () => playActionSound("pickup_item")],
            },
            PLACE: [
              {
                target: "placing",
                reenter: true,
                guard: ({ event: e }) =>
                  !!e.paint && !!e.fromChest && !!e.nextOrigin,
                actions: [
                  sendParent(({ context, event: e }) =>
                    draftPlacementEvent(context, e.location),
                  ),
                  () => playActionSound("place_item"),
                  keepPlacing,
                ],
              },
              {
                target: "placing",
                reenter: true,
                // They have more to place
                guard: ({ context, event: e }) => {
                  return (!!context.multiple || !!e.paint) && !!e.nextOrigin;
                },
                actions: [
                  sendParent(({ context, event: e }) =>
                    settlePlacementEvent(context, e.location),
                  ),
                  // Buying several in a row settles one purchase per drop, so
                  // each one needs its own draft placement too.
                  enqueueActions(({ context, enqueue }) => {
                    if (needsDraftPlacement(context)) {
                      enqueue.sendParent(({ context, event: e }) =>
                        draftPlacementEvent(context, e.location),
                      );
                    }
                  }),
                  playPlaceSound,
                  keepPlacing,
                ],
              },
              {
                // Stay in landscaping (the `saving` region keeps flushing live
                // actions). A purchase is sent live WITHOUT
                // coordinates - the item lands in the chest - followed by a
                // draft placement at the chosen tile, so Cancel keeps the
                // purchase but not the placement. See lib/landscapingDraft.ts.
                target: "idle",
                actions: [
                  sendParent(({ context, event: e }) =>
                    settlePlacementEvent(context, e.location),
                  ),
                  enqueueActions(({ context, enqueue }) => {
                    if (needsDraftPlacement(context)) {
                      enqueue.sendParent(({ context, event: e }) =>
                        draftPlacementEvent(context, e.location),
                      );
                    }
                  }),
                  playPlaceSound,
                  assign({
                    placeable: () => undefined,
                    // The last drop of a quick-place session.
                    placementDone: ({ context }) => !!context.quickPlace,
                  }),
                ],
              },
            ],
          },
        },
        resetting: {
          always: {
            target: "placing",
            // Move the next piece
            actions: assign({
              coordinates: ({ context }) => {
                return {
                  x: context.coordinates.x,
                  y: context.coordinates.y - 1,
                };
              },
            }),
          },
        },
        dragging: {
          on: {
            UPDATE: {
              actions: assign({
                coordinates: ({ event }) => event.coordinates,
                collisionDetected: ({ event }) => event.collisionDetected,
              }),
            },
            DROP: {
              target: "placing",
            },
          },
        },
        done: {
          type: "final",
        },
      },
    },
  },
});

export type MachineState = SnapshotFrom<typeof landscapingMachine>;

export type MachineInterpreter = ActorRefFrom<typeof landscapingMachine>;

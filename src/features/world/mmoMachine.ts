import { type Room, Client } from "colyseus.js";

import {
  assign,
  createMachine,
  fromPromise,
  type ActorRefFrom,
  type SnapshotFrom,
} from "xstate";
import type { PlazaRoomState } from "./types/Room";

import { CONFIG } from "lib/config";
import type {
  Bumpkin,
  FactionName,
  IslandType,
} from "features/game/types/game";
import type { Pets } from "features/game/types/pets";
import { INITIAL_BUMPKIN } from "features/game/lib/constants";
import { SPAWNS } from "./lib/spawn";
import { MAX_PLAYERS } from "./lib/availableRooms";
import { listRooms } from "./lib/roomListing";
import type { NPCName } from "lib/npcs";
import type { Coordinates } from "features/game/expansion/components/MapPlacement";
import { mfScreen, mfSetScene } from "lib/moonforgeAnalytics";
import { createSyntheticCrowdRoom } from "./dev/fakeRoom";
import { attachMovementChannel, movementJoinOptions } from "./lib/movementRoom";
import { waitForFirstState } from "./lib/roomState";
import {
  MAX_RECONNECT_ATTEMPTS,
  reconnectDelayMs,
  shouldReconnect,
  STABLE_CONNECTION_MS,
} from "./lib/reconnect";

function trackSceneChange(sceneId: string): void {
  mfScreen(sceneId);
  mfSetScene(sceneId);
}

export type Scenes = {
  plaza: Room<PlazaRoomState> | undefined;
  auction_house: Room<PlazaRoomState> | undefined;
  clothes_shop: Room<PlazaRoomState> | undefined;
  decorations_shop: Room<PlazaRoomState> | undefined;
  windmill_floor: Room<PlazaRoomState> | undefined;
  woodlands: Room<PlazaRoomState> | undefined;
  beach: Room<PlazaRoomState> | undefined;
  crop_boom: Room<PlazaRoomState> | undefined;
  mushroom_forest: Room<PlazaRoomState> | undefined;
  retreat: Room<PlazaRoomState> | undefined;
  kingdom: Room<PlazaRoomState> | undefined;
  faction_house: Room<PlazaRoomState> | undefined;
  goblin_house: Room<PlazaRoomState> | undefined;
  sunflorian_house: Room<PlazaRoomState> | undefined;
  nightshade_house: Room<PlazaRoomState> | undefined;
  bumpkin_house: Room<PlazaRoomState> | undefined;
  portal_example: Room<PlazaRoomState> | undefined;
  infernos: Room<PlazaRoomState> | undefined;
  stream: Room<PlazaRoomState> | undefined;
  love_island: Room<PlazaRoomState> | undefined;
  archive_island: Room<PlazaRoomState> | undefined;
  giveaway_race: Room<PlazaRoomState> | undefined;
  giveaway_chop: Room<PlazaRoomState> | undefined;
  giveaway_jump: Room<PlazaRoomState> | undefined;
  giveaway_trivia: Room<PlazaRoomState> | undefined;
  giveaway_pop: Room<PlazaRoomState> | undefined;
  holiday_island_2026: Room<PlazaRoomState> | undefined;
};

export type SceneId = keyof Scenes;

export function getDefaultServer(): ServerId | undefined {
  return localStorage.getItem("mmo_server") as ServerId | undefined;
}

export function saveDefaultServer(serverId: ServerId) {
  localStorage.setItem("mmo_server", serverId);
}

function pickServer(servers: Server[], previousServer?: ServerId) {
  // Reconnecting players go back to the server they were on
  const defaultServer = previousServer ?? getDefaultServer();

  if (defaultServer) {
    const server = servers.find((server) => server.id === defaultServer);
    if (server && server.population < MAX_PLAYERS) {
      return server.id;
    }
  }

  // They don't have a default - pick the first available
  const available = servers.filter((server) => server.population < MAX_PLAYERS);

  if (available.length > 0) {
    return available[0].id;
  }

  return undefined;
}

export type ServerId =
  | "sunflorea_bliss"
  | "sunflorea_dream"
  | "sunflorea_oasis"
  | "sunflorea_brazil"
  | "sunflorea_magic"
  | "sunflorea_kale"
  | "sunflorea_flower"
  | "sunflorea_stream"
  | "sunflorea_party_games";

export type ServerName =
  | "Bliss"
  | "Dream"
  | "Oasis"
  | "Brazil"
  | "Magic"
  | "Kale"
  | "Flower"
  | "Bumpkin Bazaar";
export type ServerPurpose = "Chill & Chat" | "Trading";

export type Server = {
  name: ServerName;
  id: ServerId;
  population: number;
  purpose: ServerPurpose;
};
const SERVERS: Server[] = [
  {
    name: "Bumpkin Bazaar",
    id: "sunflorea_oasis",
    population: 0,
    purpose: "Trading",
  },
  {
    name: "Bliss",
    id: "sunflorea_bliss",
    population: 0,
    purpose: "Chill & Chat",
  },
  {
    name: "Dream",
    id: "sunflorea_dream",
    population: 0,
    purpose: "Chill & Chat",
  },
  {
    name: "Brazil",
    id: "sunflorea_brazil",
    population: 0,
    purpose: "Chill & Chat",
  },
  {
    name: "Magic",
    id: "sunflorea_magic",
    population: 0,
    purpose: "Chill & Chat",
  },
  {
    name: "Kale",
    id: "sunflorea_kale",
    population: 0,
    purpose: "Chill & Chat",
  },
  {
    name: "Flower",
    id: "sunflorea_flower",
    population: 0,
    purpose: "Chill & Chat",
  },
];

export interface MMOContext {
  username?: string;
  jwt: string;
  farmId: number;
  bumpkin: Bumpkin;
  pets?: Pets;
  client?: Client;
  faction?: FactionName;
  /** The badge beside the player's name [getPlayerBadgeKey]. */
  badge?: string;
  availableServers: Server[];
  server?: Room<PlazaRoomState> | undefined;
  serverId: ServerId;
  sceneId: SceneId;
  previousSceneId: SceneId | null;
  experience: number;
  isCommunity?: boolean;
  firstDeliveryNpc?: NPCName;
  totalDeliveries: number;
  dailyStreak: number;
  isVip: boolean;
  createdAt: number;
  islandType: IslandType;
  playerCoordinates?: Coordinates;
  /** The connection dropped and hasn't been replaced yet. */
  isDisconnected: boolean;
  /** Automatic attempts since the connection was last stable. */
  reconnectAttempts: number;
}

export type MMOState = {
  value:
    | "error"
    | "initialising"
    | "introduction"
    | "connecting"
    | "connected"
    | "kicked"
    | "reconnecting"
    | "exploring"; // Community island
  context: MMOContext;
};

export type PickServer = {
  type: "PICK_SERVER";
  serverId: ServerId;
};

export type ConnectEvent = {
  type: "CONNECT";
  url: string;
  serverId: string;
};

export type SwitchScene = {
  type: "SWITCH_SCENE";
  sceneId: SceneId;
  previousSceneId?: SceneId;
  playerCoordinates: {
    x: number;
    y: number;
  };
};

export type MMOEvent =
  | PickServer
  | { type: "CONTINUE"; username?: string }
  | { type: "DISCONNECTED"; code: number; sessionId: string }
  | { type: "RETRY" }
  | { type: "CHANGE_SERVER"; serverId: ServerId }
  | ConnectEvent
  | SwitchScene;

export type MMOInput = Partial<MMOContext> | undefined;

type InvokeInput = {
  context: MMOContext;
  event: MMOEvent;
};

type JoiningInput = InvokeInput & {
  parent: { send: (event: MMOEvent) => void };
};

/** After a drop, failed attempts are retried. A failed first join is not. */
const canRetryConnection = ({ context }: { context: MMOContext }) =>
  context.isDisconnected && context.reconnectAttempts < MAX_RECONNECT_ATTEMPTS;

/** Without a connection, a server change only picks where to reconnect. */
const changeServerOffline = {
  actions: assign<
    MMOContext,
    Extract<MMOEvent, { type: "CHANGE_SERVER" }>,
    undefined,
    MMOEvent,
    never
  >({ serverId: ({ event }) => event.serverId }),
};

/** Without a connection, a scene change only records where the player is. */
const switchSceneOffline = {
  actions: [
    assign<MMOContext, SwitchScene, undefined, MMOEvent, never>({
      sceneId: ({ event }) => event.sceneId,
      previousSceneId: ({ context, event }) =>
        event.previousSceneId ?? context.previousSceneId,
      playerCoordinates: ({ event }) => event.playerCoordinates,
    }),
    ({ event }: { event: SwitchScene }) => trackSceneChange(event.sceneId),
  ],
};

export const mmoMachine = createMachine({
  types: {} as {
    context: MMOContext;
    events: MMOEvent;
    input: MMOInput;
  },
  initial: "initialising",
  context: ({ input }) => ({
    jwt: "",
    farmId: 0,
    bumpkin: INITIAL_BUMPKIN,
    username: "",
    availableServers: SERVERS,
    serverId: "sunflorea_bliss",
    sceneId: "plaza",
    previousSceneId: null,
    experience: 0,
    isCommunity: false,
    totalDeliveries: 0,
    dailyStreak: 0,
    isVip: false,
    createdAt: 0,
    islandType: "basic",
    playerCoordinates: undefined,
    isDisconnected: false,
    reconnectAttempts: 0,
    ...input,
  }),
  states: {
    initialising: {
      always: [
        {
          target: "idle",
          guard: ({ context }) => !!context.isCommunity,
        },
        {
          target: "connecting",
        },
      ],
    },
    idle: {
      on: {
        CONNECT: "exploring",
      },
    },
    connecting: {
      invoke: {
        id: "connecting",
        src: fromPromise<any, InvokeInput>(async ({ input }) => {
          const { context, event } = input;
          // Art-mode builds only: `?crowd=N` swaps the room for a local
          // synthetic crowd (dev/fakeRoom.ts). Always undefined with an API.
          const synthetic = createSyntheticCrowdRoom(context);
          if (synthetic) {
            context.server?.leave();
            return { server: synthetic, synthetic: true };
          }

          const url = (event as any).url || CONFIG.ROOM_URL;
          if (!url) {
            return { roomId: undefined };
          }

          // In case it's a server switch - leave the current server and wipe context data for the new one
          if (context.server) {
            context.server.leave();
            context.server = undefined;
          }

          const client = new Client(url);

          const available = await listRooms(client);

          // Iterate through the available rooms and update the server population
          const servers = context.availableServers.map((server) => {
            const colyseusRoom = available?.find(
              (room) => room.name === server.id,
            );
            const population = colyseusRoom?.clients ?? 0;
            return { ...server, population };
          });

          // The stream (town hall) has its own dedicated server.
          if (context.sceneId === "stream") {
            const client = new Client(url);
            return { client, serverId: "sunflorea_stream", servers };
          }

          // Giveaway mini-games share ONE dedicated "party games" server —
          // separate from the stream/town-hall crowd, but together so everyone
          // in the event sees each other.
          if (
            context.sceneId === "giveaway_race" ||
            context.sceneId === "giveaway_chop" ||
            context.sceneId === "giveaway_jump" ||
            context.sceneId === "giveaway_trivia" ||
            context.sceneId === "giveaway_pop"
          ) {
            const client = new Client(url);
            return { client, serverId: "sunflorea_party_games", servers };
          }

          const server = pickServer(
            servers,
            context.isDisconnected ? context.serverId : undefined,
          );

          return { client, servers, serverId: server };
        }),
        input: ({ context, event }): InvokeInput => ({ context, event }),
        onDone: [
          {
            target: "joined",
            guard: ({ event }) => !!event.output.synthetic,
            actions: assign({
              server: ({ event }) => event.output.server,
            }),
          },
          {
            target: "joined",
            guard: () => !CONFIG.ROOM_URL,
          },
          // Try automatically join server
          {
            target: "joining",
            guard: ({ event }) => !!event.output.serverId,
            actions: assign({
              client: ({ event }) => event.output.client,
              availableServers: ({ event }) => event.output.servers,
              serverId: ({ event }) => event.output.serverId,
            }),
          },
          {
            target: "connected",
            actions: assign({
              client: ({ event }) => event.output.client,
              availableServers: ({ event }) => event.output.servers,
            }),
          },
        ],
        onError: [
          { target: "reconnecting", guard: canRetryConnection },
          { target: "error" },
        ],
      },
    },

    // Connect to URL and room in same call (community island)
    exploring: {
      invoke: {
        id: "exploring",
        src: fromPromise<any, InvokeInput>(async ({ input }) => {
          const { context, event } = input;
          const { url, serverId } = event as ConnectEvent;

          const client = new Client(url);

          // Join server based on what was selected
          const server = await client?.joinOrCreate<PlazaRoomState>(serverId, {
            jwt: context.jwt,
            bumpkin: context.bumpkin,
            farmId: context.farmId,
            x: SPAWNS(context.experience).plaza.default.x,
            y: SPAWNS(context.experience).plaza.default.y,
            sceneId: context.sceneId,
            experience: context.experience,
            username: context.username,
            faction: context.faction,
            badge: context.badge,
            totalDeliveries: context.totalDeliveries,
            dailyStreak: context.dailyStreak,
            isVip: context.isVip,
            createdAt: context.createdAt,
            islandType: context.islandType,
          });

          await waitForFirstState(server);

          return { server, client, serverId };
        }),
        input: ({ context, event }): InvokeInput => ({ context, event }),
        onDone: [
          {
            target: "joined",
            actions: assign({
              server: ({ event }) => event.output.server,
              client: ({ event }) => event.output.client,
              serverId: ({ event }) => event.output.serverId,
            }),
          },
        ],
        onError: {
          target: "error",
        },
      },
    },

    connected: {
      on: {
        PICK_SERVER: {
          target: "joining",
          actions: [
            assign({
              serverId: ({ event }) => event.serverId,
            }),
            ({ event }) => saveDefaultServer(event.serverId),
          ],
        },
      },
    },
    joining: {
      invoke: {
        id: "joining",
        src: fromPromise<any, JoiningInput>(async ({ input }) => {
          const { context, parent } = input;
          // The giveaway scenes draw remote players from the room state, so
          // their room keeps sending positions there
          const movement =
            context.serverId === "sunflorea_party_games"
              ? {}
              : movementJoinOptions();

          // Join server based on what was selected
          const server = await context.client?.joinOrCreate<PlazaRoomState>(
            context.serverId,
            {
              jwt: context.jwt,
              bumpkin: context.bumpkin,
              pets: context.pets,
              farmId: context.farmId,
              username: context.username,
              faction: context.faction,
              badge: context.badge,
              x: SPAWNS(context.experience).plaza.default.x,
              y: SPAWNS(context.experience).plaza.default.y,
              sceneId: context.sceneId,
              experience: context.experience,
              totalDeliveries: context.totalDeliveries,
              dailyStreak: context.dailyStreak,
              isVip: context.isVip,
              createdAt: context.createdAt,
              islandType: context.islandType,
              ...movement,
            },
          );

          if (server && movement.protocol) {
            attachMovementChannel(server);
          }

          if (server) await waitForFirstState(server);

          server?.onLeave((code) => {
            parent.send({
              type: "DISCONNECTED",
              code,
              sessionId: server.sessionId,
            });
          });

          return { server };
        }),
        input: ({ context, event, self }): JoiningInput => ({
          context,
          event,
          parent: self,
        }),
        onDone: [
          {
            target: "joined",
            actions: assign({
              server: ({ event }) => event.output.server,
              isDisconnected: false,
            }),
          },
        ],
        onError: [
          { target: "reconnecting", guard: canRetryConnection },
          { target: "error" },
        ],
      },
    },
    joined: {
      always: [
        { target: "introduction", guard: ({ context }) => !context.username },
      ],
      after: {
        [STABLE_CONNECTION_MS]: {
          actions: assign({ reconnectAttempts: 0 }),
        },
      },
      on: {
        CHANGE_SERVER: {
          target: "connecting",
          actions: [
            assign({
              serverId: ({ event }) => event.serverId,
            }),
          ],
        },
        DISCONNECTED: [
          {
            // A late close from a room we already left
            guard: ({ context, event }) =>
              event.sessionId !== context.server?.sessionId,
          },
          {
            target: "reconnecting",
            guard: ({ context, event }) =>
              shouldReconnect(event.code) &&
              context.reconnectAttempts < MAX_RECONNECT_ATTEMPTS,
            actions: assign({ isDisconnected: true }),
          },
          {
            target: "error",
            actions: assign({ isDisconnected: true }),
          },
        ],
      },
    },
    introduction: {
      on: {
        CONTINUE: {
          target: "joined",
          actions: [
            () => {
              localStorage.setItem(
                "mmo_introduction.read",
                Date.now().toString(),
              );
            },
            assign({
              username: ({ event }) => event.username,
            }),
          ],
        },
      },
    },
    kicked: {},
    reconnecting: {
      entry: assign({
        reconnectAttempts: ({ context }) => context.reconnectAttempts + 1,
      }),
      after: {
        reconnectDelay: { target: "connecting" },
      },
      on: {
        CHANGE_SERVER: changeServerOffline,
        SWITCH_SCENE: switchSceneOffline,
      },
    },
    error: {
      on: {
        RETRY: {
          target: "connecting",
          actions: assign({ reconnectAttempts: 0 }),
        },
        CHANGE_SERVER: changeServerOffline,
        SWITCH_SCENE: switchSceneOffline,
      },
    },
  },
  on: {
    SWITCH_SCENE: [
      {
        // If coming or going from stream scene, we need to reload the server.
        // Moving mid-reconnect restarts it, so it joins with the new scene.
        guard: ({ context, event }) => {
          return (
            context.isDisconnected ||
            context.sceneId === "stream" ||
            event.sceneId === "stream"
          );
        },
        actions: [
          assign({
            sceneId: ({ event }) => event.sceneId,
            previousSceneId: ({ context, event }) =>
              event.previousSceneId ?? context.previousSceneId,
            playerCoordinates: ({ event }) => event.playerCoordinates,
          }),
          ({ context, event }) =>
            context.server?.send(0, {
              sceneId: event.sceneId,
              x: event.playerCoordinates.x,
              y: event.playerCoordinates.y,
            }),
          ({ event }) => trackSceneChange(event.sceneId),
        ],
        // If going into or leaving stream scene, we need to reload the server
        target: ".connecting",
      },
      {
        actions: [
          assign({
            sceneId: ({ event }) => event.sceneId,
            previousSceneId: ({ context, event }) =>
              event.previousSceneId ?? context.previousSceneId,
            playerCoordinates: ({ event }) => event.playerCoordinates,
          }),
          ({ context, event }) =>
            context.server?.send(0, {
              sceneId: event.sceneId,
              x: event.playerCoordinates.x,
              y: event.playerCoordinates.y,
            }),
          ({ event }) => trackSceneChange(event.sceneId),
        ],
        // TODO: If going into or leaving stream scene, we need to reload the server
        target: ".joined",
      },
    ],
  },
}).provide({
  delays: {
    reconnectDelay: ({ context }) =>
      reconnectDelayMs(context.reconnectAttempts),
  },
});

export type MachineState = SnapshotFrom<typeof mmoMachine>;

export type MachineInterpreter = ActorRefFrom<typeof mmoMachine>;

/**
 * Fetch available Plaza servers
 * @returns {Promise<Server[]>} Available servers
 * @export fetchAvailableServers
 * @async
 */
export async function fetchAvailableServers(): Promise<Server[]> {
  const client = new Client(CONFIG.ROOM_URL);
  const available = await listRooms(client);

  // Iterate through the available rooms and update the server population
  return SERVERS.map((server) => {
    const colyseusRoom = available.find((room) => room.name === server.id);
    const population = colyseusRoom?.clients ?? 0;
    return { ...server, population };
  });
}

/**
 * Simple bus to send MMO events from game
 */
class MMOBus {
  private listener?: (message: any) => void;

  public send(message: any) {
    if (this.listener) {
      this.listener(message);
    }
  }

  public listen(cb: (message: any) => void) {
    this.listener = cb;
  }
}

export const mmoBus = new MMOBus();

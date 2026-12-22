import {
  ArraySchema,
  defineTypes,
  Encoder,
  MapSchema,
  Reflection,
  Schema,
} from "@colyseus/schema";
import type { Room } from "colyseus.js";
import { SceneRoster, type RosterCollection } from "./sceneRoster";
import { itemChanges, stateCallbacks } from "./stateCallbacks";

// colyseus.js itself does not load under jest (its packer ships as ES
// modules for the browser). This is its `getStateCallbacks`, line for line.
jest.mock("colyseus.js", () => ({
  getStateCallbacks: (room: { serializer?: { decoder: unknown } }) => {
    try {
      return jest
        .requireActual("@colyseus/schema")
        .getDecoderStateCallbacks(room.serializer!.decoder);
    } catch {
      return undefined;
    }
  },
}));

/**
 * The roster and the scenes' listeners against state received the way a
 * Colyseus 0.16 room receives it: a server-side state is encoded, and a
 * decoder built from the server's own description of it applies each patch.
 */

class Clothing extends Schema {
  declare hat: string;
}
defineTypes(Clothing, { hat: "string" });

class Player extends Schema {
  declare x: number;
  declare y: number;
  declare sceneId: string;
  declare username: string;
  declare clothing: Clothing;
}
defineTypes(Player, {
  x: "number",
  y: "number",
  sceneId: "string",
  username: "string",
  clothing: Clothing,
});

class Message extends Schema {
  declare text: string;
}
defineTypes(Message, { text: "string" });

class State extends Schema {
  declare players: MapSchema<Player>;
  declare messages: ArraySchema<Message>;

  constructor() {
    super();
    this.players = new MapSchema<Player>();
    this.messages = new ArraySchema<Message>();
  }
}
defineTypes(State, { players: { map: Player }, messages: [Message] });

const makePlayer = (fields: Partial<Player> & { hat?: string }) => {
  const player = new Player();
  player.x = fields.x ?? 0;
  player.y = fields.y ?? 0;
  player.sceneId = fields.sceneId ?? "plaza";
  player.username = fields.username ?? "";
  player.clothing = new Clothing();
  player.clothing.hat = fields.hat ?? "";
  return player;
};

/** A server state and the room a client would hold for it. */
const connect = () => {
  const server = new State();
  const encoder = new Encoder(server);
  const decoder = Reflection.decode<State>(Reflection.encode(encoder));

  decoder.decode(encoder.encodeAll());
  encoder.discardChanges();

  /** Send the server's changes to the client, as one patch. */
  const patch = () => {
    if (encoder.hasChanges) decoder.decode(encoder.encode());
    encoder.discardChanges();
  };

  const room = {
    state: decoder.state,
    serializer: { decoder },
  } as unknown as Room<State>;

  return { server, room, patch };
};

const rosterFor = (room: Room<State>, now = { t: 0 }) => {
  const $ = stateCallbacks(room);
  return new SceneRoster<Player>({
    collection: $(room.state).players as RosterCollection<Player>,
    changes: itemChanges($),
    sceneId: "plaza",
    localKey: "me",
    now: () => now.t,
    nested: (player) => player.clothing,
  });
};

const keys = (entries: { key: string }[]) => entries.map((entry) => entry.key);

describe("stateCallbacks with a received room state", () => {
  it("lists players already in the room, and those who join later", () => {
    const { server, room, patch } = connect();
    server.players.set("a", makePlayer({ x: 1 }));
    server.players.set("b", makePlayer({ sceneId: "beach" }));
    patch();

    const roster = rosterFor(room);
    expect(keys(roster.drain().added)).toEqual(["a"]);

    server.players.set("c", makePlayer({ x: 3 }));
    patch();

    expect(keys(roster.drain().added)).toEqual(["c"]);
  });

  it("hears a player move, and a player change", () => {
    const { server, room, patch } = connect();
    server.players.set("a", makePlayer({ x: 1, y: 1 }));
    patch();
    const now = { t: 0 };
    const roster = rosterFor(room, now);
    roster.drain();

    now.t = 100;
    server.players.get("a")!.x = 50;
    patch();

    const moved = roster.drain();
    expect(keys(moved.changed)).toEqual(["a"]);
    expect(moved.changed[0].snapshots.at(-1)).toEqual({ t: 100, x: 50, y: 1 });

    server.players.get("a")!.username = "bob";
    patch();

    const renamed = roster.drain();
    expect(keys(renamed.changed)).toEqual(["a"]);
    expect(renamed.changed[0].item.username).toBe("bob");
    expect(roster.drain().changed).toEqual([]);
  });

  it("hears clothing change, and clothing that was replaced", () => {
    const { server, room, patch } = connect();
    server.players.set("a", makePlayer({ hat: "Straw Hat" }));
    patch();
    const roster = rosterFor(room);
    roster.drain();

    server.players.get("a")!.clothing.hat = "Crown";
    patch();
    expect(keys(roster.drain().changed)).toEqual(["a"]);

    const replacement = new Clothing();
    replacement.hat = "Pumpkin Hat";
    server.players.get("a")!.clothing = replacement;
    patch();
    const replaced = roster.drain();
    expect(keys(replaced.changed)).toEqual(["a"]);
    expect(replaced.changed[0].item.clothing.hat).toBe("Pumpkin Hat");

    // The roster follows the new clothing object
    replacement.hat = "Chef Hat";
    patch();
    const changedAgain = roster.drain();
    expect(keys(changedAgain.changed)).toEqual(["a"]);
    expect(changedAgain.changed[0].item.clothing.hat).toBe("Chef Hat");
  });

  it("hears a player leave the scene and leave the room", () => {
    const { server, room, patch } = connect();
    server.players.set("a", makePlayer({}));
    server.players.set("b", makePlayer({}));
    patch();
    const roster = rosterFor(room);
    roster.drain();

    server.players.get("a")!.sceneId = "beach";
    server.players.delete("b");
    patch();

    expect(roster.drain().removed.sort()).toEqual(["a", "b"]);
    expect(roster.entries.size).toBe(0);
  });

  it("reports the local player's changes without listing them", () => {
    const { server, room, patch } = connect();
    server.players.set("me", makePlayer({}));
    patch();
    const roster = rosterFor(room);
    roster.drain();

    server.players.get("me")!.username = "me";
    patch();

    const drained = roster.drain();
    expect(drained.localChanged).toBe(true);
    expect(drained.added).toEqual([]);
  });

  it("stops listening once disposed", () => {
    const { server, room, patch } = connect();
    server.players.set("a", makePlayer({}));
    patch();
    const roster = rosterFor(room);
    roster.drain();
    roster.dispose();

    server.players.get("a")!.x = 9;
    server.players.set("b", makePlayer({}));
    patch();

    const drained = roster.drain();
    expect(drained.added).toEqual([]);
    expect(drained.changed).toEqual([]);
  });

  it("announces each new message once, and stops when detached", () => {
    const { server, room, patch } = connect();
    const say = (text: string) => {
      const message = new Message();
      message.text = text;
      server.messages.push(message);
    };
    say("before");
    patch();

    const heard: string[] = [];
    const $ = stateCallbacks(room);
    const stop = $(room.state).messages.onAdd((message) => {
      heard.push(message.text);
    });
    // Messages already in the room are replayed, as before
    expect(heard).toEqual(["before"]);

    say("one");
    say("two");
    patch();
    // The room trims its oldest message as a new one arrives
    say("three");
    server.messages.splice(0, 1);
    patch();
    expect(heard).toEqual(["before", "one", "two", "three"]);

    stop();
    say("four");
    patch();
    expect(heard).toEqual(["before", "one", "two", "three"]);
  });
});

describe("stateCallbacks with a room that has no decoder", () => {
  it("hands the room's own objects back, listeners and all", () => {
    const players = { onAdd: jest.fn(), onRemove: jest.fn() };
    const room = { state: { players } } as unknown as Room<{
      players: typeof players;
    }>;

    const $ = stateCallbacks(room);

    expect($(room.state)).toBe(room.state);
  });

  it("listens to an item's own onChange, and polls one without it", () => {
    const room = { state: {} } as unknown as Room<object>;
    const changes = itemChanges(stateCallbacks(room));
    const detach = jest.fn();
    const item = { onChange: jest.fn(() => detach) };
    const listener = jest.fn();

    expect(changes(item, listener)).toBe(detach);
    expect(item.onChange).toHaveBeenCalledWith(listener);
    expect(changes({ x: 1 }, listener)).toBeUndefined();
    expect(changes(undefined, listener)).toBeUndefined();
  });
});

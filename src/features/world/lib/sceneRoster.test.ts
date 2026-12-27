import { describe, expect, it } from "vite-plus/test";
import { SceneRoster } from "./sceneRoster";

type Listener = () => void;

/** A received item: plain fields plus an `onChange` like a schema instance. */
class Item {
  private listeners = new Set<Listener>();
  constructor(
    public x: number,
    public y: number,
    public sceneId: string,
    public username = "",
    public clothing: Item | undefined = undefined,
  ) {}
  onChange(listener: Listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
  set(fields: Partial<Item>) {
    Object.assign(this, fields);
    this.listeners.forEach((listener) => listener());
  }
  get listenerCount() {
    return this.listeners.size;
  }
}

type ItemListener<T> = (item: T, key: string) => void;

/** A received map: onAdd (with the existing items) and onRemove. */
class Collection<T> {
  items = new Map<string, T>();
  private adds = new Set<ItemListener<T>>();
  private removes = new Set<ItemListener<T>>();
  set(key: string, item: T) {
    this.items.set(key, item);
    this.adds.forEach((listener) => listener(item, key));
  }
  delete(key: string) {
    const item = this.items.get(key);
    this.items.delete(key);
    if (item) this.removes.forEach((listener) => listener(item, key));
  }
  onAdd(listener: ItemListener<T>, triggerAll = true) {
    this.adds.add(listener);
    if (triggerAll) this.items.forEach((item, key) => listener(item, key));
    return () => this.adds.delete(listener);
  }
  onRemove(listener: ItemListener<T>) {
    this.removes.add(listener);
    return () => this.removes.delete(listener);
  }
  get listenerCount() {
    return this.adds.size + this.removes.size;
  }
}

const setup = (now = { t: 0 }) => {
  const players = new Collection<Item>();
  const roster = new SceneRoster<Item>({
    collection: players,
    sceneId: "plaza",
    localKey: "me",
    now: () => now.t,
    nested: (item) => item.clothing,
  });
  return { players, roster, now };
};

const keys = (entries: { key: string }[]) => entries.map((entry) => entry.key);

describe("SceneRoster", () => {
  it("adds players already in this scene when it attaches", () => {
    const players = new Collection<Item>();
    players.set("a", new Item(1, 2, "plaza"));
    players.set("b", new Item(1, 2, "beach"));

    const roster = new SceneRoster<Item>({
      collection: players,
      sceneId: "plaza",
      localKey: "me",
      now: () => 0,
    });

    expect(keys(roster.drain().added)).toEqual(["a"]);
    expect([...roster.entries.keys()]).toEqual(["a"]);
  });

  it("never lists the local player", () => {
    const { players, roster } = setup();
    players.set("me", new Item(1, 2, "plaza"));

    expect(roster.drain().added).toEqual([]);
    expect(roster.entries.size).toBe(0);
  });

  it("reports a change to the local player", () => {
    const { players, roster } = setup();
    const me = new Item(1, 2, "plaza");
    players.set("me", me);
    roster.drain();

    me.set({ username: "bob" });

    expect(roster.drain().localChanged).toBe(true);
    expect(roster.drain().localChanged).toBe(false);
  });

  it("adds a player who arrives in this scene, once", () => {
    const { players, roster } = setup();
    players.set("a", new Item(1, 2, "plaza"));

    const first = roster.drain();
    expect(keys(first.added)).toEqual(["a"]);
    expect(roster.drain().added).toEqual([]);
  });

  it("removes a player who leaves the room", () => {
    const { players, roster } = setup();
    players.set("a", new Item(1, 2, "plaza"));
    roster.drain();

    players.delete("a");

    expect(roster.drain().removed).toEqual(["a"]);
    expect(roster.entries.size).toBe(0);
  });

  it("removes a player who walks into another scene and re-adds them when they return", () => {
    const { players, roster } = setup();
    const a = new Item(1, 2, "plaza");
    players.set("a", a);
    roster.drain();

    a.set({ sceneId: "beach" });
    expect(roster.drain().removed).toEqual(["a"]);

    a.set({ sceneId: "plaza" });
    expect(keys(roster.drain().added)).toEqual(["a"]);
  });

  it("adds a player from another scene when they walk in", () => {
    const { players, roster } = setup();
    const a = new Item(1, 2, "beach");
    players.set("a", a);
    expect(roster.drain().added).toEqual([]);

    a.set({ sceneId: "plaza" });
    expect(keys(roster.drain().added)).toEqual(["a"]);
  });

  it("reports nothing for a player who came and went between drains", () => {
    const { players, roster } = setup();
    players.set("a", new Item(1, 2, "plaza"));
    players.delete("a");

    const drained = roster.drain();
    expect(drained.added).toEqual([]);
    expect(drained.removed).toEqual([]);
  });

  it("removes then re-adds a player replaced under the same key", () => {
    const { players, roster } = setup();
    players.set("a", new Item(1, 2, "plaza"));
    roster.drain();

    players.delete("a");
    players.set("a", new Item(5, 5, "plaza"));

    const drained = roster.drain();
    expect(drained.removed).toEqual(["a"]);
    expect(keys(drained.added)).toEqual(["a"]);
    expect(roster.entries.get("a")?.item.x).toBe(5);
  });

  it("records a timed snapshot when a player moves", () => {
    const { players, roster, now } = setup();
    const a = new Item(1, 2, "plaza");
    now.t = 10;
    players.set("a", a);

    now.t = 110;
    a.set({ x: 6 });
    now.t = 210;
    a.set({ username: "same place" });

    expect(roster.entries.get("a")?.snapshots).toEqual([
      { t: 10, x: 1, y: 2 },
      { t: 110, x: 6, y: 2 },
    ]);
  });

  it("lists players whose other fields changed", () => {
    const { players, roster } = setup();
    const a = new Item(1, 2, "plaza");
    players.set("a", a);
    roster.drain();

    a.set({ username: "alice" });

    expect(keys(roster.drain().changed)).toEqual(["a"]);
    expect(roster.drain().changed).toEqual([]);
  });

  it("does not list a new player as changed", () => {
    const { players, roster } = setup();
    const a = new Item(1, 2, "plaza");
    players.set("a", a);
    a.set({ username: "alice" });

    const drained = roster.drain();
    expect(keys(drained.added)).toEqual(["a"]);
    expect(drained.changed).toEqual([]);
  });

  it("hears changes inside a nested field, and follows it when replaced", () => {
    const { players, roster } = setup();
    const shirt = new Item(0, 0, "");
    const a = new Item(1, 2, "plaza", "", shirt);
    players.set("a", a);
    roster.drain();

    shirt.set({ username: "red shirt" });
    expect(keys(roster.drain().changed)).toEqual(["a"]);

    const newShirt = new Item(0, 0, "");
    a.set({ clothing: newShirt });
    roster.drain();
    expect(shirt.listenerCount).toBe(0);

    newShirt.set({ username: "blue shirt" });
    expect(keys(roster.drain().changed)).toEqual(["a"]);
  });

  it("can re-add a player whose drawing was lost", () => {
    const { players, roster } = setup();
    players.set("a", new Item(1, 2, "plaza"));
    roster.drain();

    roster.readd("a");
    expect(keys(roster.drain().added)).toEqual(["a"]);
  });

  it("polls items that cannot report changes", () => {
    const players = new Collection<{ x: number; y: number; sceneId: string }>();
    let t = 0;
    const roster = new SceneRoster({
      collection: players,
      sceneId: "plaza",
      localKey: "me",
      now: () => t,
    });
    const plain = { x: 1, y: 1, sceneId: "plaza" };
    players.set("a", plain);
    roster.drain();

    t = 100;
    plain.x = 9;
    roster.drain();
    expect(roster.entries.get("a")?.snapshots.at(-1)).toEqual({
      t: 100,
      x: 9,
      y: 1,
    });

    plain.sceneId = "beach";
    expect(roster.drain().removed).toEqual(["a"]);
  });

  it("lets go of every listener when disposed", () => {
    const { players, roster } = setup();
    const a = new Item(1, 2, "plaza");
    players.set("a", a);
    roster.dispose();

    expect(players.listenerCount).toBe(0);
    expect(a.listenerCount).toBe(0);
  });
});

describe("SceneRoster with external positions", () => {
  const setupExternal = () => {
    const now = { t: 0 };
    const players = new Collection<Item>();
    const positions = new Map<string, { x: number; y: number }>();
    const external = {
      active: true,
      positionOf: (key: string) => positions.get(key),
    };
    const roster = new SceneRoster<Item>({
      collection: players,
      sceneId: "plaza",
      localKey: "me",
      now: () => now.t,
      external: () => (external.active ? external : undefined),
    });
    return { players, roster, now, positions, external };
  };

  it("starts a player at their external position when it has one", () => {
    const { players, roster, positions } = setupExternal();
    positions.set("a", { x: 40, y: 50 });
    players.set("a", new Item(1, 2, "plaza"));
    players.set("b", new Item(3, 4, "plaza"));

    expect(roster.entries.get("a")?.snapshots).toEqual([
      { t: 0, x: 40, y: 50 },
    ]);
    // None yet: the state's position
    expect(roster.entries.get("b")?.snapshots).toEqual([{ t: 0, x: 3, y: 4 }]);
  });

  it("ignores the state's x/y while external positions are on", () => {
    const { players, roster, now } = setupExternal();
    const a = new Item(1, 2, "plaza");
    players.set("a", a);
    roster.drain();

    now.t = 100;
    a.set({ x: 9, y: 9, username: "bob" });

    expect(roster.entries.get("a")?.snapshots).toHaveLength(1);
    // Still reported as changed (the username)
    expect(keys(roster.drain().changed)).toEqual(["a"]);
  });

  it("takes moves from move()", () => {
    const { players, roster, now } = setupExternal();
    players.set("a", new Item(1, 2, "plaza"));
    roster.drain();

    now.t = 100;
    roster.move("a", 5, 6);
    now.t = 200;
    roster.move("a", 5, 6); // same spot: no new snapshot
    roster.move("nobody", 1, 1);
    roster.move("me", 1, 1);

    // No external start, so the first move replaces the state's x/y
    expect(roster.entries.get("a")?.snapshots).toEqual([
      { t: 100, x: 5, y: 6 },
    ]);
    expect(roster.entries.has("nobody")).toBe(false);
  });

  it("tells track about every player in the scene, even while external positions are off", () => {
    const now = { t: 0 };
    const players = new Collection<Item>();
    const tracked: string[] = [];
    const roster = new SceneRoster<Item>({
      collection: players,
      sceneId: "plaza",
      localKey: "me",
      now: () => now.t,
      external: () => undefined,
      track: (key) => tracked.push(key),
    });
    const a = new Item(1, 2, "plaza");
    players.set("a", a);
    players.set("b", new Item(3, 4, "beach"));
    players.set("me", new Item(5, 6, "plaza"));
    a.set({ x: 2 });

    // On joining the scene and on each later change; never other scenes or
    // the local player
    expect(tracked).toEqual(["a", "a"]);
    expect(roster.entries.has("a")).toBe(true);
  });

  it("snaps to the first external move when it had no external start", () => {
    const { players, roster, now } = setupExternal();
    players.set("a", new Item(1, 2, "plaza"));

    now.t = 100;
    roster.move("a", 50, 60);
    now.t = 200;
    roster.move("a", 51, 60);

    // No glide from the state's stale x/y: the first move replaces it
    expect(roster.entries.get("a")?.snapshots).toEqual([
      { t: 100, x: 50, y: 60 },
      { t: 200, x: 51, y: 60 },
    ]);
  });

  it("forgets everyone still listed when the roster is disposed", () => {
    const players = new Collection<Item>();
    const forgotten: string[] = [];
    const roster = new SceneRoster<Item>({
      collection: players,
      sceneId: "plaza",
      localKey: "me",
      now: () => 0,
      forget: (key) => forgotten.push(key),
    });
    players.set("a", new Item(1, 2, "plaza"));
    players.set("b", new Item(3, 4, "beach"));

    // Leaving the scene: positions from this visit are stale by the next
    roster.dispose();
    expect(forgotten).toEqual(["a"]);
  });

  it("calls forget when a player leaves the scene or the room", () => {
    const now = { t: 0 };
    const players = new Collection<Item>();
    const forgotten: string[] = [];
    new SceneRoster<Item>({
      collection: players,
      sceneId: "plaza",
      localKey: "me",
      now: () => now.t,
      forget: (key) => forgotten.push(key),
    });
    const a = new Item(1, 2, "plaza");
    players.set("a", a);
    players.set("b", new Item(3, 4, "plaza"));
    a.set({ sceneId: "beach" });
    players.delete("b");

    expect(forgotten).toEqual(["a", "b"]);
  });

  it("goes back to the state's x/y when external positions are off", () => {
    const { players, roster, now, external } = setupExternal();
    const a = new Item(1, 2, "plaza");
    players.set("a", a);
    external.active = false;

    now.t = 100;
    a.set({ x: 7, y: 8 });
    expect(roster.entries.get("a")?.snapshots).toHaveLength(2);
  });
});

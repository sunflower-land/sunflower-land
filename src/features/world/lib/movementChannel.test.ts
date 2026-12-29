import { describe, expect, it } from "vite-plus/test";
import { encodeMovementFrame } from "./movementFrame";
import { followOwner, MovementChannel } from "./movementChannel";

const frame = (...entries: [number, number, number][]) =>
  encodeMovementFrame(entries.map(([pid, x, y]) => ({ pid, x, y })));

describe("followOwner", () => {
  it("puts a new pet just behind its owner", () => {
    expect(followOwner(undefined, { x: 100, y: 50 }, undefined)).toEqual({
      x: 87,
      y: 50,
    });
  });

  it("closes a fifth of the gap each time the owner moves right", () => {
    expect(
      followOwner({ x: 100, y: 50 }, { x: 110, y: 50 }, { x: 87, y: 50 }),
    ).toEqual({ x: 87 + (97 - 87) * 0.2, y: 50 });
  });

  it("follows on the other side when the owner walks left", () => {
    expect(
      followOwner({ x: 110, y: 50 }, { x: 100, y: 50 }, { x: 120, y: 50 }),
    ).toEqual({ x: 120 + (113 - 120) * 0.2, y: 50 });
  });

  it("stands further off when the owner did not move", () => {
    expect(
      followOwner({ x: 100, y: 50 }, { x: 100, y: 50 }, { x: 80, y: 50 }),
    ).toEqual({ x: 80 + (75 - 80) * 0.2, y: 50 });
  });

  it("jumps to its owner from more than 100 px away", () => {
    expect(
      followOwner({ x: 100, y: 50 }, { x: 400, y: 300 }, { x: 87, y: 50 }),
    ).toEqual({ x: 387, y: 300 });
  });
});

describe("MovementChannel", () => {
  it("is inactive until the hello or a frame arrives", () => {
    const channel = new MovementChannel();
    expect(channel.active).toBe(false);

    channel.hello({ version: 1, intervalMs: 200 });
    expect(channel.active).toBe(true);
    expect(channel.intervalMs).toBe(200);

    const other = new MovementChannel();
    other.receive(frame([1, 2, 3]));
    expect(other.active).toBe(true);
    expect(other.intervalMs).toBe(100);
  });

  it("ignores a hello for a frame version it can't read", () => {
    const channel = new MovementChannel();
    channel.hello({ version: 9, intervalMs: 200 });
    expect(channel.active).toBe(false);
  });

  it("knows the latest position of a player once it knows their pid", () => {
    const channel = new MovementChannel();
    channel.receive(frame([7, 10, 20]));
    channel.receive(frame([7, 11, 21], [8, 50, 60]));

    expect(channel.positionOf("a", { pid: 7 })).toEqual({ x: 11, y: 21 });
    expect(channel.positionOf("c", { pid: 9 })).toBeUndefined();
    expect(channel.positionOf("d", {})).toBeUndefined();
  });

  it("tells listeners about moves of players it has been asked about", () => {
    const channel = new MovementChannel();
    const moves: unknown[] = [];
    const pets: unknown[] = [];
    const off = channel.subscribe({
      player: (key, x, y) => moves.push([key, x, y]),
      pet: (key, x, y) => pets.push([key, x, y]),
    });

    channel.receive(frame([7, 10, 20]));
    expect(moves).toEqual([]);

    channel.positionOf("a", { pid: 7 });
    channel.receive(frame([7, 12, 20], [8, 1, 1]));
    expect(moves).toEqual([["a", 12, 20]]);
    // Its pet was placed behind (-3) on the first move and closes a fifth
    // of the gap to the new spot behind (-1)
    expect(pets).toHaveLength(1);
    const [key, petX, petY] = pets[0] as [string, number, number];
    expect(key).toBe("a");
    expect(petX).toBeCloseTo(-2.6);
    expect(petY).toBe(20);

    off();
    channel.receive(frame([7, 14, 20]));
    expect(moves).toHaveLength(1);
  });

  it("delivers the first frames to players registered before it was active", () => {
    const channel = new MovementChannel();
    const moves: unknown[] = [];
    channel.subscribe({ player: (key, x, y) => moves.push([key, x, y]) });

    channel.register("a", { pid: 7 });
    expect(channel.active).toBe(false);

    channel.receive(frame([7, 12, 20]));
    expect(channel.active).toBe(true);
    expect(moves).toEqual([["a", 12, 20]]);
    expect(channel.petPositionOf("a")).toBeDefined();
  });

  it("forgets a player's last position when they leave", () => {
    const channel = new MovementChannel();
    const moves: unknown[] = [];
    channel.subscribe({ player: (key, x, y) => moves.push([key, x, y]) });
    channel.register("a", { pid: 7 });
    channel.receive(frame([7, 12, 20]));

    channel.forget("a");
    expect(channel.petPositionOf("a")).toBeUndefined();
    channel.receive(frame([7, 30, 20]));
    // Unlinked: no move reported until they are registered again
    expect(moves).toEqual([["a", 12, 20]]);
    // Only frames after forgetting count
    expect(channel.positionOf("a", { pid: 7 })).toEqual({ x: 30, y: 20 });
  });

  it("derives a pet from every move of its owner", () => {
    const channel = new MovementChannel();
    channel.positionOf("a", { pid: 7 });
    channel.receive(frame([7, 100, 50]));
    expect(channel.petPositionOf("a")).toEqual({ x: 87, y: 50 });
    channel.receive(frame([7, 110, 50]));
    expect(channel.petPositionOf("a")).toEqual({ x: 89, y: 50 });
    expect(channel.petPositionOf("b")).toBeUndefined();
  });

  it("follows a pid handed to someone else", () => {
    const channel = new MovementChannel();
    const moves: unknown[] = [];
    channel.subscribe({ player: (key) => moves.push(key) });
    channel.positionOf("a", { pid: 7 });
    channel.positionOf("b", { pid: 7 });
    channel.receive(frame([7, 1, 1]));
    expect(moves).toEqual(["b"]);
  });

  it("walks the local player's pet from the moves this client sends", () => {
    const channel = new MovementChannel();
    const moves: unknown[] = [];
    const pets: unknown[] = [];
    channel.subscribe({
      player: (key, x, y) => moves.push([key, x, y]),
      pet: (key, x, y) => pets.push([key, x, y]),
    });

    channel.moveLocal("me", 100, 50);
    expect(channel.petPositionOf("me")).toEqual({ x: 87, y: 50 });
    channel.moveLocal("me", 110, 50);
    // 87 + (97 - 87) * 0.2
    expect(channel.petPositionOf("me")).toEqual({ x: 89, y: 50 });

    expect(pets).toEqual([
      ["me", 87, 50],
      ["me", 89, 50],
    ]);
    // The local player is drawn from input, not from the channel
    expect(moves).toEqual([]);
  });

  it("skips frames of another version", () => {
    const channel = new MovementChannel();
    channel.receive(Uint8Array.from([2, 7, 0, 1, 0, 1, 0]));
    expect(channel.active).toBe(false);
    expect(channel.positionOf("a", { pid: 7 })).toBeUndefined();
  });
});

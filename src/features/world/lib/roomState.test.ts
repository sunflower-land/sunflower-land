import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import type { Room } from "colyseus.js";
import type { PlazaRoomState } from "../types/Room";
import { waitForFirstState } from "./roomState";

/** A Colyseus signal: call it to listen, `invoke` to fire. */
const signal = () => {
  const listeners = new Set<(value: unknown) => void>();
  return Object.assign(
    (cb: (value: unknown) => void) => void listeners.add(cb),
    {
      remove: (cb: (value: unknown) => void) => void listeners.delete(cb),
      invoke: (value: unknown) => [...listeners].forEach((cb) => cb(value)),
      size: () => listeners.size,
    },
  );
};

/** As a 0.16 join leaves it: a state with no collections yet. */
const joinedRoom = () => {
  const state: { players?: unknown } = {};
  const fake = {
    state,
    leave: vi.fn(),
    onStateChange: signal(),
    onLeave: signal(),
  };
  return { ...fake, room: fake as unknown as Room<PlazaRoomState> };
};

describe("waitForFirstState", () => {
  afterEach(() => vi.useRealTimers());

  it("waits until the first state arrives", async () => {
    const { room, state, onStateChange, onLeave } = joinedRoom();
    let ready = false;
    const waiting = waitForFirstState(room).then(() => (ready = true));

    await Promise.resolve();
    expect(ready).toBe(false);

    state.players = new Map();
    onStateChange.invoke(state);
    await waiting;
    expect(ready).toBe(true);
    expect(onStateChange.size() + onLeave.size()).toBe(0);
  });

  it("does not wait when the state is already there", async () => {
    const { room, state } = joinedRoom();
    state.players = new Map();
    await expect(waitForFirstState(room)).resolves.toBeUndefined();
  });

  it("rejects when the room closes first", async () => {
    const { room, onLeave } = joinedRoom();
    const waiting = waitForFirstState(room);
    onLeave.invoke(1006);
    await expect(waiting).rejects.toThrow("1006");
  });

  it("leaves and rejects when no state comes", async () => {
    vi.useFakeTimers();
    const { room, leave } = joinedRoom();
    const waiting = waitForFirstState(room, 1000);
    vi.advanceTimersByTime(1000);
    await expect(waiting).rejects.toThrow("no state");
    expect(leave).toHaveBeenCalledTimes(1);
  });
});

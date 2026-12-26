import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type Mock,
} from "vite-plus/test";
import { createActor } from "xstate";
import { CONFIG } from "lib/config";
import { MAX_RECONNECT_ATTEMPTS, STABLE_CONNECTION_MS } from "./lib/reconnect";
import { mmoMachine } from "./mmoMachine";

type FakeRoom = {
  name: string;
  sessionId: string;
  state: { players: Map<string, unknown> };
  leave: Mock;
  send: Mock;
  onLeave: (cb: (code: number) => void) => void;
  drop: (code: number) => void;
};

const mockRooms: FakeRoom[] = [];
const mockListing = vi.fn();
const mockJoin = vi.fn();

vi.mock("colyseus.js", () => ({
  Client: class {
    http = { get: async () => ({ data: await mockListing() }) };
    joinOrCreate = (name: string, options: unknown) => mockJoin(name, options);
  },
}));
vi.mock("lib/moonforgeAnalytics", () => ({
  mfScreen: vi.fn(),
  mfSetScene: vi.fn(),
}));
vi.mock("./lib/movementRoom", () => ({
  attachMovementChannel: vi.fn(),
  movementJoinOptions: () => ({}),
}));
vi.mock("./dev/fakeRoom", () => ({ createSyntheticCrowdRoom: vi.fn() }));

const makeRoom = (name: string): FakeRoom => {
  const listeners: ((code: number) => void)[] = [];
  const room: FakeRoom = {
    name,
    sessionId: `session-${mockRooms.length + 1}`,
    state: { players: new Map() },
    leave: vi.fn(),
    send: vi.fn(),
    onLeave: (cb) => listeners.push(cb),
    drop: (code) => listeners.forEach((cb) => cb(code)),
  };
  mockRooms.push(room);
  return room;
};

// Longer than the longest reconnect delay (31s)
const LONGEST_DELAY_MS = 32_000;

describe("mmoMachine reconnecting", () => {
  const roomUrl = CONFIG.ROOM_URL;

  beforeEach(() => {
    vi.useFakeTimers();
    mockRooms.length = 0;
    mockListing.mockReset().mockResolvedValue([]);
    mockJoin
      .mockReset()
      .mockImplementation(async (name: string) => makeRoom(name));
    (CONFIG as { ROOM_URL: string }).ROOM_URL = "ws://test";
    localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
    (CONFIG as { ROOM_URL: string }).ROOM_URL = roomUrl as string;
  });

  const join = async () => {
    const actor = createActor(mmoMachine, { input: { username: "Adam" } });
    actor.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(actor.getSnapshot().value).toBe("joined");
    return actor;
  };

  const switchScene = {
    type: "SWITCH_SCENE" as const,
    sceneId: "beach" as const,
    playerCoordinates: { x: 1, y: 2 },
  };

  it("waits, then rejoins after the server shuts down", async () => {
    const actor = await join();

    mockRooms[0].drop(4000);
    expect(actor.getSnapshot().value).toBe("reconnecting");
    expect(mockRooms).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(LONGEST_DELAY_MS);

    expect(actor.getSnapshot().value).toBe("joined");
    expect(actor.getSnapshot().context.server).toBe(mockRooms[1]);
  });

  it("rejoins the server they were on, not the first available", async () => {
    localStorage.setItem("mmo_server", "sunflorea_flower");
    const actor = await join();
    localStorage.setItem("mmo_server", "sunflorea_kale");

    mockRooms[0].drop(1006);
    await vi.advanceTimersByTimeAsync(LONGEST_DELAY_MS);

    expect(mockRooms[1].name).toBe("sunflorea_flower");
    expect(actor.getSnapshot().value).toBe("joined");
  });

  it("goes where the player asked after a server change", async () => {
    localStorage.setItem("mmo_server", "sunflorea_flower");
    const actor = await join();

    localStorage.setItem("mmo_server", "sunflorea_kale");
    actor.send({ type: "CHANGE_SERVER", serverId: "sunflorea_kale" });
    await vi.advanceTimersByTimeAsync(0);

    expect(mockRooms[1].name).toBe("sunflorea_kale");
  });

  it("reconnects to a server picked while disconnected", async () => {
    const actor = await join();
    mockRooms[0].drop(4000);

    actor.send({ type: "CHANGE_SERVER", serverId: "sunflorea_kale" });
    await vi.advanceTimersByTimeAsync(LONGEST_DELAY_MS);

    expect(mockRooms[1].name).toBe("sunflorea_kale");
  });

  it("waits for the player when another tab took the connection", async () => {
    const actor = await join();

    mockRooms[0].drop(1005);
    await vi.advanceTimersByTimeAsync(LONGEST_DELAY_MS);
    expect(actor.getSnapshot().value).toBe("error");

    actor.send({ type: "RETRY" });
    await vi.advanceTimersByTimeAsync(0);
    expect(actor.getSnapshot().value).toBe("joined");
  });

  it("ignores a late close from a room they already left", async () => {
    const actor = await join();
    actor.send({ type: "CHANGE_SERVER", serverId: "sunflorea_kale" });
    await vi.advanceTimersByTimeAsync(0);

    mockRooms[0].drop(4000);

    expect(actor.getSnapshot().value).toBe("joined");
  });

  it("gives up after the last attempt and lets the player retry", async () => {
    const actor = await join();
    mockListing.mockRejectedValue(new Error("offline"));
    mockListing.mockClear();

    mockRooms[0].drop(1006);
    await vi.advanceTimersByTimeAsync(
      LONGEST_DELAY_MS * (MAX_RECONNECT_ATTEMPTS + 2),
    );

    expect(mockListing).toHaveBeenCalledTimes(MAX_RECONNECT_ATTEMPTS);
    expect(actor.getSnapshot().value).toBe("error");
  });

  it("keeps counting attempts when the new connection drops straight away", async () => {
    const actor = await join();

    for (let i = 0; i < MAX_RECONNECT_ATTEMPTS; i++) {
      mockRooms[mockRooms.length - 1].drop(1006);
      expect(actor.getSnapshot().value).toBe("reconnecting");
      // Reaches "joined" partway through, but is never stable for long enough
      while (actor.getSnapshot().value !== "joined") {
        await vi.advanceTimersByTimeAsync(500);
      }
    }
    mockRooms[mockRooms.length - 1].drop(1006);

    expect(actor.getSnapshot().value).toBe("error");
  });

  it("starts counting again once a connection has been stable", async () => {
    const actor = await join();
    mockRooms[0].drop(1006);
    while (actor.getSnapshot().value !== "joined") {
      await vi.advanceTimersByTimeAsync(500);
    }
    expect(actor.getSnapshot().context.reconnectAttempts).toBe(1);

    await vi.advanceTimersByTimeAsync(STABLE_CONNECTION_MS);

    expect(actor.getSnapshot().context.reconnectAttempts).toBe(0);
  });

  it("still reconnects when the player changes scene while waiting", async () => {
    const actor = await join();
    mockRooms[0].drop(4000);

    actor.send(switchScene);
    expect(actor.getSnapshot().value).toBe("reconnecting");
    expect(actor.getSnapshot().context.sceneId).toBe("beach");

    await vi.advanceTimersByTimeAsync(LONGEST_DELAY_MS);
    expect(actor.getSnapshot().value).toBe("joined");
    expect(mockJoin.mock.calls[1][1].sceneId).toBe("beach");
  });

  it("still rejoins when the player changes scene mid-reconnect", async () => {
    const actor = await join();
    let release = () => {};
    mockListing.mockReturnValueOnce(
      new Promise((resolve) => (release = () => resolve([]))),
    );
    mockRooms[0].drop(4000);
    while (actor.getSnapshot().value !== "connecting") {
      await vi.advanceTimersByTimeAsync(500);
    }

    actor.send(switchScene);
    release();
    await vi.advanceTimersByTimeAsync(0);

    expect(mockRooms).toHaveLength(2);
    expect(actor.getSnapshot().value).toBe("joined");
    expect(actor.getSnapshot().context.server).toBe(mockRooms[1]);
  });

  it("stays on the connected room when changing scene normally", async () => {
    const actor = await join();

    actor.send(switchScene);
    await vi.advanceTimersByTimeAsync(0);

    expect(actor.getSnapshot().value).toBe("joined");
    expect(mockRooms).toHaveLength(1);
  });
});

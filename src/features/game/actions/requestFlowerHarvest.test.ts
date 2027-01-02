import { openModals } from "components/ui/openModals";
import Decimal from "decimal.js-light";
import type Phaser from "phaser";
import { createGameBridge } from "features/farmEngine/bridge/GameBridge";
import { YieldEventFloats } from "features/farmEngine/components/YieldEventFloats";
import { playYieldFloat } from "features/farmEngine/components/YieldFloat";
import { harvestFlower } from "features/game/events/landExpansion/harvestFlower";
import { instaGrowFlower } from "features/game/events/landExpansion/instaGrowFlower";
import { skillUse } from "features/game/events/landExpansion/skillUsed";
import { INITIAL_FARM } from "features/game/lib/constants";
import {
  startGame,
  type MachineInterpreter,
  type MachineState,
  type PastAction,
} from "features/game/lib/gameMachine";
import { loadSession } from "features/game/actions/loadSession";
import { loadGameStateForVisit } from "features/game/actions/loadGameStateForVisit";
import { ERRORS } from "lib/errors";
import { postEffect } from "features/game/actions/effect";
import { autosave } from "features/game/actions/autosave";
import { TRANSACTION_SIGNATURES } from "features/game/types/transactions";
import { getToastChanges } from "features/game/toast/toastChanges";
import type { GameState } from "features/game/types/game";
import { produce } from "immer";
import { createActor, waitFor } from "xstate";
import { requestFlowerHarvest } from "./requestFlowerHarvest";

jest.mock("features/auth/lib/authMachine", () => ({ ART_MODE: false }));
jest.mock("lib/utils/actionSounds", () => ({ playActionSound: jest.fn() }));
jest.mock("lib/blockchain/wallet", () => ({ wallet: {} }));
jest.mock("@wagmi/core", () => ({ getConnection: () => ({}) }));
jest.mock("features/wallet/WalletProvider", () => ({}));
jest.mock("features/game/actions/buySFL", () => ({}));
jest.mock("features/game/actions/buyGems", () => ({}));
jest.mock("lib/blockchain/Deposit", () => ({}));
jest.mock("features/game/types/transactions", () => ({
  TRANSACTION_SIGNATURES: { "transaction.itemsWithdrawn": jest.fn() },
}));
jest.mock("features/game/lib/preview/previewState", () => ({}));
jest.mock("lib/onboardingAnalytics", () => ({
  onboardingAnalytics: { initialise: jest.fn(), logEvent: jest.fn() },
}));
jest.mock("features/game/actions/loadSession", () => ({
  loadSession: jest.fn(),
}));
jest.mock("features/game/actions/loadGameStateForVisit", () => ({
  loadGameStateForVisit: jest.fn(),
}));
jest.mock("features/game/actions/autosave", () => ({ autosave: jest.fn() }));
jest.mock("features/game/actions/effect", () => ({
  ...jest.requireActual("features/game/actions/effect"),
  postEffect: jest.fn(),
}));
jest.mock("features/farmEngine/components/YieldFloat", () => ({
  playYieldFloat: jest.fn(),
}));
jest.mock(
  "features/farmEngine/entities/resources/FishermanRenderer",
  () => ({}),
);
jest.mock(
  "features/farmEngine/entities/greenhouse/GreenhousePotRenderer",
  () => ({}),
);

const flowerName = "Yellow Carnation";

function prepareFarm(
  acceleration: "Obsidian" | "Petal Blessed",
  rewardedBeds: string[] = [],
  previouslyHarvested = true,
) {
  const now = Date.now() - 1000;
  const ids = acceleration === "Obsidian" ? ["1"] : ["1", "2", "3", "4", "5"];
  let game: GameState = {
    ...INITIAL_FARM,
    bumpkin: { ...INITIAL_FARM.bumpkin, skills: { "Petal Blessed": 1 } },
    farmActivity: previouslyHarvested ? { [`${flowerName} Harvested`]: 1 } : {},
    inventory: { Obsidian: new Decimal(5) },
    flowers: {
      discovered: {},
      flowerBeds: Object.fromEntries(
        ids.map((id) => [
          id,
          {
            x: Number(id) * 3,
            y: 0,
            createdAt: 0,
            flower: {
              name: flowerName,
              plantedAt: now - 1000,
              reward: rewardedBeds.includes(id)
                ? { items: [{ name: "Wood", amount: 1 }] }
                : undefined,
            },
          },
        ]),
      ),
    },
  };

  game =
    acceleration === "Obsidian"
      ? instaGrowFlower({
          state: game,
          action: { type: "flower.instaGrown", id: ids[0] },
          createdAt: now,
        })
      : skillUse({
          state: game,
          action: { type: "skill.used", skill: "Petal Blessed" },
          createdAt: now,
        });

  let actions: PastAction[] = ids.map((id) => ({
    type: "flower.planted",
    id,
    seed: "Sunpetal Seed",
    crossbreed: "Sunflower",
    createdAt: new Date(now - 1000),
  }));
  let inspect:
    | ((event: {
        type: "@xstate.snapshot";
        actorRef: MachineInterpreter;
        event: { type: "flower.harvested"; id: string };
      }) => void)
    | undefined;
  const sent = jest.fn((action: { type: "flower.harvested"; id: string }) => {
    game = harvestFlower({ state: game, action });
    inspect?.({ type: "@xstate.snapshot", actorRef: service, event: action });
  });
  let phase = "playing";
  let saveQueued = false;
  let unconfirmedFlowerBeds: ReadonlySet<string> | undefined;
  const getSnapshot = () =>
    ({
      context: { state: game, actions, saveQueued, unconfirmedFlowerBeds },
      matches: (key: string) => key === phase,
    }) as MachineState;
  const listeners = new Set<{ next: (state: MachineState) => void }>();
  const emit = () =>
    listeners.forEach((listener) => listener.next(getSnapshot()));
  const save = jest.fn(() => {
    if (phase === "autosaving") saveQueued = true;
    phase = "autosaving";
    emit();
  });
  const service = {
    getSnapshot,
    subscribe: (listener: { next: (state: MachineState) => void }) => {
      listeners.add(listener);
      listener.next(getSnapshot());
      return { unsubscribe: () => listeners.delete(listener) };
    },
    send: (
      action: { type: "SAVE" } | { type: "flower.harvested"; id: string },
    ) => (action.type === "SAVE" ? save() : sent(action)),
    on: () => ({ unsubscribe: () => {} }),
    system: {
      inspect: (listener: typeof inspect) => {
        inspect = listener;
        return {
          unsubscribe: () => {
            inspect = undefined;
          },
        };
      },
    },
  } as unknown as MachineInterpreter;

  return {
    ids,
    service,
    sent,
    save,
    read: () => game,
    remainingActions: () => actions,
    failSave: () => {
      phase = "error";
      emit();
    },
    continuePlaying: () => {
      phase = "playing";
      emit();
    },
    rejectReplay: (id: string) => {
      actions = actions.filter(
        (action) => action.type !== "flower.planted" || action.id !== id,
      );
      unconfirmedFlowerBeds = new Set([id]);
      phase = "playing";
      saveQueued = false;
      emit();
    },
    confirmPlanting: (confirmed = ids) => {
      unconfirmedFlowerBeds = undefined;
      game = produce(game, (draft) => {
        confirmed.forEach((id) => {
          const flower = draft.flowers.flowerBeds[id].flower;
          if (flower) flower.amount = 3;
        });
      });
      actions = actions.filter(
        (action) =>
          action.type !== "flower.planted" || !confirmed.includes(action.id),
      );
      phase = saveQueued ? "autosaving" : "playing";
      saveQueued = false;
      emit();
    },
  };
}

// Let save listeners and the queued confirmation callbacks settle.
const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe.each(["Phaser", "classic"] as const)(
  "%s flower harvest",
  (renderer) => {
    it.each(["Obsidian", "Petal Blessed"] as const)(
      "shows the confirmed yield after accelerating with %s",
      async (acceleration) => {
        const farm = prepareFarm(acceleration);
        const before = farm.read();
        const { bridge } = createGameBridge({ gameService: farm.service });
        const floats =
          renderer === "Phaser"
            ? new YieldEventFloats({} as Phaser.Scene, bridge)
            : undefined;
        const showCongratulations = jest.fn();
        const lifetime = new AbortController();
        const click = (id: string) =>
          requestFlowerHarvest(
            farm.service,
            id,
            showCongratulations,
            lifetime.signal,
          );
        const harvests = farm.ids.map(click);
        click(farm.ids[0]);

        expect(farm.sent).not.toHaveBeenCalled();

        farm.confirmPlanting();
        await Promise.all(harvests);
        await settle();

        // The first bed's extra request while saving must collect it only once.
        expect(farm.sent).toHaveBeenCalledTimes(farm.ids.length);
        expect(showCongratulations).not.toHaveBeenCalled();
        const after = farm.read();
        expect(after.inventory[flowerName]?.toNumber()).toBe(
          farm.ids.length * 3,
        );
        if (renderer === "Phaser") {
          expect(
            jest
              .mocked(playYieldFloat)
              .mock.calls.map(([, options]) => options.amount),
          ).toEqual(farm.ids.map(() => 3));
        } else {
          expect(
            getToastChanges(
              { inventory: before.inventory },
              { inventory: after.inventory },
            ),
          ).toEqual([
            { item: flowerName, difference: new Decimal(farm.ids.length * 3) },
          ]);
        }

        floats?.destroy();
        bridge.dispose();
      },
    );
  },
);

it("collects a previously saved flower immediately", async () => {
  const farm = prepareFarm("Obsidian");
  farm.confirmPlanting();
  await requestFlowerHarvest(
    farm.service,
    "1",
    jest.fn(),
    new AbortController().signal,
  );

  expect(farm.save).not.toHaveBeenCalled();
  expect(farm.read().inventory[flowerName]?.toNumber()).toBe(3);
});

it("harvests after the selected planting is saved while other actions are still pending", async () => {
  const farm = prepareFarm("Petal Blessed");
  farm.save();
  const harvest = requestFlowerHarvest(
    farm.service,
    "1",
    jest.fn(),
    new AbortController().signal,
  );
  expect(farm.service.getSnapshot().context.saveQueued).toBe(true);

  farm.confirmPlanting(["2"]);
  await settle();
  expect(farm.sent).not.toHaveBeenCalled();
  expect(farm.service.getSnapshot().matches("autosaving")).toBe(true);

  farm.confirmPlanting(["1"]);
  await harvest;
  expect(farm.sent).toHaveBeenCalledWith({ type: "flower.harvested", id: "1" });
  expect(farm.remainingActions()).toHaveLength(3);
  expect(farm.save).toHaveBeenCalledTimes(2);
});

it("starts a save after Continue even if a failed save left a queued flag", async () => {
  const farm = prepareFarm("Obsidian");
  farm.save();
  farm.save();
  farm.failSave();
  farm.continuePlaying();
  expect(farm.service.getSnapshot().context.saveQueued).toBe(true);

  const harvest = requestFlowerHarvest(
    farm.service,
    "1",
    jest.fn(),
    new AbortController().signal,
  );
  const saveCalls = farm.save.mock.calls.length;
  const prematureHarvest = farm.sent.mock.calls.length;
  farm.confirmPlanting();
  await harvest;

  expect(saveCalls).toBe(3);
  expect(prematureHarvest).toBe(0);
  expect(farm.read().inventory[flowerName]?.toNumber()).toBe(3);
});

it("waits for a usable saved farm before harvesting a retired planting", async () => {
  const farm = prepareFarm("Petal Blessed");
  const signal = new AbortController().signal;
  const harvest = requestFlowerHarvest(farm.service, "1", jest.fn(), signal);
  farm.rejectReplay("1");
  await harvest;
  expect(farm.sent).not.toHaveBeenCalled();

  const retry = requestFlowerHarvest(farm.service, "1", jest.fn(), signal);
  expect(farm.sent).not.toHaveBeenCalled();
  farm.confirmPlanting(["1"]);
  await retry;
  expect(farm.read().inventory[flowerName]?.toNumber()).toBe(3);
});

it("drops the pending harvest on a save error so another tap can retry", async () => {
  const farm = prepareFarm("Obsidian");
  const lifetime = new AbortController();
  const harvest = requestFlowerHarvest(
    farm.service,
    "1",
    jest.fn(),
    lifetime.signal,
  );
  farm.failSave();
  await harvest;
  expect(farm.sent).not.toHaveBeenCalled();

  farm.confirmPlanting();
  await requestFlowerHarvest(farm.service, "1", jest.fn(), lifetime.signal);
  expect(farm.sent).toHaveBeenCalledTimes(1);
});

describe("shared flower confirmation", () => {
  it("does not replace an open modal and confirms one bed at a time", async () => {
    const farm = prepareFarm("Petal Blessed", ["1", "2"]);
    const lifetime = new AbortController();
    const open = jest.fn();
    let count = 1;
    let updateCount = (_count: number) => {};
    const readCount = jest
      .spyOn(openModals, "get")
      .mockImplementation(() => count);
    const subscribe = jest
      .spyOn(openModals, "subscribe")
      .mockImplementation((listener) => {
        updateCount = listener;
        return () => {
          updateCount = () => {};
        };
      });
    const closeOtherModal = () => {
      count = 0;
      updateCount(count);
    };
    const confirmations = new Map<string, () => void>();
    const click = (id: string) =>
      void requestFlowerHarvest(
        farm.service,
        id,
        (confirm) => {
          confirmations.set(id, confirm);
          open(id);
        },
        lifetime.signal,
      );
    const confirm = (id: string) => confirmations.get(id)?.();

    try {
      click("1");
      click("2");
      click("3");
      farm.confirmPlanting();
      await settle();
      expect(open).not.toHaveBeenCalled();
      expect(farm.sent.mock.calls.map(([action]) => action.id)).toEqual(["3"]);

      closeOtherModal();
      await settle();
      expect(open.mock.calls).toEqual([["1"]]);

      click("2");
      confirm("1");
      await settle();
      expect(open.mock.calls).toEqual([["1"], ["2"]]);
      confirm("2");
      await settle();
      expect(farm.sent.mock.calls.map(([action]) => action.id)).toEqual([
        "3",
        "1",
        "2",
      ]);
    } finally {
      lifetime.abort();
      readCount.mockRestore();
      subscribe.mockRestore();
    }
  });
});

describe("authoritative farm replacement after rejected replay", () => {
  it.each(["effect", "transaction"] as const)(
    "releases the bed after a successful %s installs the server farm",
    async (operation) => {
      const farm = prepareFarm("Obsidian");
      const local = farm.read();
      farm.confirmPlanting();
      const saved = farm.read();

      const machine = startGame({ user: { rawToken: "test" } } as Parameters<
        typeof startGame
      >[0]);
      const context = createActor(machine).getSnapshot().context;
      const actor = createActor(machine, {
        snapshot: machine.resolveState({
          value: "playing",
          context: {
            ...context,
            state: local,
            actions: [],
            unconfirmedFlowerBeds: new Set(["1"]),
          },
        }),
      }).start();
      // The application exposes this actor through its wider service type.
      const gameService = actor as unknown as MachineInterpreter;

      const effect = jest.mocked(postEffect).mockResolvedValue({
        gameState: saved,
        data: {},
      });
      const transaction = jest
        .spyOn(TRANSACTION_SIGNATURES, "transaction.itemsWithdrawn")
        .mockResolvedValue({ gameState: saved });

      try {
        if (operation === "effect") {
          const changeUsername = {
            type: "username.changed" as const,
            effect: { type: "username.changed", username: "sunflower" },
            authToken: "test",
          };
          actor.send(changeUsername);
        } else {
          actor.send({
            type: "TRANSACT",
            transaction: "transaction.itemsWithdrawn",
            request: {},
          });
        }
        await waitFor(actor, (snapshot) => snapshot.context.state === saved, {
          timeout: 1500,
        });
        expect(
          actor.getSnapshot().context.unconfirmedFlowerBeds,
        ).toBeUndefined();

        if (operation === "effect") {
          expect(effect).toHaveBeenCalledWith(
            expect.objectContaining({ state: undefined }),
          );
        }
        if (operation === "transaction") {
          await requestFlowerHarvest(
            gameService,
            "1",
            jest.fn(),
            new AbortController().signal,
          );
          expect(
            actor.getSnapshot().context.state.inventory[flowerName]?.toNumber(),
          ).toBe(3);
        }
      } finally {
        actor.stop();
        transaction.mockRestore();
        effect.mockReset();
      }
    },
  );
});

describe("recovery after an unconfirmed flower planting", () => {
  function startWithUnconfirmedBed(queued = false) {
    const farm = prepareFarm("Obsidian");
    const returningPlayer = (state: GameState) =>
      produce(state, (draft) => {
        draft.tcsAcknowledged = Date.now();
        draft.createdAt = Date.UTC(2025, 0, 1);
        draft.bumpkin.experience = 1;
      });
    const local = returningPlayer(farm.read());
    const planting = [...farm.remainingActions()];
    farm.confirmPlanting();
    const saved = returningPlayer(farm.read());
    const machine = startGame({ user: { rawToken: "test" } } as Parameters<
      typeof startGame
    >[0]);
    const actor = createActor(machine, {
      snapshot: machine.resolveState({
        value: "playing",
        context: {
          ...createActor(machine).getSnapshot().context,
          state: local,
          actions: queued ? planting : [],
          unconfirmedFlowerBeds: queued ? undefined : new Set(["1"]),
        },
      }),
    }).start();
    const harvest = () =>
      requestFlowerHarvest(
        actor as unknown as MachineInterpreter,
        "1",
        jest.fn(),
        new AbortController().signal,
      );
    return { actor, local, saved, harvest };
  }

  it.each(["success", "failure"] as const)(
    "returns from a %s visit without harvesting from an unconfirmed farm",
    async (visit) => {
      const { actor, local, saved, harvest } = startWithUnconfirmedBed();
      const load = jest.mocked(loadGameStateForVisit);
      if (visit === "success") {
        load.mockResolvedValueOnce({
          visitorFarmState: saved,
          visitedFarmState: INITIAL_FARM,
          isBanned: false,
          visitorId: actor.getSnapshot().context.farmId,
          hasHelpedPlayerToday: false,
          totalHelpedToday: 0,
        });
      } else {
        load.mockRejectedValueOnce(new Error("Farm not found"));
      }

      try {
        actor.send({ type: "VISIT", landId: 123 });
        await waitFor(
          actor,
          (snapshot) =>
            snapshot.matches(
              visit === "success" ? "visiting" : "landToVisitNotFound",
            ),
          { timeout: 1500 },
        );
        actor.send({ type: "END_VISIT" });
        expect(actor.getSnapshot().context.state).toBe(
          visit === "success" ? saved : local,
        );
        if (visit === "success") {
          expect(
            actor.getSnapshot().context.unconfirmedFlowerBeds,
          ).toBeUndefined();
          await harvest();
          expect(
            actor.getSnapshot().context.state.inventory[flowerName]?.toNumber(),
          ).toBe(3);
        } else {
          expect(
            actor.getSnapshot().context.unconfirmedFlowerBeds?.has("1"),
          ).toBe(true);
          const states: unknown[] = [];
          const sub = actor.subscribe((state) => states.push(state.value));
          await harvest();
          sub.unsubscribe();
          expect(states).toContain("loading");
          expect(actor.getSnapshot().context.state).toBe(local);
        }
      } finally {
        actor.stop();
        load.mockReset();
      }
    },
  );

  it("reloads rather than harvesting from local state after a rejected transaction", async () => {
    const { actor, local, saved, harvest } = startWithUnconfirmedBed();
    const reload = jest.mocked(loadSession).mockResolvedValueOnce({
      farmId: String(actor.getSnapshot().context.farmId),
      game: saved,
      deviceTrackerId: "test",
      announcements: {},
      verified: true,
      moderation: { muted: [], kicked: [] },
      sessionId: "test",
      analyticsId: "test",
      purchases: [],
      oauthNonce: "test",
      prices: { sfl: { usd: 1, timestamp: Date.now() } },
      totalHelpedToday: 0,
    });
    const transaction = jest
      .spyOn(TRANSACTION_SIGNATURES, "transaction.itemsWithdrawn")
      .mockRejectedValueOnce(new Error(ERRORS.REJECTED_TRANSACTION));

    try {
      actor.send({
        type: "TRANSACT",
        transaction: "transaction.itemsWithdrawn",
        request: {},
      });
      await waitFor(actor, (snapshot) => snapshot.matches("playing"), {
        timeout: 1500,
      });
      expect(transaction).toHaveBeenCalledTimes(1);
      expect(actor.getSnapshot().context.actions).toHaveLength(0);
      expect(actor.getSnapshot().context.state).toBe(local);
      const states: unknown[] = [];
      const sub = actor.subscribe((state) => states.push(state.value));
      await harvest();
      sub.unsubscribe();
      expect(states).toContain("loading");
      expect(reload).toHaveBeenCalledTimes(1);
      await waitFor(actor, (snapshot) => snapshot.context.state === saved, {
        timeout: 1500,
      });
      expect(actor.getSnapshot().context.unconfirmedFlowerBeds).toBeUndefined();
      expect(
        actor.getSnapshot().context.state.inventory[flowerName]?.toNumber() ??
          0,
      ).toBe(0);
    } finally {
      actor.stop();
      reload.mockReset();
      transaction.mockRestore();
    }
  });
  it.each([
    "visit",
    "transaction",
    "effect",
    "unexpected transaction",
  ] as const)(
    "reloads a newly autosaved planting if the following %s fails",
    async (operation) => {
      const { actor, local, saved, harvest } = startWithUnconfirmedBed(true);
      const save = jest.mocked(autosave).mockResolvedValueOnce({
        farm: saved,
        verified: true,
        changeset: undefined,
        announcements: {},
      });
      const load = jest
        .mocked(loadGameStateForVisit)
        .mockRejectedValueOnce(new Error("Farm not found"));
      const transaction = jest
        .spyOn(TRANSACTION_SIGNATURES, "transaction.itemsWithdrawn")
        .mockRejectedValueOnce(
          new Error(
            operation === "transaction"
              ? ERRORS.REJECTED_TRANSACTION
              : "Server error",
          ),
        );
      const effect = jest
        .mocked(postEffect)
        .mockRejectedValueOnce(new Error("Effect error"));

      try {
        expect(
          actor.getSnapshot().context.unconfirmedFlowerBeds,
        ).toBeUndefined();
        if (operation === "visit") {
          actor.send({ type: "VISIT", landId: 123 });
          await waitFor(
            actor,
            (snapshot) => snapshot.matches("landToVisitNotFound"),
            { timeout: 1500 },
          );
          actor.send({ type: "END_VISIT" });
        } else if (operation === "effect") {
          actor.send({
            type: "username.changed",
            effect: { type: "username.changed", username: "sunflower" },
            authToken: "test",
          });
          await waitFor(
            actor,
            (snapshot) => snapshot.value === "changingUsernameFailed",
            {
              timeout: 1500,
            },
          );
          expect(effect).toHaveBeenCalledTimes(1);
          actor.send({ type: "CONTINUE" });
          expect(actor.getSnapshot().value).toBe("playing");
        } else {
          actor.send({
            type: "TRANSACT",
            transaction: "transaction.itemsWithdrawn",
            request: {},
          });
          if (operation === "unexpected transaction") {
            await waitFor(actor, (snapshot) => snapshot.matches("error"), {
              timeout: 1500,
            });
            actor.send({ type: "CONTINUE" });
          }
          await waitFor(actor, (snapshot) => snapshot.matches("playing"), {
            timeout: 1500,
          });
        }

        expect(save).toHaveBeenCalledWith(
          expect.objectContaining({
            actions: expect.arrayContaining([
              expect.objectContaining({ type: "flower.planted", id: "1" }),
            ]),
          }),
        );
        expect(actor.getSnapshot().context.actions).toHaveLength(0);
        expect(actor.getSnapshot().context.state).toBe(local);
        expect(
          actor.getSnapshot().context.unconfirmedFlowerBeds?.has("1"),
        ).toBe(true);
        const states: unknown[] = [];
        const sub = actor.subscribe((state) => states.push(state.value));
        await harvest();
        sub.unsubscribe();
        expect(states).toContain("loading");
        expect(save).toHaveBeenCalledTimes(1);
        expect(
          actor.getSnapshot().context.state.inventory[flowerName]?.toNumber() ??
            0,
        ).toBe(0);
      } finally {
        actor.stop();
        save.mockReset();
        load.mockReset();
        effect.mockReset();
        transaction.mockRestore();
      }
    },
  );
});

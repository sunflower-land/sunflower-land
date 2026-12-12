import Decimal from "decimal.js-light";
import type Phaser from "phaser";
import { createGameBridge } from "features/farmEngine/bridge/GameBridge";
import { YieldEventFloats } from "features/farmEngine/components/YieldEventFloats";
import { playYieldFloat } from "features/farmEngine/components/YieldFloat";
import { harvestFlower } from "features/game/events/landExpansion/harvestFlower";
import { instaGrowFlower } from "features/game/events/landExpansion/instaGrowFlower";
import { skillUse } from "features/game/events/landExpansion/skillUsed";
import { INITIAL_FARM } from "features/game/lib/constants";
import type {
  MachineInterpreter,
  PastAction,
} from "features/game/lib/gameMachine";
import { getToastChanges } from "features/game/toast/toastChanges";
import type { GameState } from "features/game/types/game";
import { produce } from "immer";
import { flushPendingActions } from "./layoutEffects";
import { requestFlowerHarvest } from "./requestFlowerHarvest";

jest.mock("features/auth/lib/authMachine", () => ({ ART_MODE: false }));
jest.mock("./layoutEffects", () => ({ flushPendingActions: jest.fn() }));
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
  const eventListeners = new Set<
    (event: { type: string; id: string }) => void
  >();
  const sent = jest.fn((action: { type: "flower.harvested"; id: string }) => {
    game = harvestFlower({ state: game, action });
    eventListeners.forEach((listener) => listener(action));
  });
  const service = {
    getSnapshot: () => ({
      context: { state: game, actions },
      matches: (key: string) => key === "playing",
    }),
    send: sent,
    onEvent: (listener: (event: { type: string; id: string }) => void) =>
      eventListeners.add(listener),
    off: (listener: (event: { type: string; id: string }) => void) =>
      eventListeners.delete(listener),
  } as unknown as MachineInterpreter;

  return {
    ids,
    service,
    sent,
    read: () => game,
    confirmPlanting: () => {
      game = produce(game, (draft) => {
        ids.forEach((id) => {
          const flower = draft.flowers.flowerBeds[id].flower;
          if (flower) flower.amount = 3;
        });
      });
      actions = [];
    },
  };
}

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
        let finishSave = () => {};
        const save = new Promise<void>((resolve) => {
          finishSave = resolve;
        });
        jest.mocked(flushPendingActions).mockReturnValue(save);

        const showCongratulations = jest.fn();
        const showTimeout = jest.fn();
        const click = (id: string) =>
          renderer === "Phaser"
            ? bridge.requestFlowerHarvest(id)
            : requestFlowerHarvest(
                farm.service,
                id,
                showCongratulations,
                showTimeout,
              );
        const harvests = farm.ids.map(click);
        click(farm.ids[0]);

        expect(farm.sent).not.toHaveBeenCalled();
        expect(flushPendingActions).toHaveBeenCalledTimes(1);

        farm.confirmPlanting();
        finishSave();
        await Promise.all(harvests);

        // The first bed's extra request while saving must collect it only once.
        expect(farm.sent).toHaveBeenCalledTimes(farm.ids.length);
        expect(showCongratulations).not.toHaveBeenCalled();
        expect(showTimeout).not.toHaveBeenCalled();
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
  const showCongratulations = jest.fn();

  await requestFlowerHarvest(
    farm.service,
    farm.ids[0],
    showCongratulations,
    jest.fn(),
  );

  expect(flushPendingActions).not.toHaveBeenCalled();
  expect(farm.read().inventory[flowerName]?.toNumber()).toBe(3);
});

it("queues only the beds awaiting congratulations after a shared save", async () => {
  const farm = prepareFarm("Petal Blessed", ["1", "2"]);
  const { bridge } = createGameBridge({ gameService: farm.service });
  const open = jest.fn();
  bridge.farmModal.subscribe(open);
  let finishSave = () => {};
  jest.mocked(flushPendingActions).mockReturnValue(
    new Promise<void>((resolve) => {
      finishSave = resolve;
    }),
  );

  bridge.requestFlowerHarvest("1");
  bridge.requestFlowerHarvest("2");
  bridge.requestFlowerHarvest("3");
  farm.confirmPlanting();
  finishSave();
  await Promise.resolve();

  expect(open.mock.calls).toEqual([
    [{ name: "flowerCongratulations", data: "1" }],
  ]);
  expect(farm.sent.mock.calls).toEqual([
    [{ type: "flower.harvested", id: "3" }],
  ]);

  bridge.requestFlowerHarvest("2");
  bridge.confirmFlowerHarvest("1");
  expect(open.mock.calls[1]).toEqual([
    { name: "flowerCongratulations", data: "2" },
  ]);
  bridge.confirmFlowerHarvest("1");
  bridge.confirmFlowerHarvest("2");

  expect(open).toHaveBeenCalledTimes(2);
  expect(farm.sent.mock.calls.map(([action]) => action.id)).toEqual([
    "3",
    "1",
    "2",
  ]);
  bridge.dispose();
});

it("harvests a queued bed directly if its species has since been discovered", () => {
  const farm = prepareFarm("Petal Blessed", [], false);
  farm.confirmPlanting();
  const { bridge } = createGameBridge({ gameService: farm.service });
  const open = jest.fn();
  bridge.farmModal.subscribe(open);

  bridge.requestFlowerHarvest("1");
  bridge.requestFlowerHarvest("2");
  bridge.confirmFlowerHarvest("1");

  expect(open.mock.calls).toEqual([
    [{ name: "flowerCongratulations", data: "1" }],
  ]);
  expect(farm.sent.mock.calls.map(([action]) => action.id)).toEqual(["1", "2"]);
  bridge.dispose();
});

it.each([
  ["SAVE_TIMED_OUT", true],
  ["SAVE_FAILED", false],
])(
  "routes %s through the Phaser error feedback when needed",
  async (error, opensModal) => {
    const farm = prepareFarm("Obsidian");
    const { bridge, setOpenModal } = createGameBridge({
      gameService: farm.service,
    });
    const openModal = jest.fn();
    setOpenModal(openModal);
    jest.mocked(flushPendingActions).mockRejectedValueOnce(new Error(error));

    bridge.requestFlowerHarvest("1");
    await Promise.resolve();

    expect(openModal.mock.calls).toEqual(
      opensModal ? [["FARM_SAVE_TIMEOUT"]] : [],
    );
    expect(farm.sent).not.toHaveBeenCalled();
    bridge.dispose();
  },
);

it("reports a shared save timeout once and can harvest on a later tap", async () => {
  const farm = prepareFarm("Petal Blessed");
  const showCongratulations = jest.fn();
  const showTimeout = jest.fn();
  const request = (id: string) =>
    requestFlowerHarvest(farm.service, id, showCongratulations, showTimeout);
  jest
    .mocked(flushPendingActions)
    .mockRejectedValueOnce(new Error("SAVE_TIMED_OUT"));

  await Promise.all([request("1"), request("2")]);

  expect(showTimeout).toHaveBeenCalledTimes(1);
  expect(farm.sent).not.toHaveBeenCalled();

  jest
    .mocked(flushPendingActions)
    .mockImplementationOnce(async () => farm.confirmPlanting());
  await request("1");

  expect(flushPendingActions).toHaveBeenCalledTimes(2);
  expect(farm.sent).toHaveBeenCalledWith({ type: "flower.harvested", id: "1" });
});

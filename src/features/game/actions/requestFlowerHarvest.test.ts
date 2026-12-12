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

function prepareFarm(acceleration: "Obsidian" | "Petal Blessed") {
  const now = Date.now() - 1000;
  const ids = acceleration === "Obsidian" ? ["1"] : ["1", "2", "3", "4", "5"];
  let game: GameState = {
    ...INITIAL_FARM,
    bumpkin: { ...INITIAL_FARM.bumpkin, skills: { "Petal Blessed": 1 } },
    farmActivity: { [`${flowerName} Harvested`]: 1 },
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
            flower: { name: flowerName, plantedAt: now - 1000 },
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
        const click = (id: string) =>
          renderer === "Phaser"
            ? bridge.requestFlowerHarvest(id)
            : requestFlowerHarvest(farm.service, id, showCongratulations);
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

  await requestFlowerHarvest(farm.service, farm.ids[0], showCongratulations);

  expect(flushPendingActions).not.toHaveBeenCalled();
  expect(farm.read().inventory[flowerName]?.toNumber()).toBe(3);
});

import Decimal from "decimal.js-light";
import { TEST_FARM } from "features/game/lib/constants";
import type { GameState, Inventory } from "features/game/types/game";
import type { PastAction } from "./landscapingDraft";
import { replayActions } from "./replayActions";

const farmId = 1;

const farmWith = (inventory: Inventory): GameState => ({
  ...TEST_FARM,
  inventory,
});

const sell = (crop: "Sunflower" | "Potato", amount: number): PastAction => ({
  type: "crop.sold",
  crop,
  amount,
  createdAt: new Date(),
});

const increaseHelpLimit = (): PastAction => ({
  type: "helpLimit.increased",
  createdAt: new Date(),
});

describe("replayActions", () => {
  it("applies every action on top of the saved farm", () => {
    const actions = [sell("Sunflower", 2), sell("Potato", 1)];

    const replayed = replayActions({
      farm: farmWith({
        Sunflower: new Decimal(5),
        Potato: new Decimal(5),
      }),
      actions,
      farmId,
    });

    // 5 - 2 and 5 - 1
    expect(replayed.state.inventory.Sunflower).toEqual(new Decimal(3));
    expect(replayed.state.inventory.Potato).toEqual(new Decimal(4));
    expect(replayed.actions).toEqual(actions);
  });

  it("drops an action the saved farm rejects and keeps the others", () => {
    const rejected = sell("Sunflower", 2);
    const before = sell("Potato", 1);
    const after = sell("Potato", 2);

    const replayed = replayActions({
      farm: farmWith({
        Sunflower: new Decimal(0),
        Potato: new Decimal(5),
      }),
      actions: [before, rejected, after],
      farmId,
    });

    // 5 - 1 - 2
    expect(replayed.state.inventory.Potato).toEqual(new Decimal(2));
    expect(replayed.state.inventory.Sunflower).toEqual(new Decimal(0));
    expect(replayed.actions).toEqual([before, after]);
  });

  it("returns the saved farm when every action is rejected", () => {
    const farm = farmWith({ Sunflower: new Decimal(0) });

    const replayed = replayActions({
      farm,
      actions: [sell("Sunflower", 1)],
      farmId,
    });

    expect(replayed.state).toBe(farm);
    expect(replayed.actions).toEqual([]);
  });

  describe("while visiting", () => {
    const visitorWith = (times: number) =>
      farmWith({
        Iron: new Decimal(1 * times),
        Wool: new Decimal(3 * times),
        Feather: new Decimal(3 * times),
      });

    it("applies several actions to both farms", () => {
      const farm = farmWith({});
      const actions = [increaseHelpLimit(), increaseHelpLimit()];

      const replayed = replayActions({
        farm,
        visitorState: visitorWith(3),
        actions,
        farmId,
      });

      expect(replayed.state.inventory).toEqual(farm.inventory);
      // 3 - 1 - 1
      expect(replayed.visitorState?.inventory.Iron).toEqual(new Decimal(1));
      expect(replayed.actions).toEqual(actions);
    });

    it("keeps a rejected action queued: the visitor state already has it", () => {
      const farm = farmWith({});
      const visitorState = visitorWith(0);
      const actions = [increaseHelpLimit()];

      const replayed = replayActions({ farm, visitorState, actions, farmId });

      expect(replayed.state).toBe(farm);
      expect(replayed.visitorState).toBe(visitorState);
      expect(replayed.actions).toEqual(actions);
    });
  });
});

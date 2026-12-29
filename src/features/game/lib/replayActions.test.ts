import { describe, expect, it } from "vite-plus/test";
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
      localState: farmWith({}),
      actions,
      farmId,
    });

    expect(replayed.rejected).toBe(false);
    // 5 - 2 and 5 - 1
    expect(replayed.state.inventory.Sunflower).toEqual(new Decimal(3));
    expect(replayed.state.inventory.Potato).toEqual(new Decimal(4));
    expect(replayed.actions).toEqual(actions);
  });

  it("keeps what the player sees when the saved farm rejects an action", () => {
    const rejected = sell("Sunflower", 2);
    const actions = [sell("Potato", 1), rejected, sell("Potato", 2)];
    const localState = farmWith({
      Sunflower: new Decimal(3),
      Potato: new Decimal(2),
    });

    const replayed = replayActions({
      farm: farmWith({
        Sunflower: new Decimal(0),
        Potato: new Decimal(5),
      }),
      localState,
      actions,
      farmId,
    });

    expect(replayed.rejected).toBe(true);
    expect(replayed.state).toBe(localState);
    expect(replayed.actions).toEqual(actions);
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
        localState: farm,
        visitorState: visitorWith(3),
        actions,
        farmId,
      });

      expect(replayed.state.inventory).toEqual(farm.inventory);
      // 3 - 1 - 1
      expect(replayed.visitorState?.inventory.Iron).toEqual(new Decimal(1));
      expect(replayed.actions).toEqual(actions);
    });

    it("keeps both farms and the queue when an action is rejected", () => {
      const localState = farmWith({});
      const visitorState = visitorWith(1);
      // The first applies, the second does not
      const actions = [increaseHelpLimit(), increaseHelpLimit()];

      const replayed = replayActions({
        farm: farmWith({}),
        localState,
        visitorState,
        actions,
        farmId,
      });

      expect(replayed.state).toBe(localState);
      expect(replayed.visitorState).toBe(visitorState);
      expect(replayed.actions).toEqual(actions);
    });
  });
});

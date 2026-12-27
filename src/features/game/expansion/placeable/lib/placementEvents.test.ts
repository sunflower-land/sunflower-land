import { describe, expect, it } from "vite-plus/test";
import {
  draftPlacementEvent,
  needsDraftPlacement,
  settlePlacementEvent,
  type PlacementContext,
} from "./placementEvents";

const context = (overrides: Partial<PlacementContext>): PlacementContext => ({
  coordinates: { x: 3, y: 4 },
  ...overrides,
});

describe("settlePlacementEvent", () => {
  it("buys without coordinates so Cancel keeps the purchase", () => {
    const event = settlePlacementEvent(
      context({
        action: "decoration.bought",
        placeable: { name: "Dirt Path" },
      }),
      "farm",
    );

    expect(event).toMatchObject({
      type: "decoration.bought",
      name: "Dirt Path",
      location: "farm",
    });
    expect(event).not.toHaveProperty("coordinates");
  });

  it("keeps an owned instance's own id", () => {
    const event = settlePlacementEvent(
      context({
        action: "farmHand.placed",
        placeable: { name: "FarmHand", id: "hand-1" },
      }),
      "home",
    );

    expect(event).toMatchObject({
      type: "farmHand.placed",
      id: "hand-1",
      coordinates: { x: 3, y: 4 },
    });
  });
});

describe("needsDraftPlacement", () => {
  it("follows a purchase with a draft placement at the tile", () => {
    const buying = context({
      action: "decoration.bought",
      placeable: { name: "Dirt Path" },
    });

    expect(needsDraftPlacement(buying)).toBe(true);
    expect(draftPlacementEvent(buying, "farm")).toMatchObject({
      type: "collectible.placed",
      name: "Dirt Path",
      coordinates: { x: 3, y: 4 },
      location: "farm",
    });
  });

  it("does not follow a plain placement", () => {
    expect(
      needsDraftPlacement(
        context({
          action: "collectible.placed",
          placeable: { name: "Dirt Path" },
        }),
      ),
    ).toBe(false);
  });
});

import { describe, expect, it } from "vite-plus/test";
import { NPC_DELIVERY_LEVELS } from "./delivery";

describe("NPC_DELIVERY_LEVELS", () => {
  // The server issues each order from its own copy of these levels. A higher
  // level here shows the player a real order they are told is locked.
  it("matches the levels the server issues orders at", () => {
    const levels = Object.fromEntries(
      Object.entries(NPC_DELIVERY_LEVELS).map(([npc, { level }]) => [
        npc,
        level,
      ]),
    );

    expect(levels).toEqual({
      // Coins
      peggy: 1,
      blacksmith: 1,
      betty: 2,
      corale: 7,
      tango: 13,
      "old salty": 15,
      victoria: 30,
      // FLOWER
      grimbly: 10,
      grimtooth: 12,
      grubnuk: 16,
      gambit: 25,
      gordo: 30,
      guria: 40,
      // Tickets
      "pumpkin' pete": 5,
      bert: 7,
      finley: 9,
      raven: 12,
      miranda: 15,
      finn: 16,
      pharaoh: 17,
      cornwell: 18,
      timmy: 20,
      tywin: 22,
      jester: 26,
    });
  });
});

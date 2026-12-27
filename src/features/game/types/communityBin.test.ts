import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import Decimal from "decimal.js-light";
import { TEST_FARM } from "features/game/lib/constants";
import { CONFIG } from "lib/config";
import {
  type CommunityBin,
  getBinDay,
  getClaimError,
  getCommunityBin,
  getDropError,
} from "./communityBin";
import type { GameState } from "./game";

const now = new Date("2026-12-02T12:00:00Z").getTime();
const DAY = "2026-12-02";
const ownerId = 1;
const dropperId = 2;

const owner: GameState = {
  ...TEST_FARM,
  collectibles: {
    "Community Bin": [{ id: "1", coordinates: { x: 0, y: 0 } }],
  },
};

const dropper: GameState = {
  ...TEST_FARM,
  inventory: {
    Wood: new Decimal(50),
    Stone: new Decimal(20),
    Iron: new Decimal(5),
  },
};

const empty: CommunityBin = { day: DAY, droppedBy: [], claimed: false };

const base = {
  owner,
  ownerId,
  slots: { 2: { farmId: dropperId, since: 0 } },
  dropper,
  dropperId,
  bin: empty,
  now,
};

describe("getBinDay", () => {
  it("is the UTC day", () => {
    expect(getBinDay(new Date("2026-12-02T23:59:59Z").getTime())).toBe(DAY);
    expect(getBinDay(new Date("2026-12-03T00:00:00Z").getTime())).toBe(
      "2026-12-03",
    );
  });
});

describe("getCommunityBin", () => {
  it("keeps today's bin", () => {
    const bin = { day: DAY, droppedBy: [5], claimed: true };

    expect(getCommunityBin({ bin, now })).toBe(bin);
  });

  it("empties a bin from another day", () => {
    expect(
      getCommunityBin({
        bin: { day: "2026-12-01", droppedBy: [5, 6], claimed: true },
        now,
      }),
    ).toEqual(empty);
  });
});

describe("getDropError", () => {
  it("lets a buddy drop the request", () => {
    expect(getDropError(base)).toBe(undefined);
  });

  it("stops the owner dropping into their own bin", () => {
    expect(getDropError({ ...base, dropperId: ownerId })).toBe(
      "Cannot drop into your own bin",
    );
  });

  it("requires the bin to be placed on the land", () => {
    expect(
      getDropError({ ...base, owner: { ...owner, collectibles: {} } }),
    ).toBe("Community Bin is not placed");
    expect(
      getDropError({
        ...base,
        owner: { ...owner, collectibles: { "Community Bin": [{ id: "1" }] } },
      }),
    ).toBe("Community Bin is not placed");
  });

  it("requires a buddy", () => {
    expect(getDropError({ ...base, slots: {} })).toBe("Not a buddy");
  });

  it("allows each buddy one drop per UTC day", () => {
    const bin = { ...empty, droppedBy: [dropperId] };

    expect(getDropError({ ...base, bin })).toBe("Already dropped today");
    expect(
      getDropError({
        ...base,
        bin: { ...bin, day: "2026-12-01" },
      }),
    ).toBe(undefined);
  });

  it("closes once 4 buddies have dropped", () => {
    expect(
      getDropError({ ...base, bin: { ...empty, droppedBy: [11, 12, 13, 14] } }),
    ).toBe("Bin is full");
  });

  it.each([
    ["Wood", 49],
    ["Stone", 19],
    ["Iron", 4],
  ] as const)("needs 50 Wood, 20 Stone and 5 Iron (%s)", (name, amount) => {
    expect(
      getDropError({
        ...base,
        dropper: {
          ...dropper,
          inventory: { ...dropper.inventory, [name]: new Decimal(amount) },
        },
      }),
    ).toBe(`Insufficient ${name}`);
  });

  describe("on mainnet", () => {
    const network = CONFIG.NETWORK;
    beforeEach(() => ((CONFIG as any).NETWORK = "mainnet"));
    afterEach(() => ((CONFIG as any).NETWORK = network));

    const team = { username: "adam" };
    const player = { username: "farmer" };

    it.each([
      [player, team, "Community Bin is not available"],
      [team, player, "Community Bin is not available"],
      [team, team, undefined],
    ])("is for the team only, on both farms", (mine, theirs, error) => {
      expect(
        getDropError({
          ...base,
          owner: { ...base.owner, ...theirs },
          dropper: { ...base.dropper, ...mine },
        }),
      ).toBe(error);
    });
  });
});

describe("getClaimError", () => {
  it("needs 4 different buddies today", () => {
    expect(getClaimError({ ...empty, droppedBy: [11, 12, 13] })).toBe(
      "Not enough buddies",
    );
    expect(getClaimError({ ...empty, droppedBy: [11, 12, 13, 14] })).toBe(
      undefined,
    );
  });

  it("can be claimed once a day", () => {
    expect(
      getClaimError({ day: DAY, droppedBy: [11, 12, 13, 14], claimed: true }),
    ).toBe("Already claimed");
  });
});

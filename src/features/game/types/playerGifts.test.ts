import { describe, expect, it } from "vite-plus/test";
import { TEST_FARM } from "features/game/lib/constants";
import {
  GIFT_REWARD,
  canSendGifts,
  getGiftDay,
  getMutualFollowers,
  getNextGiftAt,
  getSendGiftError,
} from "./playerGifts";

const now = new Date("2026-12-03T12:00:00Z").getTime();

describe("GIFT_REWARD", () => {
  it("is a Bronze Food Box and 200 coins", () => {
    expect(GIFT_REWARD).toEqual({
      coins: 200,
      items: { "Bronze Food Box": 1 },
    });
  });
});

describe("getGiftDay", () => {
  it("is the UTC day", () => {
    expect(getGiftDay(now)).toEqual("2026-12-03");
    expect(getGiftDay(new Date("2026-12-03T23:59:59Z").getTime())).toEqual(
      "2026-12-03",
    );
    expect(getGiftDay(new Date("2026-12-04T00:00:00Z").getTime())).toEqual(
      "2026-12-04",
    );
  });
});

describe("getNextGiftAt", () => {
  it("is the next UTC midnight", () => {
    expect(getNextGiftAt(now)).toEqual(
      new Date("2026-12-04T00:00:00Z").getTime(),
    );
  });
});

describe("getMutualFollowers", () => {
  it("keeps only the farms that follow each other", () => {
    expect(
      getMutualFollowers({ following: [2, 3, 4], followedBy: [4, 5, 2] }),
    ).toEqual([2, 4]);
  });

  it("is empty without follows", () => {
    expect(getMutualFollowers({ following: [], followedBy: [] })).toEqual([]);
  });
});

describe("getSendGiftError", () => {
  const send = {
    from: 1,
    to: 2,
    following: [2],
    followedBy: [2],
    sentToday: false,
  };

  it("lets a gift go to a mutual follower", () => {
    expect(getSendGiftError(send)).toBeUndefined();
  });

  it("stops a gift to yourself", () => {
    expect(
      getSendGiftError({ ...send, to: 1, following: [1], followedBy: [1] }),
    ).toEqual("GIFT_NOT_MUTUAL");
  });

  it("stops a gift to someone you follow who does not follow you", () => {
    expect(getSendGiftError({ ...send, followedBy: [] })).toEqual(
      "GIFT_NOT_MUTUAL",
    );
  });

  it("stops a gift to a follower you do not follow", () => {
    expect(getSendGiftError({ ...send, following: [] })).toEqual(
      "GIFT_NOT_MUTUAL",
    );
  });

  it("stops a second gift on the same day", () => {
    expect(getSendGiftError({ ...send, sentToday: true })).toEqual(
      "GIFT_ALREADY_SENT",
    );
  });
});

describe("canSendGifts", () => {
  const DAY = 24 * 60 * 60 * 1000;

  it("is for VIP players", () => {
    expect(
      canSendGifts({
        game: { ...TEST_FARM, vip: { bundles: [], expiresAt: now + DAY } },
        now,
      }),
    ).toBe(true);
  });

  it("counts the VIP trial", () => {
    expect(
      canSendGifts({
        game: {
          ...TEST_FARM,
          vip: { bundles: [], expiresAt: 0, trialStartedAt: now - DAY },
        },
        now,
      }),
    ).toBe(true);
  });

  it("is not for players without VIP", () => {
    expect(canSendGifts({ game: TEST_FARM, now })).toBe(false);
  });

  it("is not for players whose VIP has run out", () => {
    expect(
      canSendGifts({
        game: { ...TEST_FARM, vip: { bundles: [], expiresAt: now - 1 } },
        now,
      }),
    ).toBe(false);
  });
});

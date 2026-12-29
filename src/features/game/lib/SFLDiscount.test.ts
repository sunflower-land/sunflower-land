import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import Decimal from "decimal.js-light";
import { SFLDiscount } from "./SFLDiscount";
import { TEST_FARM } from "./constants";

describe("SFLDiscount", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("should return 1 when inventory does not have Dawn Breaker Banner", () => {
    // Date during Dawn Breaker Season
    const mockedDate = new Date(2023, 5, 5);
    vi.useFakeTimers();
    vi.setSystemTime(mockedDate);

    const state = {
      ...TEST_FARM,
      inventory: { "Dawn Breaker Banner": undefined },
    };
    const sfl = new Decimal(1);
    const result = SFLDiscount(state, sfl, Date.now());
    expect(result).toEqual(new Decimal(1));
  });

  it("should return 1 when inventory does not have Witches' Eve Banner", () => {
    // Date during Witches' Eve Season
    const mockedDate = new Date(2023, 8, 5);
    vi.useFakeTimers();
    vi.setSystemTime(mockedDate);

    const state = {
      ...TEST_FARM,
      inventory: { "Witches' Eve Banner": undefined },
    };
    const sfl = new Decimal(1);
    const result = SFLDiscount(state, sfl, Date.now());
    expect(result).toEqual(new Decimal(1));
  });

  it("should not apply discount using a banner from another season", () => {
    // Date during Dawn Breaker Season
    const mockedDate = new Date(2023, 5, 5);
    vi.useFakeTimers();
    vi.setSystemTime(mockedDate);

    const state = {
      ...TEST_FARM,
      inventory: { "Witches' Eve Banner": new Decimal(1) },
    };
    const sfl = new Decimal(1);
    const result = SFLDiscount(state, sfl, Date.now());
    expect(result).toEqual(new Decimal(1));
  });

  it("should return 0.5 when inventory has Lifetime Farmer Banner", () => {
    const state = {
      ...TEST_FARM,
      inventory: { "Lifetime Farmer Banner": new Decimal(1) },
    };
    const sfl = new Decimal(1);
    const result = SFLDiscount(state, sfl, Date.now());
    expect(result).toEqual(new Decimal(0.5));
  });
});

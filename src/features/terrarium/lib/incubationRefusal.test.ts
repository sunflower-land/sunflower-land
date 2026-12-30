import { describe, expect, it } from "vite-plus/test";
import {
  getPlaceRefusal,
  getStartRefusal,
  type TerrariumRoom,
} from "./incubationRefusal";

/** Level 5: 6 spaces and 2 places in the dome. */
const room = (change: Partial<TerrariumRoom> = {}): TerrariumRoom => ({
  used: 3,
  capacity: 6,
  incubating: 0,
  incubatorSlots: 2,
  ...change,
});

describe("getStartRefusal", () => {
  it("lets an Egg start while there is a space and a place in the dome", () => {
    expect(getStartRefusal(room())).toBe(undefined);
    expect(getStartRefusal(room({ used: 5, incubating: 1 }))).toBe(undefined);
  });

  it("refuses when every space is used, with a place still open", () => {
    expect(getStartRefusal(room({ used: 6, incubating: 1 }))).toBe("full");
  });

  it("refuses when every place in the dome has an Egg", () => {
    expect(getStartRefusal(room({ used: 5, incubating: 2 }))).toBe("domeBusy");
  });

  it("gives the lack of spaces first, as waiting does not fix it", () => {
    expect(getStartRefusal(room({ used: 6, incubating: 2 }))).toBe("full");
  });
});

describe("getPlaceRefusal", () => {
  it("lets an Egg into an open, empty place", () => {
    expect(getPlaceRefusal(0, room())).toBe(undefined);
    expect(getPlaceRefusal(1, room())).toBe(undefined);
    expect(getPlaceRefusal(1, room({ used: 4, incubating: 1 }))).toBe(
      undefined,
    );
  });

  it("refuses a place the level has not opened, whatever else is wrong", () => {
    const levelOne = { capacity: 2, incubatorSlots: 1 };
    expect(getPlaceRefusal(1, room({ ...levelOne, used: 1 }))).toBe("locked");
    expect(
      getPlaceRefusal(1, room({ ...levelOne, used: 2, incubating: 1 })),
    ).toBe("locked");
  });

  it("refuses a place with an Egg in it while the other is empty", () => {
    expect(getPlaceRefusal(0, room({ used: 4, incubating: 1 }))).toBe("taken");
  });

  it("refuses any place when an Egg cannot start at all", () => {
    expect(getPlaceRefusal(1, room({ used: 6, incubating: 1 }))).toBe("full");
    expect(getPlaceRefusal(0, room({ used: 5, incubating: 2 }))).toBe(
      "domeBusy",
    );
  });
});

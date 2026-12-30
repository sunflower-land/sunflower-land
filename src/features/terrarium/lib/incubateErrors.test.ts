import { describe, expect, it } from "vite-plus/test";
import { getIncubateAnswer } from "./incubateErrors";

/** The game machine, as far as the answer is read from it. */
const machine = (value: string, errorCode?: string) => ({
  matches: (state: string) => state === value,
  context: { errorCode },
});

describe("getIncubateAnswer", () => {
  it("has no answer while the call is still running", () => {
    expect(getIncubateAnswer(machine("incubatingDragonling"))).toBe(undefined);
  });

  it("is started, and waits to be acknowledged, on success", () => {
    expect(getIncubateAnswer(machine("incubatingDragonlingSuccess"))).toEqual({
      type: "started",
      acknowledge: true,
    });
  });

  it("is started with nothing to acknowledge when the game has moved on by itself", () => {
    expect(getIncubateAnswer(machine("notifying"))).toEqual({
      type: "started",
      acknowledge: false,
    });
    expect(getIncubateAnswer(machine("playing"))).toEqual({
      type: "started",
      acknowledge: false,
    });
  });

  it.each([
    ["TERRARIUM_NOT_PLACED", "terrarium.incubate.notPlaced"],
    ["TERRARIUM_NOT_READY", "terrarium.incubate.notReady"],
    ["DRAGON_EGG_NOT_FOUND", "terrarium.incubate.eggNotFound"],
    ["NOT_ENOUGH_ITEMS", "terrarium.incubate.missing"],
    ["NOT_ENOUGH_COINS", "terrarium.incubate.missing"],
    ["TERRARIUM_FULL", "terrarium.incubate.full"],
    ["INCUBATORS_FULL", "terrarium.incubate.domeBusy"],
  ])("shows its own line for %s", (errorCode, label) => {
    expect(
      getIncubateAnswer(machine("incubatingDragonlingFailed", errorCode)),
    ).toEqual({ type: "refused", label });
  });

  it.each([
    "SESSION_EXPIRED",
    "MULTIPLE_DEVICES_OPEN",
    "EFFECT_SERVER_ERROR",
    "toString",
    undefined,
  ])("leaves %s to the game's own error screen", (errorCode) => {
    expect(
      getIncubateAnswer(machine("incubatingDragonlingFailed", errorCode)),
    ).toEqual({ type: "failed" });
  });
});

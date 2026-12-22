import { getFlowerWithdrawStatus } from "./flowerWithdrawStatus";

describe("getFlowerWithdrawStatus", () => {
  const availableAt = BigInt(1_800_000_000);
  const readyAt = 1_800_000_000_000;

  it("is loading until the ready time has been read", () => {
    expect(getFlowerWithdrawStatus({ isLoading: true, now: 0 })).toEqual({
      status: "loading",
    });
  });

  it("is in cooldown until the ready time", () => {
    expect(
      getFlowerWithdrawStatus({
        availableAt,
        isLoading: false,
        now: readyAt - 1,
      }),
    ).toEqual({ status: "cooldown", readyAt });
  });

  it("is ready from the ready time", () => {
    expect(
      getFlowerWithdrawStatus({ availableAt, isLoading: false, now: readyAt }),
    ).toEqual({ status: "ready" });
  });

  it("is unknown when the contract has no cooldown or the read failed", () => {
    expect(getFlowerWithdrawStatus({ isLoading: false, now: 0 })).toEqual({
      status: "unknown",
    });
  });

  it("is unknown when the withdrawal is not on the contract", () => {
    expect(
      getFlowerWithdrawStatus({
        availableAt: BigInt(0),
        isLoading: false,
        now: readyAt,
      }),
    ).toEqual({ status: "unknown" });
  });
});

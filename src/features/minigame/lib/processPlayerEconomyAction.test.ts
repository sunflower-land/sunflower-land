import { describe, expect, it } from "vite-plus/test";
import {
  emptyPlayerEconomyState,
  processPlayerEconomyAction,
} from "./processPlayerEconomyAction";
import type { PlayerEconomyConfig } from "./types";

describe("processPlayerEconomyAction cooldown", () => {
  const t0 = Date.UTC(2025, 2, 26, 12, 0, 0);

  const CONFIG: PlayerEconomyConfig = {
    actions: {
      RUN: { mint: { Coin: { amount: 5 } } },
    },
  };

  it("rejects the same action again within 1 second", () => {
    const first = processPlayerEconomyAction(
      CONFIG,
      emptyPlayerEconomyState(t0),
      { actionId: "RUN", now: t0 },
    );
    expect(first.ok).toBe(true);
    if (!first.ok) return;

    const tooSoon = processPlayerEconomyAction(CONFIG, first.state, {
      actionId: "RUN",
      now: t0 + 999,
    });
    expect(tooSoon).toEqual({
      ok: false,
      error: "This action is on cooldown",
    });

    const later = processPlayerEconomyAction(CONFIG, first.state, {
      actionId: "RUN",
      now: t0 + 1000,
    });
    expect(later.ok).toBe(true);
  });

  it("keeps a configured cooldown longer than 1 second", () => {
    const config: PlayerEconomyConfig = {
      actions: {
        RUN: { cooldownSeconds: 10, mint: { Coin: { amount: 5 } } },
      },
    };
    const first = processPlayerEconomyAction(
      config,
      emptyPlayerEconomyState(t0),
      { actionId: "RUN", now: t0 },
    );
    if (!first.ok) throw new Error(first.error);

    const r = processPlayerEconomyAction(config, first.state, {
      actionId: "RUN",
      now: t0 + 5000,
    });
    expect(r.ok).toBe(false);
  });
});

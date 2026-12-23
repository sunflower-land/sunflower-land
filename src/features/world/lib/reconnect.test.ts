import { describe, expect, it } from "vite-plus/test";
import {
  MAX_RECONNECT_ATTEMPTS,
  reconnectDelayMs,
  shouldReconnect,
} from "./reconnect";

describe("shouldReconnect", () => {
  it.each([
    ["the server shut down", 4000],
    ["the connection was lost", 1006],
    ["the server is going away", 1001],
  ])("reconnects when %s (%s)", (_, code) => {
    expect(shouldReconnect(code)).toBe(true);
  });

  it.each([
    ["the farm joined from another tab", 1005],
    ["the room closed it with an error", 4002],
  ])("stays disconnected when %s (%s)", (_, code) => {
    expect(shouldReconnect(code)).toBe(false);
  });
});

describe("reconnectDelayMs", () => {
  it("spreads the first attempt over 1 to 6 seconds", () => {
    expect(reconnectDelayMs(1, () => 0)).toBe(1000);
    expect(reconnectDelayMs(1, () => 0.5)).toBe(3500);
    expect(reconnectDelayMs(1, () => 1)).toBe(6000);
  });

  it("doubles the spread on each attempt, up to 30 seconds", () => {
    expect(reconnectDelayMs(2, () => 1)).toBe(11000); // 1s + 10s
    expect(reconnectDelayMs(3, () => 1)).toBe(21000); // 1s + 20s
    expect(reconnectDelayMs(4, () => 1)).toBe(31000); // 1s + 30s cap
    expect(reconnectDelayMs(MAX_RECONNECT_ATTEMPTS, () => 1)).toBe(31000);
  });
});

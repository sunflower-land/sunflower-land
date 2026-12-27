import { describe, expect, it } from "vite-plus/test";
import { canInstantHarvestSaltNode, getSaltNodeSprite } from "./saltNodeStage";
import saltNodeEmpty from "assets/buildings/salt/salt_node_empty.webp";
import saltNodeStage1 from "assets/buildings/salt/salt_node_stage_1.webp";
import saltNodeStage2 from "assets/buildings/salt/salt_node_stage_2.webp";
import saltNodeStage3 from "assets/buildings/salt/salt_node_stage_3.webp";
import saltNodeStage4 from "assets/buildings/salt/salt_node_stage_4.webp";
import saltNodeStage5 from "assets/buildings/salt/salt_node_stage_5.webp";

describe("getSaltNodeSprite", () => {
  it("maps charge counts to expected stage sprites", () => {
    expect(getSaltNodeSprite(0)).toBe(saltNodeEmpty);
    expect(getSaltNodeSprite(1)).toBe(saltNodeStage1);
    expect(getSaltNodeSprite(2)).toBe(saltNodeStage2);
    expect(getSaltNodeSprite(3)).toBe(saltNodeStage3);
    expect(getSaltNodeSprite(4)).toBe(saltNodeStage4);
    expect(getSaltNodeSprite(5)).toBe(saltNodeStage5);
  });
});

describe("canInstantHarvestSaltNode", () => {
  it("returns true only when not visiting and charges/rakes are available", () => {
    expect(
      canInstantHarvestSaltNode({
        visiting: false,
        storedCharges: 1,
        availableRakes: 1,
      }),
    ).toBe(true);

    expect(
      canInstantHarvestSaltNode({
        visiting: true,
        storedCharges: 1,
        availableRakes: 1,
      }),
    ).toBe(false);

    expect(
      canInstantHarvestSaltNode({
        visiting: false,
        storedCharges: 0,
        availableRakes: 1,
      }),
    ).toBe(false);

    expect(
      canInstantHarvestSaltNode({
        visiting: false,
        storedCharges: 1,
        availableRakes: 0,
      }),
    ).toBe(false);
  });

  it("does not require a rake when harvesting is rake free", () => {
    expect(
      canInstantHarvestSaltNode({
        visiting: false,
        storedCharges: 1,
        availableRakes: 0,
        rakeFree: true,
      }),
    ).toBe(true);
  });

  it("still requires charges and a non-visiting farm when rake free", () => {
    expect(
      canInstantHarvestSaltNode({
        visiting: false,
        storedCharges: 0,
        availableRakes: 0,
        rakeFree: true,
      }),
    ).toBe(false);

    expect(
      canInstantHarvestSaltNode({
        visiting: true,
        storedCharges: 1,
        availableRakes: 0,
        rakeFree: true,
      }),
    ).toBe(false);
  });
});

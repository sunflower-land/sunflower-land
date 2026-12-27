import mossDragonling from "assets/terrarium/dragonling_moss.png";
import tideDragonling from "assets/terrarium/dragonling_tide.png";
import frostDragonling from "assets/terrarium/dragonling_frost.png";
import emberDragonling from "assets/terrarium/dragonling_ember.png";

/**
 * Local mock data for the Terrarium panel. Every type and value here is a
 * stand-in until the real data source exists; none of the numbers are balance.
 */
export type MockDragonling = {
  id: string;
  farmId: number;
  eggTier: number;
  status: "incubating" | "hatched";
  startedAt: number;
  readyAt: number;
  hatchedAt?: number;
  name: string;
  traits: { id: string; rank: number }[];
  visual: { sprite: string; colourway: string };
  experience: number;
  level: number;
};

export const MOCK_CAPACITY = 4;

const HOUR = 60 * 60 * 1000;
const MOCK_START = new Date("2026-12-01T00:00:00Z").getTime();

const mockHatched = (
  id: string,
  name: string,
  colourway: string,
  hatchedHour: number,
): MockDragonling => ({
  id,
  farmId: 1,
  eggTier: 1,
  status: "hatched",
  startedAt: MOCK_START,
  readyAt: MOCK_START + hatchedHour * HOUR,
  hatchedAt: MOCK_START + hatchedHour * HOUR,
  name,
  traits: [{ id: "mock-trait", rank: 1 }],
  visual: { sprite: "whole", colourway },
  experience: 0,
  level: 1,
});

/** One fewer than the capacity, so the panel also shows an empty open cell. */
export const MOCK_DRAGONLINGS: MockDragonling[] = [
  mockHatched("mock-3", "Cinder", "ember", 72),
  mockHatched("mock-1", "Fern", "moss", 24),
  mockHatched("mock-2", "Ripple", "tide", 48),
];

/** Placeholder art: sprite id, then colourway id. */
export const MOCK_DRAGONLING_ART: Record<string, Record<string, string>> = {
  whole: {
    moss: mossDragonling,
    tide: tideDragonling,
    frost: frostDragonling,
    ember: emberDragonling,
  },
};

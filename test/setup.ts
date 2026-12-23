import { afterAll, vi } from "vite-plus/test";
import { CONFIG } from "./config";

const initialConfig = { ...CONFIG };

// Test files share a worker's modules and globals (`isolate: false`), so each
// file puts back what it may have changed for the next one.
afterAll(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  localStorage.clear();
  sessionStorage.clear();

  Object.keys(CONFIG).forEach((key) => Reflect.deleteProperty(CONFIG, key));
  Object.assign(CONFIG, initialConfig);
});

vi.doMock("lib/utils/hooks/useSound", () => ({
  useSound: () => ({ play: vi.fn(), stop: vi.fn() }),
}));

vi.doMock(
  "features/island/buildings/components/building/market/SeasonalSeeds",
  () => ({ SEASON_ICONS: {} }),
);

vi.doMock("metadata/metadata", () => ({ OPEN_SEA_WEARABLES: {} }));

vi.doMock("assets/sunnyside", () => ({
  SUNNYSIDE: {
    achievement: {},
    announcement: {},
    badges: {},
    crops: {},
    captcha: {},
    skills: {},
    land: {},
    soil: {},
    animals: {},
    animalFoods: {},
    crafting: {},
    vfx: {},
    fx: {},
    fruit: {},
    brand: {},
    building: {},
    icons: {},
    npcs: {},
    sfts: {},
    resource: {},
    tools: {},
    ui: {},
    decorations: {},
    splash: {},
    tutorial: {},
    crustaceans: {},
    sculptures: {},
    tiles: {},
  },
}));

vi.mock("lib/config", () => import("./config"));

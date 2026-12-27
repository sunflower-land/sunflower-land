/**
 * The perf rig's farm: a maxed, busy 42-expansion swamp island as a `?patch=`
 * payload (see src/features/game/lib/preview/previewLink.ts), laid out by code
 * so every run measures the same thing.
 *
 *   node fixture.js              -> prints the summary (counts per slice)
 *   node fixture.js --query      -> prints "fixture=new&patch=<base64url>"
 *   node fixture.js --json       -> prints the patch JSON
 *   require("./fixture").build() -> { patch, query, summary }
 *
 * Base farm is `fixture=new` (INITIAL_FARM): its ids are fixed (trees 1-3,
 * stones 1-2, three buildings), so the patch can delete them and own every
 * object on the island. The island fixtures (`fixture=swamp`...) are not used:
 * they mint random node ids on each page load.
 *
 * 42 expansions come from `inventory["Basic Land"]` (LandBaseLayer, camera
 * bounds and the water renderers all read that) with `island.type: "swamp"`,
 * the first island whose cap is 42 (ISLAND_MAX_EXPANSION).
 *
 * Times are `$now±…` tokens, resolved by the game at boot, so growth stages
 * and progress bars look the same whenever the rig runs.
 *
 * Sizes and "how is it drawn" flags come from fixture-catalog.json
 * (regenerate with catalog.js).
 */
const catalog = require("./fixture-catalog.json");

// Usable land for 42 expansions: 7x6 lands of 6 tiles, origin-centred
// (EXPANSION_ORIGINS). One tile of shoreline is left clear on every side.
// x grows right, y grows UP; an item at (x, y) covers x..x+w-1, y..y-h+1.
const LAND = { x0: -19, x1: 18, yTop: 19, yBottom: -13 };

/** The crop block sits on the origin so it is on screen at boot (the camera
 *  centres on the land base) on both the phone and desktop profiles. */
const CROP_BLOCK = { x0: -3, cols: 7, yTop: 6, rows: 13 }; // 91 plots

function build() {
  const used = new Set();
  const key = (x, y) => `${x},${y}`;
  const free = (x, y, w, h) => {
    if (x < LAND.x0 || x + w - 1 > LAND.x1) return false;
    if (y > LAND.yTop || y - h + 1 < LAND.yBottom) return false;
    for (let dx = 0; dx < w; dx++)
      for (let dy = 0; dy < h; dy++)
        if (used.has(key(x + dx, y - dy))) return false;
    return true;
  };
  const take = (x, y, w, h) => {
    for (let dx = 0; dx < w; dx++)
      for (let dy = 0; dy < h; dy++) used.add(key(x + dx, y - dy));
  };
  /** First free spot scanning rows top to bottom, left to right. */
  const place = (w, h, region = LAND) => {
    for (let y = region.yTop; y - h + 1 >= region.yBottom; y--)
      for (let x = region.x0; x + w - 1 <= region.x1; x++)
        if (free(x, y, w, h)) {
          take(x, y, w, h);
          return { x, y };
        }
    throw new Error(`fixture: no room left for a ${w}x${h} item`);
  };

  // --- crops: reserved first, on the origin --------------------------------
  take(CROP_BLOCK.x0, CROP_BLOCK.yTop, CROP_BLOCK.cols, CROP_BLOCK.rows);
  const READY = ["Sunflower", "Potato", "Pumpkin", "Carrot", "Cabbage"];
  // [name, planted this long ago] -> a spread of growth stages
  const GROWING = [
    ["Carrot", "$now-6m"], // 10% of 60m
    ["Carrot", "$now-30m"], // 50%
    ["Carrot", "$now-54m"], // 90%
    ["Cabbage", "$now-30m"], // 25% of 2h
    ["Cabbage", "$now-90m"], // 75%
    ["Wheat", "$now-12h"], // 50% of 24h
    ["Kale", "$now-9h"], // 25% of 36h
  ];
  const crops = {};
  let cropIndex = 0;
  let readyCrops = 0;
  let growingCrops = 0;
  let emptyPlots = 0;
  for (let row = 0; row < CROP_BLOCK.rows; row++) {
    for (let col = 0; col < CROP_BLOCK.cols; col++) {
      const id = `crop-${String(cropIndex).padStart(2, "0")}`;
      const plot = {
        createdAt: 0,
        x: CROP_BLOCK.x0 + col,
        y: CROP_BLOCK.yTop - row,
      };
      if (row < 10) {
        // 70 ready to harvest (planted at the epoch)
        plot.crop = { name: READY[cropIndex % READY.length], plantedAt: 0 };
        readyCrops++;
      } else if (row < 12) {
        const [name, plantedAt] = GROWING[cropIndex % GROWING.length];
        plot.crop = { name, plantedAt };
        growingCrops++;
      } else emptyPlots++;
      crops[id] = plot;
      cropIndex++;
    }
  }

  // --- buildings ------------------------------------------------------------
  // One of everything a maxed farm has. The home is the Mansion (the Town
  // Center / House / Manor are its earlier tiers, so they are deleted).
  const BUILDINGS = [
    "Mansion",
    "Crop Machine",
    "Greenhouse",
    "Barn",
    "Hen House",
    "Kitchen",
    "Bakery",
    "Deli",
    "Pigpen",
    "Cave",
    "Fish Market",
    "Pet House",
    "Market",
    "Fire Pit",
    "Workbench",
    "Tent",
    "Smoothie Shack",
    "Warehouse",
    "Crafting Box",
    "Aging Shed",
    "Water Well",
    "Toolshed",
    "Compost Bin",
    "Turbo Composter",
    "Premium Composter",
  ];
  const buildings = { "Town Center": null };
  for (const name of BUILDINGS) {
    const [w, h] = catalog.buildings[name];
    const entry = {
      id: `b-${name.replace(/\W/g, "").toLowerCase()}`,
      createdAt: 0,
      readyAt: 0,
      coordinates: place(w, h),
    };
    // Things that put a progress bar / bubble on the building.
    if (name === "Fire Pit")
      entry.crafting = [
        { name: "Mashed Potato", readyAt: "$now+20m", amount: 1 },
      ];
    if (name === "Kitchen")
      entry.crafting = [
        { name: "Sunflower Crunch", readyAt: "$now+45m", amount: 1 },
      ];
    if (name === "Compost Bin")
      entry.producing = {
        items: { "Sprout Mix": 10 },
        startedAt: "$now-1h",
        readyAt: "$now+5h",
      };
    if (name === "Turbo Composter")
      entry.producing = {
        items: { "Fruitful Blend": 3 },
        startedAt: "$now-2h",
        readyAt: "$now+6h",
      };
    buildings[name] = [entry];
  }

  // --- resource nodes -------------------------------------------------------
  const nodes = (prefix, count, w, h, make) => {
    const out = {};
    for (let i = 0; i < count; i++) {
      out[`${prefix}-${i}`] = { createdAt: 0, ...place(w, h), ...make(i) };
    }
    return out;
  };
  // Even index: recovered (ready). Odd: just used, recovering.
  const mined = (i, recovering = "$now-3m") => (i % 2 === 0 ? 0 : recovering);

  const trees = {
    1: null,
    2: null,
    3: null,
    ...nodes("tree", 14, 2, 2, (i) => ({
      wood: { choppedAt: mined(i, "$now-20m") },
    })),
  };
  const stones = {
    1: null,
    2: null,
    ...nodes("stone", 12, 1, 1, (i) => ({ stone: { minedAt: mined(i) } })),
  };
  const iron = nodes("iron", 8, 1, 1, (i) => ({
    stone: { minedAt: mined(i, "$now-1h") },
  }));
  const gold = nodes("gold", 6, 1, 1, (i) => ({
    stone: { minedAt: mined(i, "$now-2h") },
  }));
  const crimstones = nodes("crimstone", 4, 2, 2, (i) => ({
    stone: { minedAt: mined(i, "$now-2h") },
    minesLeft: 5 - i,
  }));
  const sunstones = nodes("sunstone", 2, 2, 2, (i) => ({
    stone: { minedAt: mined(i, "$now-6h") },
    minesLeft: 10 - i,
  }));
  const ascensionCrystals = nodes("crystal", 2, 2, 2, () => ({
    stone: { minedAt: 0 },
    minesLeft: 1,
  }));
  const oilReserves = nodes("oil", 4, 2, 2, (i) => ({
    oil: { amount: 10, drilledAt: mined(i, "$now-4h") },
    drilled: 3 + i,
  }));
  const lavaPits = nodes("lava", 3, 2, 2, (i) =>
    i === 0 ? {} : { startedAt: "$now-12h", readyAt: `$now+${i * 6}h` },
  );
  const FRUIT = ["Apple", "Orange", "Blueberry", "Banana", "Lemon", "Tomato"];
  const fruitPatches = nodes("fruit", 12, 2, 2, (i) =>
    i >= 10
      ? {} // empty patches
      : {
          fruit: {
            name: FRUIT[i % FRUIT.length],
            // even: ripe; odd: regrowing
            plantedAt: i % 2 === 0 ? 0 : "$now-30m",
            harvestedAt: i % 2 === 0 ? 0 : "$now-30m",
            harvestsLeft: 3,
          },
        },
  );
  const FLOWERS = ["Red Pansy", "Yellow Cosmos", "Blue Daffodil"];
  const flowerBeds = nodes("flowerbed", 6, 3, 1, (i) =>
    i === 5
      ? {}
      : {
          flower: {
            name: FLOWERS[i % FLOWERS.length],
            // even: grown; odd: growing
            plantedAt: i % 2 === 0 ? 0 : "$now-6h",
          },
        },
  );
  const beehives = nodes("hive", 6, 1, 1, (i) => ({
    honey: { updatedAt: "$now", produced: i % 2 === 0 ? 0 : 40000000 },
    // attached to a growing flower bed -> the bee flies between them
    flowers:
      i < 4
        ? [
            {
              id: `flowerbed-${i % 2 === 0 ? 1 : 3}`,
              attachedAt: "$now-1h",
              attachedUntil: "$now+6h",
              rate: 1,
            },
          ]
        : [],
    swarm: i === 1,
  }));
  const boulders = nodes("boulder", 1, 2, 2, () => ({}));
  const mushrooms = {
    spawnedAt: "$now",
    magicSpawnedAt: "$now",
    mushrooms: Object.fromEntries(
      ["Wild Mushroom", "Wild Mushroom", "Magic Mushroom"].map((name, i) => [
        `mushroom-${i}`,
        { name, ...place(1, 1) },
      ]),
    ),
  };

  // --- collectibles ---------------------------------------------------------
  const COMMON_PETS = new Set(
    "Barkley Meowchi Twizzle Burro Mudhorn Nibbles Waddles Ramsey Biscuit Cloudy Butters Smokey Flicker Pippin Pinto Roan Stallion Bison Oxen Peanuts Pip Skipper".split(
      " ",
    ),
  );
  // Stateful pieces whose art depends on fields this fixture does not model.
  const SKIP =
    /Bed$|Hourglass|Totem|Shrine|Sign$|Monument|Salt Sculpture|Festive Tree|Genie Lamp|Maneki Neko|Winds of Change/;
  const all = Object.entries(catalog.collectibles).filter(
    ([name]) => !COMMON_PETS.has(name) && !SKIP.test(name),
  );
  const small = ([, [w, h]]) => w * h <= 4 && w <= 2 && h <= 2;
  const pick = (filter, count) => all.filter(filter).slice(0, count);

  const animated = pick((e) => e[1][2].includes("a") && small(e), 120);
  const taken = new Set(animated.map(([name]) => name));
  const staticOnes = pick(
    (e) =>
      e[1][2].includes("s") &&
      !e[1][2].includes("a") &&
      e[1][0] === 1 &&
      e[1][1] === 1,
    170,
  );
  staticOnes.forEach(([name]) => taken.add(name));
  const templates = pick(
    (e) =>
      e[1][2] === "t" && !taken.has(e[0]) && e[1][0] === 1 && e[1][1] === 1,
    30,
  );

  const collectibles = {};
  let collectibleCount = 0;
  const kinds = { animated: 0, static: 0, template: 0, preFX: 0, autotile: 0 };
  const add = (name, extra = {}, kind) => {
    const [w, h] = catalog.collectibles[name];
    const list = (collectibles[name] ??= []);
    list.push({
      id: `c-${collectibleCount}`,
      createdAt: 0,
      readyAt: 0,
      coordinates: place(w, h),
      ...extra,
    });
    collectibleCount++;
    kinds[kind]++;
  };

  // preFX users first, so they land near the top of the island:
  // a rubbed Genie Lamp (saturate matrix) and spent weather shields (grayscale).
  add("Genie Lamp", { rubbedCount: 1 }, "preFX");
  add("Genie Lamp", { rubbedCount: 2 }, "preFX");
  for (const name of [
    "Tornado Pinwheel",
    "Mangrove",
    "Thermal Stone",
    "Protective Pesticide",
  ]) {
    add(name, { used: true }, "preFX");
    add(name, { used: true }, "preFX");
  }
  // Named, stateful renderers.
  add("Maneki Neko", { shakenAt: 0 }, "animated");
  add("Rock Golem", {}, "animated");
  add("Squirrel Monkey", {}, "animated");
  add("Tomato Bombard", {}, "animated");
  add("Gold Egg", {}, "static");
  add("Bush", {}, "static");
  add("Festive Tree", {}, "static");

  for (const [name] of animated) {
    if (["Tornado Pinwheel", "Thermal Stone", "Rock Golem"].includes(name))
      continue;
    add(name, {}, "animated");
  }
  for (const [name] of staticOnes) add(name, {}, "static");
  for (const [name] of templates) {
    if (collectibles[name]) continue;
    add(name, {}, "template");
  }
  // Autotiled runs: fences and floor tiles read their neighbours.
  for (let i = 0; i < 16; i++) add("Fence", {}, "autotile");
  for (let i = 0; i < 8; i++) add("Stone Fence", {}, "autotile");
  for (let i = 0; i < 8; i++) add("Golden Fence", {}, "autotile");
  for (let i = 0; i < 8; i++) add("Black Tile", {}, "autotile");
  for (let i = 0; i < 12; i++) add("Dirt Path", {}, "autotile");
  // Common pets are placed collectibles drawn by PetRenderer.
  const pets = { common: {} };
  for (const name of ["Barkley", "Meowchi", "Twizzle", "Nibbles"]) {
    add(name, {}, "animated");
    pets.common[name] = {
      name,
      experience: 100,
      energy: 50,
      requests: {
        food: ["Pumpkin Soup", "Mashed Potato", "Sunflower Crunch"],
        fedAt: "$now-1h",
      },
      pettedAt: "$now",
    };
  }

  // --- characters -----------------------------------------------------------
  const EQUIPPED = {
    background: "Farm Background",
    body: "Beige Farmer Potion",
    hair: "Basic Hair",
    shoes: "Black Farmer Boots",
    pants: "Farmer Overalls",
    tool: "Farmer Pitchfork",
    shirt: "Red Farmer Shirt",
  };
  const farmHands = {
    bumpkins: {
      1: { equipped: { ...EQUIPPED, shirt: "Blue Farmer Shirt" } },
      2: { equipped: { ...EQUIPPED, hair: "Rancher Hair" } },
      3: { equipped: { ...EQUIPPED, pants: "Brown Suspenders" } },
    },
  };
  const BUD = { colour: "Green", ears: "Ears", aura: "No Aura" };
  const buds = {
    1: {
      ...BUD,
      type: "Plaza",
      stem: "3 Leaf Clover",
      coordinates: place(1, 1),
      location: "farm",
    },
    2: {
      ...BUD,
      type: "Woodlands",
      stem: "Fish Hat",
      coordinates: place(1, 1),
      location: "farm",
    },
    3: {
      ...BUD,
      type: "Sea",
      stem: "Diamond Gem",
      coordinates: place(1, 1),
      location: "farm",
    },
  };
  const airdrops = [
    {
      id: "airdrop-0",
      createdAt: 0,
      items: { Sunflower: 1 },
      wearables: {},
      sfl: 0,
      coins: 10,
      coordinates: place(1, 1),
    },
  ];

  // --- interiors (the leak check hops through these) -------------------------
  const animal = (id, type, i) => ({
    id,
    type,
    state: "idle",
    createdAt: 0,
    experience: 200 + i * 40,
    asleepAt: i % 2 === 0 ? 0 : "$now-2h",
    awakeAt: i % 2 === 0 ? 0 : "$now+20h",
    lovedAt: 0,
    item: "Petting Hand",
  });
  const herd = (types, count, prefix) =>
    Object.fromEntries(
      Array.from({ length: count }, (_, i) => {
        const id = `${prefix}-${i}`;
        return [id, animal(id, types[i % types.length], i)];
      }),
    );
  const henHouse = { level: 3, animals: herd(["Chicken"], 20, "hen") };
  const barn = { level: 3, animals: herd(["Cow", "Sheep"], 20, "barn") };
  const home = {
    collectibles: {
      "Basic Bear": [
        { id: "h-0", createdAt: 0, readyAt: 0, coordinates: { x: 0, y: 2 } },
      ],
      "Farm Cat": [
        { id: "h-1", createdAt: 0, readyAt: 0, coordinates: { x: 2, y: 2 } },
      ],
    },
  };

  const saltNode = (i) => ({
    createdAt: 0,
    salt: {
      storedCharges: i % 2,
      nextChargeAt: "$now+2h",
      claimedAt: "$now-1h",
    },
  });

  const patch = {
    island: {
      type: "swamp",
      biome: "Basic Biome",
      ascensionLevel: 1,
      previousExpansions: 30,
      sunstones: 13,
    },
    inventory: {
      "Basic Land": 42,
      "Crop Plot": 91,
      "Sunflower Seed": 500,
      Axe: 50,
      Pickaxe: 50,
    },
    bumpkin: { experience: 2000000 },
    coins: 100000,
    waterWell: { level: 4 },
    crops,
    trees,
    stones,
    iron,
    gold,
    crimstones,
    sunstones,
    ascensionCrystals,
    oilReserves,
    lavaPits,
    fruitPatches,
    flowers: { discovered: {}, flowerBeds },
    beehives,
    boulders,
    mushrooms,
    saltFarm: {
      level: 4,
      nodes: Object.fromEntries(
        [0, 1, 2, 3, 4, 5].map((i) => [i, saltNode(i)]),
      ),
    },
    crabTraps: {
      trapSpots: {
        1: {
          waterTrap: {
            type: "Crab Pot",
            placedAt: "$now-1h",
            chum: "Heart leaf",
            readyAt: "$now+3h",
            caught: { Isopod: 1 },
          },
        },
        2: {
          waterTrap: {
            type: "Crab Pot",
            placedAt: "$now-5h",
            chum: "Heart leaf",
            readyAt: "$now-1h",
            caught: { Isopod: 1 },
          },
        },
        3: {},
        4: {},
      },
    },
    buildings,
    collectibles,
    pets,
    farmHands,
    buds,
    airdrops,
    henHouse,
    barn,
    home,
    farmActivity: { "Red Pansy Harvested": 1, "Sunflower Harvested": 100 },
  };

  const count = (o) => Object.values(o).filter((v) => v !== null).length;
  const summary = {
    expansions: 42,
    island: "swamp",
    crops: {
      plots: cropIndex,
      ready: readyCrops,
      growing: growingCrops,
      empty: emptyPlots,
    },
    trees: count(trees),
    stones: count(stones),
    iron: count(iron),
    gold: count(gold),
    crimstones: count(crimstones),
    sunstones: count(sunstones),
    ascensionCrystals: count(ascensionCrystals),
    oilReserves: count(oilReserves),
    lavaPits: count(lavaPits),
    fruitPatches: count(fruitPatches),
    flowerBeds: count(flowerBeds),
    beehives: count(beehives),
    boulders: count(boulders),
    mushrooms: count(mushrooms.mushrooms),
    saltNodes: 6,
    waterTraps: 4,
    buildings: BUILDINGS.length,
    collectibles: {
      placed: collectibleCount,
      names: Object.keys(collectibles).length,
      ...kinds,
    },
    farmHands: 3,
    buds: 3,
    commonPets: 4,
    airdrops: 1,
    henHouseAnimals: 20,
    barnAnimals: 20,
    tilesUsed: used.size,
    tilesAvailable: (LAND.x1 - LAND.x0 + 1) * (LAND.yTop - LAND.yBottom + 1),
  };

  const json = JSON.stringify(patch);
  const b64 = Buffer.from(json, "utf8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  const query = `fixture=new&patch=${b64}`;
  summary.patchJsonBytes = json.length;
  summary.queryBytes = query.length;
  return { patch, query, summary, cropBlock: CROP_BLOCK };
}

module.exports = { build };

if (require.main === module) {
  const { patch, query, summary } = build();
  if (process.argv.includes("--query")) process.stdout.write(query);
  else if (process.argv.includes("--json"))
    process.stdout.write(JSON.stringify(patch, null, 1));
  else console.log(JSON.stringify(summary, null, 1));
}

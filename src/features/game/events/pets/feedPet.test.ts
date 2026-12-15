import Decimal from "decimal.js-light";
import { CONFIG } from "lib/config";
import { INITIAL_FARM } from "features/game/lib/constants";
import type { CookableName } from "features/game/types/consumables";
import { feedPet, getPetFoodRequests } from "./feedPet";
import { getPetLevel, type Pet } from "features/game/types/pets";
import type { GameState } from "features/game/types/game";
import { CHAPTERS } from "features/game/types/chapters";

describe("feedPet", () => {
  afterEach(() => jest.useRealTimers());

  const now = Date.now();
  it("throws an error if pet is not found", () => {
    expect(() =>
      feedPet({
        state: { ...INITIAL_FARM },
        action: {
          type: "pet.fed",
          petId: "Barkley",
          food: "Bumpkin Salad",
        },
      }),
    ).toThrow("Pet not found");
  });

  it("throws an error if pet is napping", () => {
    expect(() =>
      feedPet({
        state: {
          ...INITIAL_FARM,
          pets: {
            common: {
              Barkley: {
                name: "Barkley",
                requests: {
                  food: [],
                  fedAt: now,
                },
                energy: 100,
                experience: 0,
                pettedAt: now - 2 * 60 * 60 * 1000,
              },
            },
          },
        },
        action: { type: "pet.fed", petId: "Barkley", food: "Bumpkin Salad" },
      }),
    ).toThrow("Pet is napping");
  });

  it("throws an error if pet is in neglected state", () => {
    expect(() =>
      feedPet({
        state: {
          ...INITIAL_FARM,
          pets: {
            common: {
              Barkley: {
                name: "Barkley",
                requests: {
                  food: [],
                  fedAt: now - 4 * 24 * 60 * 60 * 1000,
                },
                energy: 100,
                experience: 10,
                pettedAt: now,
              },
            },
          },
        },
        action: { type: "pet.fed", petId: "Barkley", food: "Bumpkin Salad" },
      }),
    ).toThrow("Pet is in neglected state");
  });

  it("throws an error if pet is not placed", () => {
    expect(() =>
      feedPet({
        state: {
          ...INITIAL_FARM,
          pets: {
            common: {
              Barkley: {
                name: "Barkley",
                requests: {
                  food: [],
                  fedAt: now,
                },
                energy: 100,
                experience: 0,
                pettedAt: now,
              },
            },
          },
        },
        action: { type: "pet.fed", petId: "Barkley", food: "Bumpkin Salad" },
      }),
    ).toThrow("Pet is not placed");
  });

  it("throws an error if there are no requests", () => {
    expect(() =>
      feedPet({
        state: {
          ...INITIAL_FARM,
          pets: {
            common: {
              Barkley: {
                name: "Barkley",
                requests: {
                  food: [],
                  fedAt: now,
                },
                energy: 100,
                experience: 0,
                pettedAt: now,
              },
            },
          },
          collectibles: {
            Barkley: [
              {
                createdAt: now,
                id: "1",
                readyAt: now,
                coordinates: { x: 1, y: 1 },
              },
            ],
          },
        },
        action: {
          type: "pet.fed",
          petId: "Barkley",
          food: "Bumpkin Salad",
        },
      }),
    ).toThrow("No requests found");
  });
  it("throws an error if the food is not in the requests today", () => {
    expect(() =>
      feedPet({
        state: {
          ...INITIAL_FARM,
          pets: {
            common: {
              Barkley: {
                name: "Barkley",
                requests: {
                  food: ["Pumpkin Soup", "Roast Veggies", "Antipasto"],
                  fedAt: now,
                },
                energy: 100,
                experience: 0,
                pettedAt: now,
              },
            },
          },
          collectibles: {
            Barkley: [
              {
                createdAt: now,
                id: "1",
                readyAt: now,
                coordinates: { x: 1, y: 1 },
              },
            ],
          },
        },
        action: {
          type: "pet.fed",
          petId: "Barkley",
          food: "Bumpkin Salad",
        },
      }),
    ).toThrow("Food not found");
  });

  it("throws an error if the food has been fed today", () => {
    expect(() =>
      feedPet({
        state: {
          ...INITIAL_FARM,
          pets: {
            common: {
              Barkley: {
                name: "Barkley",
                requests: {
                  food: ["Pumpkin Soup", "Bumpkin Salad", "Antipasto"],
                  foodFed: ["Bumpkin Salad"],
                  fedAt: now,
                },
                energy: 100,
                experience: 0,
                pettedAt: now,
              },
            },
          },
          collectibles: {
            Barkley: [
              {
                createdAt: now,
                id: "1",
                readyAt: now,
                coordinates: { x: 1, y: 1 },
              },
            ],
          },
        },
        action: {
          type: "pet.fed",
          petId: "Barkley",
          food: "Bumpkin Salad",
        },
        createdAt: now,
      }),
    ).toThrow("Food has been fed today");
  });

  it("doesn't allow player to feed pet twice in a row", () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2025-10-16T00:02:00.000Z"));

    let state: GameState = {
      ...INITIAL_FARM,
      inventory: {
        "Bumpkin Salad": new Decimal(10),
      },
      pets: {
        common: {
          Barkley: {
            name: "Barkley",
            requests: {
              food: ["Pumpkin Soup", "Bumpkin Salad", "Antipasto"],
              foodFed: [],
              fedAt: new Date("2025-10-15T12:00:00.000Z").getTime(),
            },
            energy: 100,
            experience: 0,
            pettedAt: Date.now(),
          },
        },
      },
      collectibles: {
        Barkley: [
          {
            createdAt: Date.now(),
            id: "1",
            readyAt: Date.now(),
            coordinates: { x: 1, y: 1 },
          },
        ],
      },
    };

    state = feedPet({
      state,
      action: {
        type: "pet.fed",
        petId: "Barkley",
        food: "Bumpkin Salad",
      },
      createdAt: new Date("2025-10-15T23:57:00.000Z").getTime(), // Simulate 5 mins behind server time
    });
    expect(state.pets?.common?.Barkley?.requests.foodFed).toEqual<
      CookableName[]
    >(["Bumpkin Salad"]);
    expect(state.pets?.common?.Barkley?.requests.fedAt).toEqual(
      new Date("2025-10-15T23:57:00.000Z").getTime(),
    );

    expect(() =>
      feedPet({
        state,
        action: {
          type: "pet.fed",
          petId: "Barkley",
          food: "Bumpkin Salad",
        },
        createdAt: Date.now(), // Simulate time after reset time
      }),
    ).toThrow("Food has been fed today");

    jest.useRealTimers();
  });

  it("does not throw an error if different food has been fed today", () => {
    expect(() =>
      feedPet({
        state: {
          ...INITIAL_FARM,
          pets: {
            common: {
              Barkley: {
                name: "Barkley",
                requests: {
                  food: ["Pumpkin Soup", "Bumpkin Salad", "Antipasto"],
                  foodFed: ["Antipasto"],
                  fedAt: now,
                },
                energy: 100,
                experience: 0,
                pettedAt: now,
              },
            },
          },
          inventory: {
            "Bumpkin Salad": new Decimal(10),
          },
          collectibles: {
            Barkley: [
              {
                createdAt: now,
                id: "1",
                readyAt: now,
                coordinates: { x: 1, y: 1 },
              },
            ],
          },
        },
        action: {
          type: "pet.fed",
          petId: "Barkley",
          food: "Bumpkin Salad",
        },
        createdAt: now,
      }),
    ).not.toThrow();
  });

  it("throws an error if not enough food in inventory", () => {
    expect(() =>
      feedPet({
        state: {
          ...INITIAL_FARM,
          pets: {
            common: {
              Barkley: {
                name: "Barkley",
                requests: {
                  food: ["Pumpkin Soup", "Bumpkin Salad", "Antipasto"],
                  foodFed: [],
                  fedAt: now,
                },
                energy: 100,
                experience: 0,
                pettedAt: now,
              },
            },
          },
          inventory: {
            "Bumpkin Salad": new Decimal(0),
          },
          collectibles: {
            Barkley: [
              {
                createdAt: now,
                id: "1",
                readyAt: now,
                coordinates: { x: 1, y: 1 },
              },
            ],
          },
        },
        action: {
          type: "pet.fed",
          petId: "Barkley",
          food: "Bumpkin Salad",
        },
        createdAt: now,
      }),
    ).toThrow("Not enough food in inventory");
  });

  it("throws an error if pet of type has been fed today", () => {
    expect(() =>
      feedPet({
        state: {
          ...INITIAL_FARM,
          pets: {
            nfts: {
              1: {
                name: "Pet #1",
                id: 1,
                traits: {
                  type: "Dragon",
                  fur: "Blue",
                  accessory: "Crown",
                  bib: "Baby Bib",
                  aura: "No Aura",
                },
                energy: 100,
                experience: 10,
                pettedAt: now,
                requests: {
                  food: ["Pumpkin Soup", "Bumpkin Salad", "Antipasto"],
                  fedAt: now,
                },
                coordinates: { x: 1, y: 1 },
              },
              2: {
                name: "Pet #2",
                id: 2,
                traits: {
                  type: "Dragon",
                  fur: "Blue",
                  accessory: "Crown",
                  bib: "Baby Bib",
                  aura: "No Aura",
                },
                energy: 100,
                experience: 10,
                pettedAt: now,
                requests: {
                  food: ["Pumpkin Soup", "Bumpkin Salad", "Antipasto"],
                  fedAt: now,
                },
                coordinates: { x: 1, y: 1 },
              },
            },
          },
        },
        action: { type: "pet.fed", petId: 2, food: "Bumpkin Salad" },
      }),
    ).toThrow("Pet of type has been fed today");
  });

  it("feeds pet", () => {
    const state = feedPet({
      state: {
        ...INITIAL_FARM,
        pets: {
          common: {
            Barkley: {
              name: "Barkley",
              requests: {
                food: ["Pumpkin Soup", "Bumpkin Salad", "Antipasto"],
                foodFed: [],
                fedAt: now,
              },
              energy: 0,
              experience: 100,
              pettedAt: now,
            },
          },
        },
        collectibles: {
          Barkley: [
            {
              createdAt: now,
              id: "1",
              readyAt: now,
              coordinates: { x: 1, y: 1 },
            },
          ],
        },
        inventory: {
          "Bumpkin Salad": new Decimal(10),
        },
      },
      action: {
        type: "pet.fed",
        petId: "Barkley",
        food: "Bumpkin Salad",
      },
      createdAt: now,
    });
    const BarkleyData = state.pets?.common?.Barkley;

    expect(BarkleyData?.requests.foodFed).toEqual<CookableName[]>([
      "Bumpkin Salad",
    ]);
    expect(BarkleyData?.requests.fedAt).toEqual(now);
    expect(state.inventory["Bumpkin Salad"]).toEqual(new Decimal(9));
    // Bumpkin Salad gives 70 base pet XP and energy
    expect(BarkleyData?.energy).toEqual(70);
    // 100 starting XP + 70 (Bumpkin Salad)
    expect(BarkleyData?.experience).toEqual(170);
  });

  it("feeds pet in the house", () => {
    const state = feedPet({
      state: {
        ...INITIAL_FARM,
        pets: {
          common: {
            Barkley: {
              name: "Barkley",
              requests: {
                food: ["Pumpkin Soup", "Bumpkin Salad", "Antipasto"],
                foodFed: [],
                fedAt: now,
              },
              energy: 0,
              experience: 100,
              pettedAt: now,
            },
          },
        },
        home: {
          collectibles: {
            Barkley: [
              {
                createdAt: now,
                id: "1",
                readyAt: now,
                coordinates: { x: 1, y: 1 },
              },
            ],
          },
        },
        inventory: {
          "Bumpkin Salad": new Decimal(10),
        },
      },
      action: {
        type: "pet.fed",
        petId: "Barkley",
        food: "Bumpkin Salad",
      },
      createdAt: now,
    });
    const BarkleyData = state.pets?.common?.Barkley;

    expect(BarkleyData?.requests.foodFed).toEqual<CookableName[]>([
      "Bumpkin Salad",
    ]);
    expect(BarkleyData?.requests.fedAt).toEqual(now);
    expect(state.inventory["Bumpkin Salad"]).toEqual(new Decimal(9));
    // Bumpkin Salad gives 70 base pet XP and energy
    expect(BarkleyData?.energy).toEqual(70);
    // 100 starting XP + 70 (Bumpkin Salad)
    expect(BarkleyData?.experience).toEqual(170);
  });

  it("feeds pet with nft", () => {
    const state = feedPet({
      state: {
        ...INITIAL_FARM,
        inventory: {
          "Bumpkin Salad": new Decimal(10),
        },
        pets: {
          nfts: {
            1: {
              name: "Pet #1",
              id: 1,
              traits: {
                type: "Dragon",
                fur: "Blue",
                accessory: "Crown",
                bib: "Baby Bib",
                aura: "No Aura",
              },
              energy: 100,
              experience: 0,
              pettedAt: now,
              requests: {
                food: ["Pumpkin Soup", "Bumpkin Salad", "Antipasto"],
                fedAt: now,
              },
              coordinates: { x: 1, y: 1 },
            },
            2: {
              name: "Pet #2",
              id: 2,
              traits: {
                type: "Dragon",
                fur: "Blue",
                accessory: "Crown",
                bib: "Baby Bib",
                aura: "No Aura",
              },
              energy: 100,
              experience: 0,
              pettedAt: now,
              requests: {
                food: ["Pumpkin Soup", "Bumpkin Salad", "Antipasto"],
                fedAt: 0,
              },
              coordinates: { x: 1, y: 1 },
            },
          },
        },
      },
      action: { type: "pet.fed", petId: 1, food: "Bumpkin Salad" },
      createdAt: now,
    });
    const petData = state.pets?.nfts?.[1];

    expect(petData?.requests.foodFed).toEqual<CookableName[]>([
      "Bumpkin Salad",
    ]);
    expect(petData?.requests.fedAt).toEqual(now);
    // 70 (Bumpkin Salad) + 100 NFT pet energy
    expect(petData?.energy).toEqual(170);
    expect(petData?.experience).toEqual(70);
  });

  it("gives an energy multiplier for nft pets with aura", () => {
    const state = feedPet({
      state: {
        ...INITIAL_FARM,
        inventory: {
          "Bumpkin Salad": new Decimal(10),
        },
        pets: {
          nfts: {
            1: {
              name: "Pet #1",
              id: 1,
              traits: {
                type: "Dragon",
                fur: "Blue",
                accessory: "Crown",
                bib: "Baby Bib",
                aura: "Common Aura",
              },
              energy: 100,
              experience: 0,
              pettedAt: now,
              requests: {
                food: ["Pumpkin Soup", "Bumpkin Salad", "Antipasto"],
                fedAt: now,
              },
              coordinates: { x: 1, y: 1 },
            },
            2: {
              name: "Pet #2",
              id: 2,
              traits: {
                type: "Dragon",
                fur: "Blue",
                accessory: "Crown",
                bib: "Baby Bib",
                aura: "No Aura",
              },
              energy: 100,
              experience: 0,
              pettedAt: now,
              requests: {
                fedAt: 0,
                food: ["Pumpkin Soup", "Bumpkin Salad", "Antipasto"],
              },
              coordinates: { x: 1, y: 1 },
            },
          },
        },
      },
      action: { type: "pet.fed", petId: 1, food: "Bumpkin Salad" },
      createdAt: now,
    });
    const petData = state.pets?.nfts?.[1];

    // 70 (Bumpkin Salad) x 1.5 aura + 100 NFT pet energy
    expect(petData?.energy).toEqual(205);
  });

  it("gives an experience bonus for nft pets with bib", () => {
    const state = feedPet({
      state: {
        ...INITIAL_FARM,
        inventory: {
          "Bumpkin Salad": new Decimal(10),
        },
        pets: {
          nfts: {
            1: {
              name: "Pet #1",
              id: 1,
              traits: {
                type: "Dragon",
                fur: "Blue",
                accessory: "Crown",
                bib: "Collar",
                aura: "No Aura",
              },
              energy: 100,
              experience: 0,
              pettedAt: now,
              requests: {
                food: ["Pumpkin Soup", "Bumpkin Salad", "Antipasto"],
                fedAt: now,
              },
              coordinates: { x: 1, y: 1 },
            },
            2: {
              name: "Pet #2",
              id: 2,
              traits: {
                type: "Dragon",
                fur: "Blue",
                accessory: "Crown",
                bib: "Baby Bib",
                aura: "No Aura",
              },
              energy: 100,
              experience: 0,
              pettedAt: now,
              requests: {
                fedAt: 0,
                food: ["Pumpkin Soup", "Bumpkin Salad", "Antipasto"],
              },
              coordinates: { x: 1, y: 1 },
            },
          },
        },
      },
      action: { type: "pet.fed", petId: 1, food: "Bumpkin Salad" },
      createdAt: now,
    });
    const petData = state.pets?.nfts?.[1];

    // 70 (Bumpkin Salad) + 5 bib bonus
    expect(petData?.experience).toEqual(75);
  });

  it("feeds pet with energy boost", () => {
    const state = feedPet({
      state: {
        ...INITIAL_FARM,
        pets: {
          common: {
            Barkley: {
              name: "Barkley",
              requests: {
                food: ["Pumpkin Soup", "Bumpkin Salad", "Antipasto"],
                foodFed: [],
                fedAt: now,
              },
              energy: 0,
              experience: 1500, // Level 5
              pettedAt: now,
            },
          },
        },
        inventory: {
          "Bumpkin Salad": new Decimal(10),
        },
        collectibles: {
          Barkley: [
            {
              createdAt: now,
              id: "1",
              readyAt: now,
              coordinates: { x: 1, y: 1 },
            },
          ],
        },
      },
      action: {
        type: "pet.fed",
        petId: "Barkley",
        food: "Bumpkin Salad",
      },
      createdAt: now,
    });
    const BarkleyData = state.pets?.common?.Barkley;

    // 70 (Bumpkin Salad) + 5
    expect(BarkleyData?.energy).toEqual(75);
    // 1,500 starting XP + 70 (Bumpkin Salad)
    expect(BarkleyData?.experience).toEqual(1570);
    expect(state.boostsUsedAt ?? {}).toEqual({});
  });

  it("feeds pet with Hound Shrine boost", () => {
    const state = feedPet({
      state: {
        ...INITIAL_FARM,
        pets: {
          common: {
            Barkley: {
              name: "Barkley",
              requests: {
                food: ["Pumpkin Soup", "Bumpkin Salad", "Antipasto"],
                foodFed: [],
                fedAt: now,
              },
              energy: 0,
              experience: 1500, // Level 5
              pettedAt: now,
            },
          },
        },
        inventory: {
          "Bumpkin Salad": new Decimal(10),
        },
        collectibles: {
          "Hound Shrine": [{ createdAt: now, id: "1", readyAt: now }],
          Barkley: [
            {
              createdAt: now,
              id: "1",
              readyAt: now,
              coordinates: { x: 1, y: 1 },
            },
          ],
        },
      },
      action: {
        type: "pet.fed",
        petId: "Barkley",
        food: "Bumpkin Salad",
      },
      createdAt: now,
    });
    const BarkleyData = state.pets?.common?.Barkley;

    // 70 (Bumpkin Salad) + 5
    expect(BarkleyData?.energy).toEqual(75);
    // 1,500 starting XP + 70 (Bumpkin Salad) + 100 Hound Shrine
    expect(BarkleyData?.experience).toEqual(1670);
    expect(state.boostsUsedAt?.["Hound Shrine"]).toEqual(now);
  });

  it("feeds pet with Pet Bowls boost", () => {
    const state = feedPet({
      state: {
        ...INITIAL_FARM,
        pets: {
          common: {
            Barkley: {
              name: "Barkley",
              requests: {
                food: ["Pumpkin Soup", "Bumpkin Salad", "Antipasto"],
                foodFed: [],
                fedAt: now,
              },
              energy: 0,
              experience: 1500, // Level 5
              pettedAt: now,
            },
          },
        },
        inventory: {
          "Bumpkin Salad": new Decimal(10),
        },
        collectibles: {
          "Pet Bowls": [
            {
              createdAt: now,
              id: "1",
              readyAt: now,
              coordinates: { x: 2, y: 2 },
            },
          ],
          Barkley: [
            {
              createdAt: now,
              id: "1",
              readyAt: now,
              coordinates: { x: 1, y: 1 },
            },
          ],
        },
      },
      action: {
        type: "pet.fed",
        petId: "Barkley",
        food: "Bumpkin Salad",
      },
      createdAt: now,
    });
    const BarkleyData = state.pets?.common?.Barkley;

    // 70 (Bumpkin Salad) + 5
    expect(BarkleyData?.energy).toEqual(75);
    // 1,500 starting XP + 70 (Bumpkin Salad) + 10 Pet Bowls
    expect(BarkleyData?.experience).toEqual(1580);
    expect(state.boostsUsedAt?.["Pet Bowls"]).toEqual(now);
  });

  it("gives experience boost for level 27", () => {
    const level27XP = 27 * 26 * 50;
    const state = feedPet({
      state: {
        ...INITIAL_FARM,
        pets: {
          common: {
            Barkley: {
              name: "Barkley",
              requests: {
                food: ["Pumpkin Soup", "Bumpkin Salad", "Antipasto"],
                foodFed: [],
                fedAt: now,
              },
              energy: 0,
              experience: level27XP, // Level 27
              pettedAt: now,
            },
          },
        },
        collectibles: {
          Barkley: [
            {
              createdAt: now,
              id: "1",
              readyAt: now,
              coordinates: { x: 1, y: 1 },
            },
          ],
        },
        inventory: {
          "Bumpkin Salad": new Decimal(10),
        },
      },
      action: {
        type: "pet.fed",
        petId: "Barkley",
        food: "Bumpkin Salad",
      },
      createdAt: now,
    });
    const BarkleyData = state.pets?.common?.Barkley;

    expect(BarkleyData?.requests.foodFed).toEqual<CookableName[]>([
      "Bumpkin Salad",
    ]);

    expect(BarkleyData?.requests.fedAt).toEqual(now);
    // Bumpkin Salad: 70 base pet XP
    expect(BarkleyData?.experience).toEqual(level27XP + 70 * 1.1);
  });

  it("gives experience boost for level 40 for nft pets", () => {
    const level40XP = 40 * 39 * 50;
    const state = feedPet({
      state: {
        ...INITIAL_FARM,
        pets: {
          nfts: {
            1: {
              name: "Pet #1",
              id: 1,
              requests: {
                food: ["Pumpkin Soup", "Bumpkin Salad", "Antipasto"],
                foodFed: [],
                fedAt: now,
              },
              energy: 0,
              experience: level40XP, // Level 40
              pettedAt: now,
              traits: {
                type: "Dragon",
                fur: "Blue",
                accessory: "Crown",
                bib: "Baby Bib",
                aura: "No Aura",
              },
              coordinates: { x: 1, y: 1 },
            },
          },
        },
        inventory: {
          "Bumpkin Salad": new Decimal(10),
        },
      },
      action: {
        type: "pet.fed",
        petId: 1,
        food: "Bumpkin Salad",
      },
      createdAt: now,
    });
    const petData = state.pets?.nfts?.[1];

    expect(petData?.requests.foodFed).toEqual<CookableName[]>([
      "Bumpkin Salad",
    ]);

    expect(petData?.requests.fedAt).toEqual(now);
    // Bumpkin Salad: 70 base pet XP
    expect(petData?.experience).toEqual(level40XP + 70 * 1.25);
  });

  it("gives experience boost for level 85 for nft pets", () => {
    const level85XP = 85 * 84 * 50;
    const state = feedPet({
      state: {
        ...INITIAL_FARM,
        pets: {
          nfts: {
            1: {
              name: "Pet #1",
              id: 1,
              requests: {
                food: ["Pumpkin Soup", "Bumpkin Salad", "Antipasto"],
                foodFed: [],
                fedAt: now,
              },
              energy: 0,
              experience: level85XP, // Level 85
              pettedAt: now,
              traits: {
                type: "Dragon",
                fur: "Blue",
                accessory: "Crown",
                bib: "Baby Bib",
                aura: "No Aura",
              },
              coordinates: { x: 1, y: 1 },
            },
          },
        },
        inventory: {
          "Bumpkin Salad": new Decimal(10),
        },
      },
      action: {
        type: "pet.fed",
        petId: 1,
        food: "Bumpkin Salad",
      },
      createdAt: now,
    });
    const petData = state.pets?.nfts?.[1];

    expect(petData?.requests.foodFed).toEqual<CookableName[]>([
      "Bumpkin Salad",
    ]);

    expect(petData?.requests.fedAt).toEqual(now);
    // Bumpkin Salad: 70 base pet XP
    expect(petData?.experience).toEqual(level85XP + 70 * 1.5);
  });

  it("gives energy boost for vip during paw prints season", () => {
    jest.useFakeTimers();
    jest.setSystemTime(CHAPTERS["Paw Prints"].startDate);
    const now = Date.now();

    const state = feedPet({
      state: {
        ...INITIAL_FARM,
        pets: {
          common: {
            Barkley: {
              name: "Barkley",
              requests: {
                fedAt: now,
                food: ["Pumpkin Soup", "Bumpkin Salad", "Antipasto"],
                foodFed: [],
              },
              energy: 0,
              experience: 0,
              pettedAt: now,
            },
          },
        },
        collectibles: {
          Barkley: [
            {
              createdAt: now,
              id: "1",
              readyAt: now,
              coordinates: { x: 1, y: 1 },
            },
          ],
        },
        inventory: {
          "Bumpkin Salad": new Decimal(10),
        },
        vip: {
          expiresAt: now + 1000 * 60 * 60 * 24 * 30,
          bundles: [],
        },
      },
      action: {
        type: "pet.fed",
        petId: "Barkley",
        food: "Bumpkin Salad",
      },
      createdAt: now,
    });
    const BarkleyData = state.pets?.common?.Barkley;

    // 70 (Bumpkin Salad) + 5
    expect(BarkleyData?.energy).toEqual(75);
    expect(state.boostsUsedAt?.["VIP Access"]).toEqual(now);
  });

  it("gives +5 energy boost for Walrus Onesie", () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2025-10-16T00:00:00.000Z"));
    const now = Date.now();

    const state = feedPet({
      state: {
        ...INITIAL_FARM,
        bumpkin: {
          ...INITIAL_FARM.bumpkin,
          equipped: {
            ...INITIAL_FARM.bumpkin.equipped,
            onesie: "Walrus Onesie",
          },
        },
        pets: {
          common: {
            Barkley: {
              name: "Barkley",
              requests: {
                fedAt: now,
                food: ["Pumpkin Soup", "Bumpkin Salad", "Antipasto"],
                foodFed: [],
              },
              energy: 0,
              experience: 0,
              pettedAt: now,
            },
          },
        },
        collectibles: {
          Barkley: [
            {
              createdAt: now,
              id: "1",
              readyAt: now,
              coordinates: { x: 1, y: 1 },
            },
          ],
        },
        inventory: {
          "Bumpkin Salad": new Decimal(10),
        },
      },
      action: {
        type: "pet.fed",
        petId: "Barkley",
        food: "Bumpkin Salad",
      },
      createdAt: now,
    });
    const BarkleyData = state.pets?.common?.Barkley;

    // 70 (Bumpkin Salad) + 5
    expect(BarkleyData?.energy).toEqual(75);
    expect(state.boostsUsedAt?.["Walrus Onesie"]).toEqual(now);
  });

  it("feeds pets for free with Paw Aura", () => {
    const state = feedPet({
      state: {
        ...INITIAL_FARM,
        bumpkin: {
          ...INITIAL_FARM.bumpkin,
          equipped: {
            ...INITIAL_FARM.bumpkin.equipped,
            aura: "Paw Aura",
          },
        },
        pets: {
          common: {
            Barkley: {
              name: "Barkley",
              requests: {
                food: ["Bumpkin Salad"],
                foodFed: [],
                fedAt: now,
              },
              energy: 0,
              experience: 0,
              pettedAt: now,
            },
          },
        },
        collectibles: {
          Barkley: [
            {
              createdAt: now,
              id: "1",
              readyAt: now,
              coordinates: { x: 1, y: 1 },
            },
          ],
        },
        inventory: {
          "Bumpkin Salad": new Decimal(0),
        },
      },
      action: {
        type: "pet.fed",
        petId: "Barkley",
        food: "Bumpkin Salad",
      },
      createdAt: now,
    });

    expect(state.inventory["Bumpkin Salad"]).toEqual(new Decimal(0));
    expect(state.boostsUsedAt?.["Paw Aura"]).toEqual(now);
  });

  it("adds Beast Shoes XP to medium food requests", () => {
    const state = feedPet({
      state: {
        ...INITIAL_FARM,
        bumpkin: {
          ...INITIAL_FARM.bumpkin,
          equipped: {
            ...INITIAL_FARM.bumpkin.equipped,
            shoes: "Beast Shoes",
          },
        },
        pets: {
          common: {
            Barkley: {
              name: "Barkley",
              requests: {
                food: ["Fried Tofu"],
                foodFed: [],
                fedAt: now,
              },
              energy: 0,
              experience: 0,
              pettedAt: now,
            },
          },
        },
        collectibles: {
          Barkley: [
            {
              createdAt: now,
              id: "1",
              readyAt: now,
              coordinates: { x: 1, y: 1 },
            },
          ],
        },
        inventory: {
          "Fried Tofu": new Decimal(1),
        },
      },
      action: {
        type: "pet.fed",
        petId: "Barkley",
        food: "Fried Tofu",
      },
      createdAt: now,
    });

    // 85 (Fried Tofu) + 100 Beast Shoes on a medium request
    expect(state.pets?.common?.Barkley?.experience).toEqual(185);
    expect(state.boostsUsedAt?.["Beast Shoes"]).toEqual(now);
  });

  it("adds Beast Shoes XP to medium food requests for level 27 pets", () => {
    const state = feedPet({
      state: {
        ...INITIAL_FARM,
        bumpkin: {
          ...INITIAL_FARM.bumpkin,
          equipped: {
            ...INITIAL_FARM.bumpkin.equipped,
            shoes: "Beast Shoes",
          },
        },
        pets: {
          common: {
            Barkley: {
              name: "Barkley",
              requests: {
                food: ["Fried Tofu"],
                foodFed: [],
                fedAt: now,
              },
              energy: 0,
              experience: 35100,
              pettedAt: now,
            },
          },
        },
        collectibles: {
          Barkley: [
            {
              createdAt: now,
              id: "1",
              readyAt: now,
              coordinates: { x: 1, y: 1 },
            },
          ],
        },
        inventory: {
          "Fried Tofu": new Decimal(1),
        },
      },
      action: {
        type: "pet.fed",
        petId: "Barkley",
        food: "Fried Tofu",
      },
      createdAt: now,
    });

    // Fried Tofu: 85 base pet XP
    expect(state.pets?.common?.Barkley?.experience).toEqual(
      35100 + 85 * 1.1 + 100,
    );
  });

  it("does not record Beast Shoes for easy food requests", () => {
    const state = feedPet({
      state: {
        ...INITIAL_FARM,
        bumpkin: {
          ...INITIAL_FARM.bumpkin,
          equipped: {
            ...INITIAL_FARM.bumpkin.equipped,
            shoes: "Beast Shoes",
          },
        },
        pets: {
          common: {
            Barkley: {
              name: "Barkley",
              requests: {
                food: ["Pumpkin Soup"],
                foodFed: [],
                fedAt: now,
              },
              energy: 0,
              experience: 0,
              pettedAt: now,
            },
          },
        },
        collectibles: {
          Barkley: [
            {
              createdAt: now,
              id: "1",
              readyAt: now,
              coordinates: { x: 1, y: 1 },
            },
          ],
        },
        inventory: {
          "Pumpkin Soup": new Decimal(1),
        },
      },
      action: {
        type: "pet.fed",
        petId: "Barkley",
        food: "Pumpkin Soup",
      },
      createdAt: now,
    });

    expect(state.boostsUsedAt?.["Beast Shoes"]).toBeUndefined();
  });

  it("adds Beast Shoes XP to hard food requests", () => {
    const state = feedPet({
      state: {
        ...INITIAL_FARM,
        bumpkin: {
          ...INITIAL_FARM.bumpkin,
          equipped: {
            ...INITIAL_FARM.bumpkin.equipped,
            shoes: "Beast Shoes",
          },
        },
        pets: {
          common: {
            Barkley: {
              name: "Barkley",
              requests: {
                food: ["Antipasto"],
                foodFed: [],
                fedAt: now,
              },
              energy: 0,
              experience: 5500,
              pettedAt: now,
            },
          },
        },
        collectibles: {
          Barkley: [
            {
              createdAt: now,
              id: "1",
              readyAt: now,
              coordinates: { x: 1, y: 1 },
            },
          ],
        },
        inventory: {
          Antipasto: new Decimal(1),
        },
      },
      action: {
        type: "pet.fed",
        petId: "Barkley",
        food: "Antipasto",
      },
      createdAt: now,
    });

    // 5,500 + 275 (Antipasto) + 250 Beast Shoes on a hard request
    expect(state.pets?.common?.Barkley?.experience).toEqual(6025);
    expect(state.boostsUsedAt?.["Beast Shoes"]).toEqual(now);
  });

  describe("getPetFoodRequests", () => {
    it("omits the hard request if the pet is less than level 10", () => {
      const pet: Pet = {
        name: "Barkley",
        requests: {
          food: ["Pumpkin Soup", "Bumpkin Salad", "Antipasto"],
          fedAt: now,
        },
        energy: 100,
        experience: 0,
        pettedAt: now,
      };
      const { level: petLevel } = getPetLevel(pet.experience);
      const requests = getPetFoodRequests(pet, petLevel);
      expect(requests).toEqual(["Pumpkin Soup", "Bumpkin Salad"]);
      // Make sure the original requests are not modified
      expect(pet.requests.food).toEqual([
        "Pumpkin Soup",
        "Bumpkin Salad",
        "Antipasto",
      ]);
    });

    it("includes the hard request if the pet is level 10 or higher", () => {
      const pet: Pet = {
        name: "Barkley",
        requests: {
          food: ["Pumpkin Soup", "Bumpkin Salad", "Antipasto"],
          fedAt: now,
        },
        energy: 100,
        experience: 5500, // Level 10
        pettedAt: now,
      };
      const { level: petLevel } = getPetLevel(pet.experience);
      const requests = getPetFoodRequests(pet, petLevel);
      expect(requests).toEqual(["Pumpkin Soup", "Bumpkin Salad", "Antipasto"]);
      // Make sure the original requests are not modified
      expect(pet.requests.food).toEqual([
        "Pumpkin Soup",
        "Bumpkin Salad",
        "Antipasto",
      ]);
    });
  });
});

describe("feedPet before PET_FOOD_REBALANCE", () => {
  // Mainnet, no Beta Pass, the day before the public start (Fri 18 Dec 2026),
  // so requested foods still pay the flat tier XP. createdAt is pinned to reach
  // this pre-flag path; delete this block with the flag.
  const now = new Date("2026-12-17T12:00:00Z").getTime();
  const previousNetwork = CONFIG.NETWORK;

  beforeEach(() => {
    CONFIG.NETWORK = "mainnet";
  });

  afterEach(() => {
    CONFIG.NETWORK = previousNetwork;
  });

  it("gives the flat medium XP for Bumpkin Salad", () => {
    const state = feedPet({
      state: {
        ...INITIAL_FARM,
        pets: {
          common: {
            Barkley: {
              name: "Barkley",
              requests: {
                fedAt: now,
                food: ["Pumpkin Soup", "Bumpkin Salad", "Antipasto"],
                foodFed: [],
              },
              energy: 0,
              experience: 100,
              pettedAt: now,
            },
          },
        },
        inventory: {
          "Bumpkin Salad": new Decimal(10),
        },
        collectibles: {
          Barkley: [
            {
              // Placed in the past: isCollectibleBuilt reads Date.now().
              createdAt: 0,
              id: "1",
              readyAt: 0,
              coordinates: { x: 1, y: 1 },
            },
          ],
        },
      },
      action: {
        type: "pet.fed",
        petId: "Barkley",
        food: "Bumpkin Salad",
      },
      createdAt: now,
    });
    const BarkleyData = state.pets?.common?.Barkley;

    // Medium requests gave a flat 100 base pet XP and energy
    expect(BarkleyData?.energy).toEqual(100);
    // 100 starting XP + 100 (Bumpkin Salad)
    expect(BarkleyData?.experience).toEqual(200);
  });
});

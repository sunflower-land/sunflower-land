import {
  CROWD_BUDGETS,
  type CrowdBudget,
  type DetailCandidate,
  assignCrowdDetail,
  crowdPlatform,
} from "./crowdDetail";

const budget = (overrides: Partial<CrowdBudget> = {}): CrowdBudget => ({
  ...CROWD_BUDGETS.desktop,
  fullDetail: 3,
  names: 3,
  ...overrides,
});

/** A player at (x, y) with a 20 x 4 name centred 12 px below them. */
const player = (
  id: string,
  distance: number,
  x = distance * 100,
  y = 0,
  priority = false,
): DetailCandidate => ({
  id,
  distance,
  priority,
  name: { x: x - 10, y: y + 10, width: 20, height: 4 },
});

describe("assignCrowdDetail", () => {
  it("gives full detail to the nearest players, up to the budget", () => {
    const { full } = assignCrowdDetail(
      [player("d", 4), player("a", 1), player("c", 3), player("b", 2)],
      budget({ fullDetail: 2 }),
    );

    expect([...full].sort()).toEqual(["a", "b"]);
  });

  it("puts priority players (followed, interacting) first", () => {
    const { full, names } = assignCrowdDetail(
      [player("a", 1), player("b", 2), player("friend", 9, 900, 0, true)],
      budget({ fullDetail: 2, names: 1 }),
    );

    expect([...full].sort()).toEqual(["a", "friend"]);
    expect([...names]).toEqual(["friend"]);
  });

  it("shows names only for full-detail players, up to the name budget", () => {
    const { names } = assignCrowdDetail(
      [player("a", 1), player("b", 2), player("c", 3), player("d", 4)],
      budget({ fullDetail: 3, names: 2 }),
    );

    expect([...names].sort()).toEqual(["a", "b"]);
  });

  it("drops a name that would overlap a nearer player's name", () => {
    // b's name sits on top of a's; c's is clear of both.
    const { full, names } = assignCrowdDetail(
      [
        player("a", 1, 100, 100),
        player("b", 2, 105, 101),
        player("c", 3, 200, 100),
      ],
      budget({ fullDetail: 3, names: 3 }),
    );

    expect([...full].sort()).toEqual(["a", "b", "c"]);
    expect([...names].sort()).toEqual(["a", "c"]);
  });

  it("keeps names that only touch", () => {
    const { names } = assignCrowdDetail(
      [player("a", 1, 100, 100), player("b", 2, 120, 100)],
      budget(),
    );

    expect([...names].sort()).toEqual(["a", "b"]);

    // ... on either side, and above or below
    const { names: around } = assignCrowdDetail(
      [
        player("a", 1, 100, 100),
        player("left", 2, 80, 100),
        player("below", 3, 100, 104),
        player("above", 4, 100, 96),
      ],
      budget({ fullDetail: 4, names: 4 }),
    );
    expect([...around].sort()).toEqual(["a", "above", "below", "left"]);
  });

  it("names a priority player before a nearer one when the names overlap", () => {
    const { names } = assignCrowdDetail(
      [player("a", 1, 100, 100), player("friend", 2, 102, 100, true)],
      budget(),
    );

    expect([...names]).toEqual(["friend"]);
  });

  it("handles an empty crowd", () => {
    const { full, names } = assignCrowdDetail([], budget());
    expect(full.size).toBe(0);
    expect(names.size).toBe(0);
  });
});

describe("crowdPlatform", () => {
  it("is phone for narrow or touch-first screens", () => {
    expect(crowdPlatform({ cssWidth: 390, coarsePointer: true })).toBe("phone");
    expect(crowdPlatform({ cssWidth: 400, coarsePointer: false })).toBe(
      "phone",
    );
    expect(crowdPlatform({ cssWidth: 1024, coarsePointer: true })).toBe(
      "phone",
    );
  });

  it("is desktop for a wide screen with a mouse", () => {
    expect(crowdPlatform({ cssWidth: 1440, coarsePointer: false })).toBe(
      "desktop",
    );
  });
});

describe("CROWD_BUDGETS", () => {
  it("gives phones less than desktops", () => {
    const keys: (keyof CrowdBudget)[] = [
      "fullDetail",
      "names",
      "outfits",
      "loadConcurrency",
    ];
    keys.forEach((key) =>
      expect(CROWD_BUDGETS.phone[key]).toBeLessThanOrEqual(
        CROWD_BUDGETS.desktop[key],
      ),
    );
  });

  it("never names more players than get full detail", () => {
    (["phone", "desktop"] as const).forEach((platform) =>
      expect(CROWD_BUDGETS[platform].names).toBeLessThanOrEqual(
        CROWD_BUDGETS[platform].fullDetail,
      ),
    );
  });
});

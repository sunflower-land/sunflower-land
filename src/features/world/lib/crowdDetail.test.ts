import { describe, expect, it } from "vite-plus/test";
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

  it("names everyone when no more are in view than the name budget", () => {
    // b's name sits on top of a's, but three players are not a crowd
    const { names } = assignCrowdDetail(
      [
        player("a", 1, 100, 100),
        player("b", 2, 105, 101),
        player("c", 3, 200, 100),
      ],
      budget({ fullDetail: 3, names: 3 }),
    );

    expect([...names].sort()).toEqual(["a", "b", "c"]);
  });

  describe("in a crowd (more in view than the name budget)", () => {
    // Four in view, three names: thinning is on
    const crowd = budget({ fullDetail: 4, names: 3 });
    const far = player("far", 9, 900, 900);

    it("drops a name that would overlap a nearer player's name", () => {
      // b's name sits on top of a's; c's is clear of both.
      const { full, names } = assignCrowdDetail(
        [
          player("a", 1, 100, 100),
          player("b", 2, 105, 101),
          player("c", 3, 200, 100),
          far,
        ],
        crowd,
      );

      expect([...full].sort()).toEqual(["a", "b", "c", "far"]);
      expect([...names].sort()).toEqual(["a", "c", "far"]);
    });

    it("keeps names that only touch", () => {
      const { names } = assignCrowdDetail(
        [
          player("a", 1, 100, 100),
          player("left", 2, 80, 100),
          player("below", 3, 100, 104),
          player("above", 4, 100, 96),
          far,
        ],
        budget({ fullDetail: 5, names: 4 }),
      );
      expect([...names].sort()).toEqual(["a", "above", "below", "left"]);
    });

    it("names a priority player before a nearer one when the names overlap", () => {
      const { names } = assignCrowdDetail(
        [
          player("a", 1, 100, 100),
          player("friend", 2, 102, 100, true),
          player("c", 3, 300, 100),
          far,
        ],
        crowd,
      );

      expect([...names].sort()).toEqual(["c", "far", "friend"]);
    });

    it("keeps a showing name when a nearer player without one walks up", () => {
      // b has its name up. a is nearer and its name would cover b's, but
      // a's is not showing: b keeps its name instead of the two swapping.
      const { names } = assignCrowdDetail(
        [
          player("a", 1, 100, 100),
          { ...player("b", 2, 105, 101), named: true },
          { ...player("c", 3, 200, 100), named: true },
          far,
        ],
        crowd,
      );

      expect([...names].sort()).toEqual(["b", "c", "far"]);
    });

    it("drops the farther of two showing names once they overlap", () => {
      const { names } = assignCrowdDetail(
        [
          { ...player("a", 1, 100, 100), named: true },
          { ...player("b", 2, 105, 101), named: true },
          player("c", 3, 200, 100),
          far,
        ],
        crowd,
      );

      expect([...names].sort()).toEqual(["a", "c", "far"]);
    });

    it("needs the gap clear to bring a name back, not to keep one", () => {
      // 20 px names: a at x 90..110, b at x 112..132, 2 px apart
      const gap = { x: 4, y: 2 };
      const a = { ...player("a", 1, 100, 100), named: true };
      const b = player("b", 2, 122, 100);
      const c = player("c", 3, 300, 100);

      // Not showing: 2 px is inside the 4 px gap, so b stays hidden
      const hidden = assignCrowdDetail([a, b, c, far], crowd, gap);
      expect(hidden.names.has("b")).toBe(false);

      // Showing: the same 2 px is enough to stay
      const kept = assignCrowdDetail(
        [a, { ...b, named: true }, c, far],
        crowd,
        gap,
      );
      expect(kept.names.has("b")).toBe(true);
    });

    it("never shows more names than the budget", () => {
      const { names } = assignCrowdDetail(
        [
          { ...player("a", 1), named: true },
          { ...player("b", 2), named: true },
          { ...player("c", 3), named: true },
          { ...player("d", 4), named: true },
        ],
        crowd,
      );

      expect([...names].sort()).toEqual(["a", "b", "c"]);
    });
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

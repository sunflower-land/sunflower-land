import { describe, expect, it } from "vite-plus/test";
import { getSkillRankDescription } from "./getSkillRankDescription";
import { translate } from "lib/i18n/translate";
import { SKILL_RANKS } from "features/game/types/bumpkinSkills";
import { getKeys } from "lib/object";

type T = Parameters<typeof getSkillRankDescription>[2];
const t = translate as unknown as T;

describe("getSkillRankDescription — floating point safety", () => {
  // No rank of any upgradeable skill may surface a float artefact (a long run of
  // 0s/9s from lossy decimal maths). All maxLevel === 3, so ranks 1..3 cover it.
  it("never renders a floating point artefact for any skill/rank", () => {
    const offenders: string[] = [];

    for (const name of getKeys(SKILL_RANKS)) {
      for (let rank = 1; rank <= 3; rank++) {
        const { buff, debuff } = getSkillRankDescription(name, rank, t);
        const lines = [...(Array.isArray(buff) ? buff : [buff]), debuff ?? ""];
        for (const line of lines) {
          if (/\d{5,}/.test(line)) {
            offenders.push(`${name} rank ${rank}: "${line}"`);
          }
        }
      }
    }

    expect(offenders).toEqual([]);
  });
});

describe("getSkillRankDescription — oil skills", () => {
  it("reads as a cooking speed rather than a time cut", () => {
    expect(getSkillRankDescription("Swift Sizzle", 1, t).buff).toEqual(
      "1.67x Fire Pit cooking speed with oil",
    );
    expect(getSkillRankDescription("Turbo Fry", 3, t).buff).toEqual(
      "2.5x Kitchen cooking speed with oil",
    );
    expect(getSkillRankDescription("Fry Frenzy", 3, t).buff).toEqual(
      "3.33x Deli cooking speed with oil",
    );
  });
});

describe("getSkillRankDescription — Healthy Livestock", () => {
  it("shows only the sickness cut at rank 1 (no spread benefit yet)", () => {
    const { buff, debuff } = getSkillRankDescription("Healthy Livestock", 1, t);

    expect(buff).toEqual("x0.5 chance of sickness");
    // The spread line is a positive effect folded into the buff, never a debuff.
    expect(debuff).toBeUndefined();
  });

  // Ranks 2/3 add the spread reduction to the (positive) buff line so it renders
  // for the owned rank — the skill has no tree `boosts.debuff` to host it.
  it.each([
    [2, "x0.5 chance of sickness, -50% chance of it spreading"],
    [3, "x0.5 chance of sickness, -99% chance of it spreading"],
  ])("folds the spread reduction into the rank %s buff", (rank, expected) => {
    const { buff, debuff } = getSkillRankDescription(
      "Healthy Livestock",
      rank,
      t,
    );

    expect(buff).toEqual(expected);
    expect(debuff).toBeUndefined();
  });
});

describe("getSkillRankDescription — Frenzied Fish", () => {
  it("shows its own ranks by default", () => {
    expect(
      [1, 2, 3].map((rank) =>
        getSkillRankDescription("Frenzied Fish", rank, t),
      ),
    ).toEqual([
      { buff: "During fish frenzy, +1 fish and 50% chance of +1 fish" },
      { buff: "During fish frenzy, +2 fish and 50% chance of +1 fish" },
      { buff: "During fish frenzy, +3 fish" },
    ]);
  });

  it("shows the ranks of the weather before the one-day events", () => {
    expect(
      [1, 2, 3].map((rank) =>
        getSkillRankDescription("Frenzied Fish", rank, t, { weather: true }),
      ),
    ).toEqual([
      { buff: "During fish frenzy, 60% chance of +1 fish" },
      { buff: "During fish frenzy, +1 fish" },
      { buff: "During fish frenzy, +1 fish and 20% chance of +1 fish" },
    ]);
  });
});

import { describe, expect, it } from "vitest";
import type { CardDetailSkillEffect } from "#content/lib/domain/card-detail.js";
import {
  describeSkill,
  INVALID_CHARACTER_RANK,
  maxSkillLevel,
  type SkillDescriptionInput
} from "./card-skill";

/** An effect whose value at each level `n` is `values[n - 1]`. */
const effect = (
  id: number,
  values: number[],
  extra: Partial<CardDetailSkillEffect> = {},
  duration: number | null = 5
): CardDetailSkillEffect => ({
  id,
  type: "score_up",
  notesJudgmentType: null,
  activateCharacterRank: null,
  activateUnitCount: null,
  activateLife: null,
  skillEnhance: null,
  details: values.map((value, index) => ({
    level: index + 1,
    activateEffectDuration: duration,
    activateEffectValue: value,
    activateEffectValue2: null,
    activateEffectValueType: "rate"
  })),
  ...extra
});

const describeWith = (
  description: string,
  effects: CardDetailSkillEffect[],
  input: Partial<Omit<SkillDescriptionInput, "skill">> = {}
) =>
  describeSkill({
    skill: { description, effects },
    skillLevel: 1,
    characterRank: 1,
    unitCount: 1,
    characterName: "Miku",
    ...input
  });

describe("describeSkill single placeholders", () => {
  const effects = [
    effect(1, [100, 110], {
      skillEnhance: {
        activateEffectValue: 10,
        skillEnhanceType: "sub_unit_score_up",
        skillEnhanceCondition: null
      }
    })
  ];

  it("fills the duration and value at the skill level", () => {
    expect(describeWith("{{1;d}}s: +{{1;v}}%", effects, { skillLevel: 2 }).text).toBe("5s: +110%");
  });

  it("fills the enhance value and the enhanced total", () => {
    expect(describeWith("{{1;e}} / {{1;m}}", effects).text).toBe("10 / 150");
  });

  it("fills the character name", () => {
    expect(describeWith("{{9;c}} only", []).text).toBe("Miku only");
  });

  it("keeps a placeholder it cannot fill", () => {
    const plain = [effect(1, [100], {}, null)];
    expect(describeWith("{{2;v}} {{1;v}}", plain, { skillLevel: 3 }).text).toBe("{{2;v}} {{1;v}}");
    expect(describeWith("{{1;d}} {{1;e}} {{1;m}} {{1;x}}", plain).text).toBe(
      "{{1;d}} {{1;e}} {{1;m}} {{1;x}}"
    );
  });

  it("keeps a value placeholder whose value is missing", () => {
    const missing = [effect(1, [100])];
    missing[0].details[0].activateEffectValue = null;
    expect(describeWith("{{1;v}}", missing).text).toBe("{{1;v}}");
  });

  it("reads the enhanced total without a base value as the enhance alone", () => {
    const enhanced = [
      effect(1, [0], {
        skillEnhance: {
          activateEffectValue: 4,
          skillEnhanceType: null,
          skillEnhanceCondition: null
        }
      })
    ];
    enhanced[0].details[0].activateEffectValue = null;
    expect(describeWith("{{1;m}}", enhanced).text).toBe("20");
  });

  it("treats an empty description as empty text", () => {
    expect(
      describeSkill({
        skill: { description: null, effects: [] },
        skillLevel: 1,
        characterRank: 1,
        unitCount: 1,
        characterName: "Miku"
      })
    ).toEqual({ text: "", usesCharacterRank: false, usesUnitCount: false });
  });
});

describe("describeSkill character rank placeholders", () => {
  const rankEffects = [
    effect(1, [10], { activateCharacterRank: 1 }),
    effect(2, [30], { activateCharacterRank: 3 }),
    effect(3, [50], { activateCharacterRank: 10 })
  ];

  it("picks the effect of the current rank or the rank below it", () => {
    expect(describeWith("{{1,3;r}}", rankEffects, { characterRank: 2 })).toEqual({
      text: "10",
      usesCharacterRank: true,
      usesUnitCount: false
    });
    expect(describeWith("{{1,3;r}}", rankEffects, { characterRank: 4 }).text).toBe("30");
  });

  it("uses the top effect above the highest rank", () => {
    expect(describeWith("{{1,3;r}}", rankEffects, { characterRank: 99 }).text).toBe("50");
  });

  it("answers 0 between ranks that have an effect", () => {
    expect(describeWith("{{1,3;r}}", rankEffects, { characterRank: 6 }).text).toBe("0");
  });

  it("reports a rank below the lowest one as invalid", () => {
    expect(describeWith("+{{1,3;r}}%", rankEffects, { characterRank: 0 }).text).toBe(
      INVALID_CHARACTER_RANK
    );
  });

  it("keeps the placeholder when the effects have no rank", () => {
    const result = describeWith("{{1,2;r}}", [effect(1, [10]), effect(2, [20])]);
    expect(result).toEqual({ text: "{{1,2;r}}", usesCharacterRank: true, usesUnitCount: false });
  });
});

describe("describeSkill base plus rank placeholders", () => {
  const effects = [
    effect(10, [100]),
    effect(11, [5], { activateCharacterRank: 1 }),
    effect(12, [15], { activateCharacterRank: 3 }),
    effect(13, [25], { activateCharacterRank: 10 })
  ];

  it("adds the rank effect to the base effect", () => {
    expect(describeWith("{{10,13;s}}", effects, { characterRank: 3 }).text).toBe("115");
    expect(describeWith("{{10,13;s}}", effects, { characterRank: 50 }).text).toBe("125");
  });

  it("answers 0 between ranks and invalid below the lowest", () => {
    expect(describeWith("{{10,13;s}}", effects, { characterRank: 6 }).text).toBe("0");
    expect(describeWith("{{10,13;s}}", effects, { characterRank: 0 }).text).toBe(
      INVALID_CHARACTER_RANK
    );
  });

  it("keeps the placeholder without rank effects", () => {
    expect(describeWith("{{10,12;s}}", [effect(10, [1]), effect(12, [2])]).text).toBe(
      "{{10,12;s}}"
    );
  });

  it("does not report the rank as used by this form", () => {
    expect(describeWith("{{10,13;s}}", effects, { characterRank: 3 }).usesCharacterRank).toBe(
      false
    );
  });

  it("adds the top rank effect to the base effect for the max form", () => {
    expect(describeWith("{{10,13;v}}", effects).text).toBe("125");
    expect(describeWith("{{10,11;v}}", effects).text).toBe("105");
  });

  it("keeps the max form without a base or a ranked top effect", () => {
    expect(describeWith("{{9,13;v}}", effects).text).toBe("{{9,13;v}}");
    expect(describeWith("{{13,10;v}}", effects).text).toBe("{{13,10;v}}");
  });
});

describe("describeSkill unit count and enhance placeholders", () => {
  const effects = [
    effect(1, [100]),
    effect(2, [10], { activateUnitCount: 1 }),
    effect(3, [20], { activateUnitCount: 2 }),
    effect(4, [40])
  ];

  it("adds the effect of the unit count to the base", () => {
    expect(describeWith("{{1,3;u}}", effects, { unitCount: 2 })).toEqual({
      text: "120",
      usesCharacterRank: false,
      usesUnitCount: true
    });
  });

  it("keeps the placeholder without a unit count or a matching effect", () => {
    expect(describeWith("{{1,3;u}}", effects, { unitCount: 0 }).text).toBe("{{1,3;u}}");
    expect(describeWith("{{1,3;u}}", effects, { unitCount: 5 }).text).toBe("{{1,3;u}}");
  });

  it("adds the other effect to the base", () => {
    expect(describeWith("{{1,4;o}}", effects).text).toBe("140");
    expect(describeWith("{{1,9;o}}", effects).text).toBe("{{1,9;o}}");
  });

  it("counts a missing level as 0", () => {
    expect(describeWith("{{1,4;o}}", effects, { skillLevel: 2 }).text).toBe("0");
  });

  it("keeps a two-effect placeholder of an unknown kind", () => {
    expect(describeWith("{{1,4;z}}", effects).text).toBe("{{1,4;z}}");
  });
});

describe("maxSkillLevel", () => {
  it("reads the last level of the first effect", () => {
    expect(maxSkillLevel({ effects: [effect(1, [1, 2, 3, 4, 5])], maxSkillLevel: 4 })).toBe(5);
  });

  it("falls back to the rarity maximum without effect levels", () => {
    expect(maxSkillLevel({ effects: [], maxSkillLevel: 4 })).toBe(4);
    expect(maxSkillLevel({ effects: [effect(1, [])], maxSkillLevel: 3 })).toBe(3);
  });
});

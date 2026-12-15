// Fills a skill description's placeholders: `{{id;d}}` duration, `{{id;v}}`
// value, `{{id;e}}` / `{{id;m}}` skill enhance, `{{id;c}}` character name, and the two-effect
// forms `{{a,b;r|s|v|u|o}}` that depend on the character rank or the unit count.
import type { CardDetailSkill, CardDetailSkillEffect } from "#content/lib/domain/card-detail.js";

export type SkillDescriptionInput = {
  skill: Pick<CardDetailSkill, "description" | "effects">;
  skillLevel: number;
  characterRank: number;
  unitCount: number;
  characterName: string;
};

export type SkillDescription = {
  text: string;
  /** The description depends on the character rank (the page shows its slider). */
  usesCharacterRank: boolean;
  /** The description depends on the unit count (the page shows its slider). */
  usesUnitCount: boolean;
};

const SINGLE = /\{\{(\d+);(\w+)\}\}/g;
const DOUBLE = /\{\{(\d+),(\d+);(\w+)\}\}/g;

export const INVALID_CHARACTER_RANK = "# ERROR INVALID CHARACTER RANK #";

export const describeSkill = ({
  skill,
  skillLevel,
  characterRank,
  unitCount,
  characterName
}: SkillDescriptionInput): SkillDescription => {
  const effects = skill.effects;
  const byId = (id: number): CardDetailSkillEffect | undefined =>
    effects.find((effect) => effect.id === id);
  const valueAt = (effect: CardDetailSkillEffect | undefined): number =>
    effect?.details.find((detail) => detail.level === skillLevel)?.activateEffectValue ?? 0;
  const rankEffect = (maxRank: number): CardDetailSkillEffect | undefined =>
    effects.find((effect) =>
      characterRank > maxRank
        ? effect.activateCharacterRank === maxRank
        : effect.activateCharacterRank === characterRank ||
          effect.activateCharacterRank === characterRank - 1
    );

  let usesCharacterRank = false;
  let usesUnitCount = false;
  let text = skill.description ?? "";

  text = text.replace(SINGLE, (match, rawId: string, kind: string) => {
    if (kind === "c") return characterName;
    const effect = byId(Number(rawId));
    if (!effect) return match;
    const detail = effect.details.find((entry) => entry.level === skillLevel);
    if (!detail) return match;
    const enhance = effect.skillEnhance?.activateEffectValue;
    switch (kind) {
      case "d":
        return String(detail.activateEffectDuration ?? match);
      case "v":
        return String(detail.activateEffectValue ?? match);
      case "e":
        return enhance ? String(enhance) : match;
      case "m":
        return enhance ? String(enhance * 5 + (detail.activateEffectValue ?? 0)) : match;
      default:
        return match;
    }
  });

  let invalidRank = false;
  text = text.replace(DOUBLE, (match, rawFirst: string, rawSecond: string, kind: string) => {
    const first = Number(rawFirst);
    const second = Number(rawSecond);
    switch (kind) {
      case "r": {
        usesCharacterRank = true;
        const minRank = byId(first)?.activateCharacterRank;
        const maxRank = byId(second)?.activateCharacterRank;
        if (!minRank || !maxRank) return match;
        const current = rankEffect(maxRank);
        if (current) return String(valueAt(current));
        if (characterRank < minRank) invalidRank = true;
        return "0";
      }
      case "s": {
        const minRank = byId(first + 1)?.activateCharacterRank;
        const maxRank = byId(second)?.activateCharacterRank;
        if (!minRank || !maxRank) return match;
        const base = byId(first);
        const current = rankEffect(maxRank);
        if (base && current) return String(valueAt(base) + valueAt(current));
        if (characterRank < minRank) invalidRank = true;
        return "0";
      }
      case "v": {
        const maxRank = byId(second)?.activateCharacterRank;
        if (!maxRank) return match;
        const base = byId(first);
        const current = effects.find((effect) => effect.activateCharacterRank === maxRank);
        return base && current ? String(valueAt(base) + valueAt(current)) : match;
      }
      case "u": {
        usesUnitCount = true;
        if (unitCount <= 0) return match;
        const base = byId(first);
        const unit = effects.find((effect) => effect.activateUnitCount === unitCount);
        return base && unit ? String(valueAt(base) + valueAt(unit)) : match;
      }
      case "o": {
        const base = byId(first);
        const enhance = byId(second);
        return base && enhance ? String(valueAt(base) + valueAt(enhance)) : match;
      }
      default:
        return match;
    }
  });

  return {
    text: invalidRank ? INVALID_CHARACTER_RANK : text,
    usesCharacterRank,
    usesUnitCount
  };
};

/** The highest skill level of the first effect (the skill level slider maximum). */
export const maxSkillLevel = (
  skill: Pick<CardDetailSkill, "effects" | "maxSkillLevel">
): number => {
  const details = skill.effects[0]?.details ?? [];
  return details.length > 0 ? details[details.length - 1].level : skill.maxSkillLevel;
};

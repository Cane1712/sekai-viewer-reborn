import type { CardCharacter, CardSkill, CardSkillEffect, CardSkillEffectDetail } from "./cards.js";

// Fills a card skill description's placeholders, such as `{{1;d}}` (duration) and `{{1;v}}`
// (value), for one skill level. Ported from content-site's skill-description.ts.

type SelectedSkillEffect = {
  effect: CardSkillEffect;
  detail: CardSkillEffectDetail;
};

type FormatSkillDescriptionOptions = {
  skill: CardSkill;
  skillLevel: number;
  character?: CardCharacter | null;
};

const singlePlaceholderPattern = /\{\{(?<effectId>\d+);(?<kind>[dvemc])\}\}/g;
const doublePlaceholderPattern =
  /\{\{(?<baseEffectId>\d+),(?<bonusEffectId>\d+);(?<kind>[rsvuo])\}\}/g;

export const formatEffectValue = (value: number | null, type: string | null): string => {
  if (value === null) {
    return "--";
  }

  return type === "rate" ? `${value}%` : String(value);
};

const getEffectDetail = (
  effect: CardSkillEffect,
  skillLevel: number
): CardSkillEffectDetail | null =>
  effect.details.find((item) => item.level === skillLevel) ??
  effect.details[effect.details.length - 1] ??
  null;

export const getSelectedSkillEffects = (
  skill: CardSkill | null,
  skillLevel: number
): SelectedSkillEffect[] => {
  const effects = skill?.effects ?? [];

  return effects
    .map((effect) => {
      const detail = getEffectDetail(effect, skillLevel);
      return detail ? { effect, detail } : null;
    })
    .filter((item): item is SelectedSkillEffect => item !== null);
};

const getDetailValue = (effects: readonly SelectedSkillEffect[], effectId: number): number | null =>
  effects.find((item) => item.effect.id === effectId)?.detail.value ?? null;

const getBestMatchingEffectValue = ({
  effects,
  baseEffectId,
  bonusEffectId,
  matchEffect
}: {
  effects: readonly SelectedSkillEffect[];
  baseEffectId: number;
  bonusEffectId: number;
  matchEffect: (effect: CardSkillEffect) => boolean;
}): number | null => {
  const baseValue = getDetailValue(effects, baseEffectId) ?? 0;
  const bonusValue =
    effects.find((item) => item.effect.id !== baseEffectId && matchEffect(item.effect))?.detail
      .value ?? getDetailValue(effects, bonusEffectId);

  return bonusValue === null ? null : baseValue + bonusValue;
};

const formatSinglePlaceholder = ({
  match,
  effectId,
  kind,
  effects,
  character
}: {
  match: string;
  effectId: number;
  kind: string;
  effects: readonly SelectedSkillEffect[];
  character?: CardCharacter | null;
}): string => {
  if (kind === "c") {
    return character?.givenName ?? character?.firstName ?? match;
  }

  const selectedEffect = effects.find((item) => item.effect.id === effectId);
  if (!selectedEffect) {
    return match;
  }

  const { effect, detail } = selectedEffect;
  switch (kind) {
    case "d":
      return String(detail.duration ?? match);
    case "v":
      return String(detail.value ?? match);
    case "e":
      return String(effect.enhanceValue ?? match);
    case "m": {
      const enhanceValue = effect.enhanceValue;
      const baseValue = detail.value;
      return enhanceValue === null || enhanceValue === undefined || baseValue === null
        ? match
        : String(enhanceValue * 5 + baseValue);
    }
    default:
      return match;
  }
};

const formatDoublePlaceholder = ({
  match,
  baseEffectId,
  bonusEffectId,
  kind,
  effects
}: {
  match: string;
  baseEffectId: number;
  bonusEffectId: number;
  kind: string;
  effects: readonly SelectedSkillEffect[];
}): string => {
  const baseEffect = effects.find((item) => item.effect.id === baseEffectId)?.effect;
  const bonusEffect = effects.find((item) => item.effect.id === bonusEffectId)?.effect;

  switch (kind) {
    case "r": {
      const maxRank = bonusEffect?.activateCharacterRank;
      const value =
        maxRank === null || maxRank === undefined
          ? getDetailValue(effects, bonusEffectId)
          : effects.find((item) => item.effect.activateCharacterRank === maxRank)?.detail.value;
      return value === null || value === undefined ? match : String(value);
    }
    case "s":
    case "v": {
      const maxRank = bonusEffect?.activateCharacterRank;
      const value =
        maxRank === null || maxRank === undefined
          ? null
          : getBestMatchingEffectValue({
              effects,
              baseEffectId,
              bonusEffectId,
              matchEffect: (effect) => effect.activateCharacterRank === maxRank
            });
      return value === null ? match : String(value);
    }
    case "u": {
      const maxUnitCount = bonusEffect?.activateUnitCount;
      const value =
        maxUnitCount === null || maxUnitCount === undefined
          ? null
          : getBestMatchingEffectValue({
              effects,
              baseEffectId,
              bonusEffectId,
              matchEffect: (effect) => effect.activateUnitCount === maxUnitCount
            });
      return value === null ? match : String(value);
    }
    case "o": {
      const baseValue = baseEffect ? getDetailValue(effects, baseEffectId) : null;
      const bonusValue = bonusEffect ? getDetailValue(effects, bonusEffectId) : null;
      return baseValue === null || bonusValue === null ? match : String(baseValue + bonusValue);
    }
    default:
      return match;
  }
};

export const formatSkillDescription = ({
  skill,
  skillLevel,
  character
}: FormatSkillDescriptionOptions): string | null => {
  const description = skill.description ?? skill.shortDescription;
  if (!description) {
    return null;
  }

  const effects = getSelectedSkillEffects(skill, skillLevel);

  return description
    .replaceAll("\\n", "\n")
    .replace(singlePlaceholderPattern, (match: string, effectIdValue: string, kind: string) => {
      const effectId = Number(effectIdValue);
      return Number.isFinite(effectId)
        ? formatSinglePlaceholder({ match, effectId, kind, effects, character })
        : match;
    })
    .replace(
      doublePlaceholderPattern,
      (match: string, baseEffectIdValue: string, bonusEffectIdValue: string, kind: string) => {
        const baseEffectId = Number(baseEffectIdValue);
        const bonusEffectId = Number(bonusEffectIdValue);

        return Number.isFinite(baseEffectId) && Number.isFinite(bonusEffectId)
          ? formatDoublePlaceholder({ match, baseEffectId, bonusEffectId, kind, effects })
          : match;
      }
    );
};

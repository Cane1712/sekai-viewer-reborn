import { num, obj, objs, str, time, type Json } from "./values.js";

export const cardAttributes = ["cute", "cool", "pure", "happy", "mysterious"] as const;
export type CardAttribute = (typeof cardAttributes)[number];

export const cardRarities = [
  "rarity_1",
  "rarity_2",
  "rarity_3",
  "rarity_4",
  "rarity_birthday"
] as const;
export type CardRarity = (typeof cardRarities)[number];

/** Stars a rarity shows: 1–4, or 1 birthday icon. */
export const rarityStars = (rarity: string | null): number => {
  if (rarity === "rarity_birthday") return 1;
  const level = /^rarity_([1-4])$/.exec(rarity ?? "")?.[1];
  return level === undefined ? 0 : Number(level);
};

/** Whether a card has a trained art: rarity 3 and 4 only. */
export const canTrain = (rarity: string | null): boolean =>
  rarity === "rarity_3" || rarity === "rarity_4";

/**
 * A 3★ or 4★ card that comes already trained (`initialSpecialTrainingStatus: "done"`): it has
 * only the trained art, never the untrained one.
 */
export const trainedOnly = (card: {
  readonly rarity: string | null;
  readonly initialTrained?: boolean;
}): boolean => canTrain(card.rarity) && card.initialTrained === true;

export type CardCharacter = {
  readonly id: number;
  readonly firstName: string | null;
  readonly givenName: string | null;
  readonly unit: string | null;
};

export type CardSkillEffectDetail = {
  readonly level: number;
  readonly duration: number | null;
  readonly value: number | null;
  readonly value2: number | null;
  readonly valueType: string | null;
};

export type CardSkillEffect = {
  readonly id: number | null;
  readonly type: string | null;
  readonly activateCharacterRank: number | null;
  readonly activateUnitCount: number | null;
  readonly enhanceValue: number | null;
  readonly details: readonly CardSkillEffectDetail[];
};

export type CardSkill = {
  readonly name: string | null;
  readonly description: string | null;
  readonly shortDescription: string | null;
  /** The skill's kind, such as `score_up` or `life_recovery`. */
  readonly kind: string | null;
  readonly maxLevel: number;
  readonly effects: readonly CardSkillEffect[];
};

/** A card as lists and the card layer show it. */
export type Card = {
  readonly id: number;
  readonly prefix: string;
  readonly assetBundleName: string | null;
  readonly attr: string | null;
  readonly rarity: string | null;
  readonly maxLevel: number | null;
  readonly character: CardCharacter | null;
  readonly characterId: number | null;
  readonly supportUnit: string | null;
  readonly supplyType: string | null;
  readonly initialTrained: boolean;
  readonly releaseAt: number | null;
  readonly flavorText: string | null;
  readonly gachaPhrase: string | null;
  readonly skill: CardSkill | null;
};

const toCharacter = (value: unknown): CardCharacter | null => {
  const raw = obj(value);
  const id = num(raw?.id);
  if (!raw || id === null) return null;
  return {
    id,
    firstName: str(raw.firstName),
    givenName: str(raw.givenName),
    unit: str(raw.unit)
  };
};

const toSkill = (value: unknown, maxLevel: number): CardSkill | null => {
  const raw = obj(value);
  if (!raw) return null;
  return {
    name: null,
    description: str(raw.description),
    shortDescription: str(raw.shortDescription),
    kind: str(raw.descriptionSpriteName),
    maxLevel,
    effects: objs(raw.skillEffects).map((effect) => ({
      id: num(effect.id),
      type: str(effect.skillEffectType),
      activateCharacterRank: num(effect.activateCharacterRank),
      activateUnitCount: num(effect.activateUnitCount),
      enhanceValue: num(obj(effect.skillEnhance)?.activateEffectValue),
      details: objs(effect.skillEffectDetails)
        .map((detail) => ({
          level: num(detail.level) ?? 0,
          duration: num(detail.activateEffectDuration),
          value: num(detail.activateEffectValue),
          value2: num(detail.activateEffectValue2),
          valueType: str(detail.activateEffectValueType)
        }))
        .sort((a, b) => a.level - b.level)
    }))
  };
};

/** A card object of the master API (list item or `detail.card`), or null without an ID. */
export const toCard = (value: unknown): Card | null => {
  const raw: Json | null = obj(value);
  const id = num(raw?.id);
  if (!raw || id === null) return null;
  const rarity = obj(raw.cardRarity);
  const character = toCharacter(raw.character);
  const skill = toSkill(raw.skill, num(rarity?.maxSkillLevel) ?? 4);
  return {
    id,
    prefix: str(raw.prefix) ?? "",
    assetBundleName: str(raw.assetbundleName),
    attr: str(raw.attr),
    rarity: str(rarity?.cardRarityType) ?? str(raw.cardRarityType),
    maxLevel: num(rarity?.maxLevel),
    character,
    characterId: character?.id ?? num(raw.characterId),
    supportUnit: str(raw.supportUnit),
    supplyType: str(obj(raw.cardSupply)?.cardSupplyType),
    initialTrained: str(raw.initialSpecialTrainingStatus) === "done",
    releaseAt: time(raw.releaseAt),
    flavorText: str(raw.flavorText),
    gachaPhrase: str(raw.gachaPhrase),
    skill: skill && { ...skill, name: str(raw.cardSkillName) }
  };
};

export type CardPower = {
  readonly level: number;
  readonly performance: number;
  readonly technique: number;
  readonly stamina: number;
};

/**
 * Power by level from `params.cardParameters` (param1–3 = performance, technique, stamina).
 * JP sends rows (`[{cardLevel, cardParameterType, power}]`); TW, KR and CN send one list per
 * parameter (`{param1: [power at level 1, …]}`).
 */
export const toCardPowers = (params: unknown): CardPower[] => {
  const raw = obj(params)?.cardParameters;
  const lists = obj(raw);
  if (lists && !Array.isArray(raw)) {
    const at = (key: string, index: number): number =>
      Array.isArray(lists[key]) ? (num(lists[key][index]) ?? 0) : 0;
    const levels = Math.max(
      ...["param1", "param2", "param3"].map((key) =>
        Array.isArray(lists[key]) ? lists[key].length : 0
      )
    );
    return Array.from({ length: levels }, (_, index) => ({
      level: index + 1,
      performance: at("param1", index),
      technique: at("param2", index),
      stamina: at("param3", index)
    }));
  }
  const byLevel = new Map<number, { performance: number; technique: number; stamina: number }>();
  for (const item of objs(raw)) {
    const level = num(item.cardLevel);
    const power = num(item.power);
    const type = str(item.cardParameterType);
    if (level === null || power === null) continue;
    const entry = byLevel.get(level) ?? { performance: 0, technique: 0, stamina: 0 };
    if (type === "param1") entry.performance = power;
    else if (type === "param2") entry.technique = power;
    else if (type === "param3") entry.stamina = power;
    byLevel.set(level, entry);
  }
  return [...byLevel.entries()]
    .sort(([a], [b]) => a - b)
    .map(([level, values]) => ({ level, ...values }));
};

/** Bonus power of special training, from `params.specialTrainingPower*BonusFixed`. */
export const toTrainingBonus = (
  params: unknown
): { performance: number; technique: number; stamina: number } => {
  const raw = obj(params);
  return {
    performance: num(raw?.specialTrainingPower1BonusFixed) ?? 0,
    technique: num(raw?.specialTrainingPower2BonusFixed) ?? 0,
    stamina: num(raw?.specialTrainingPower3BonusFixed) ?? 0
  };
};

export type CardEpisode = {
  readonly id: number;
  readonly title: string;
  readonly part: string | null;
  readonly scenarioId: string | null;
  readonly assetBundleName: string | null;
  readonly bonus: { performance: number; technique: number; stamina: number };
};

export const toCardEpisodes = (value: unknown): CardEpisode[] =>
  objs(value)
    .map((episode) => {
      const id = num(episode.id);
      return id === null
        ? null
        : {
            id,
            title: str(episode.title) ?? "",
            part: str(episode.cardEpisodePartType),
            scenarioId: str(episode.scenarioId),
            assetBundleName: str(episode.assetbundleName),
            bonus: {
              performance: num(episode.power1BonusFixed) ?? 0,
              technique: num(episode.power2BonusFixed) ?? 0,
              stamina: num(episode.power3BonusFixed) ?? 0
            }
          };
    })
    .filter((episode): episode is CardEpisode => episode !== null);

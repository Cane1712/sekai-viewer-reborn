export type CharacterUnit = {
  id: string | null;
  gameCharacterId: string;
  unit: string | null;
  colorCode: string | null;
};

export type CharacterCatalogueItem = {
  id: string;
  firstName: string | null;
  givenName: string | null;
  name: string;
  /** Romanised name from `firstNameEnglish`/`givenNameEnglish`, such as `HATSUNE MIKU`. */
  romanizedName: string | null;
  height: number | null;
  seq: number | null;
  unit: string | null;
  unitRecord: CharacterUnit | null;
};

export type CharacterRelatedCard = {
  id: string;
  prefix: string | null;
  assetBundleName: string | null;
  attr: string | null;
  rarityType: string | null;
  initialSpecialTrainingStatus: string | null;
  releaseAt: number | null;
};

export type CharacterProfile = {
  birthday: string | null;
  characterVoice: string | null;
  favoriteFood: string | null;
  hatedFood: string | null;
  hobby: string | null;
  introduction: string | null;
  school: string | null;
  schoolYear: string | null;
  specialSkill: string | null;
  weak: string | null;
};

export type CharacterDetail = CharacterCatalogueItem & {
  unitName: string | null;
  profile: CharacterProfile | null;
  relatedCards: CharacterRelatedCard[];
  relatedCardTotal: number | null;
};

export const formatCharacterName = (
  firstName: string | null,
  givenName: string | null,
  fallbackId: string
): string => [firstName, givenName].filter(Boolean).join(" ") || `#${fallbackId}`;

/** The romanised name, or null when it only repeats the name (as in regions with romanised names). */
export const getVisibleRomanizedName = (
  character: Pick<CharacterCatalogueItem, "name" | "romanizedName">
): string | null => {
  const romanized = character.romanizedName;
  if (!romanized) return null;
  const simplify = (value: string): string => value.replace(/\s+/g, "").toLowerCase();
  return simplify(romanized) === simplify(character.name) ? null : romanized;
};

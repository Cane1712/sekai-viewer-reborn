// The images the filter rows show, from content-site's own static assets.
import { characterNameText } from "#classic/content-translation.svelte.js";
import { getLocalCharacterThumbnailAssetURL } from "#content/lib/assets/characters.js";
import { getDynamicStaticAssetURL } from "#content/lib/assets/static.js";

export type IconFilterOption<V extends string | number = string | number> = {
  value: V;
  label: string;
  src: string | null;
};

export const CLASSIC_ATTRIBUTES = ["cute", "mysterious", "cool", "happy", "pure"] as const;
export type ClassicAttribute = (typeof CLASSIC_ATTRIBUTES)[number];

/** The unit order; `none` is a Virtual Singer card without a support unit. */
export const CLASSIC_UNITS = [
  "light_sound",
  "idol",
  "street",
  "theme_park",
  "school_refusal",
  "piapro"
] as const;

export const characterIconURL = (characterId: number): string | null =>
  getLocalCharacterThumbnailAssetURL(characterId);

export const unitLogoURL = (unit: string): string | null => {
  const name = unit === "none" ? "piapro" : unit;
  return (CLASSIC_UNITS as readonly string[]).includes(name)
    ? getDynamicStaticAssetURL(`logos/logo_${name}.png`)
    : null;
};

/**
 * The small round unit marks the unit filter chips show (`logo_mini`), where the full
 * logo would be cut down to a fragment by the round avatar.
 */
export const unitMiniLogoURL = (unit: string): string | null => {
  const name = unit === "none" ? "piapro" : unit;
  return (CLASSIC_UNITS as readonly string[]).includes(name)
    ? getDynamicStaticAssetURL(`logos/logo_mini_${name}.png`)
    : null;
};

/** The round, white-rimmed attribute icons of the filter rows (the game's are squarish). */
export const attributeFilterIconURL = (attribute: string): string | null =>
  (CLASSIC_ATTRIBUTES as readonly string[]).includes(attribute)
    ? getDynamicStaticAssetURL(`card_attr/icon_attribute_${attribute}_round.png`)
    : null;

export const attributeIconURL = (attribute: string): string | null =>
  (CLASSIC_ATTRIBUTES as readonly string[]).includes(attribute)
    ? getDynamicStaticAssetURL(`card_attr/icon_attribute_${attribute}_64.png`)
    : null;

export const rarityStarURL = (kind: "normal" | "afterTraining" | "birthday"): string =>
  getDynamicStaticAssetURL(
    kind === "birthday" ? "card_rarity/rarity_birthday.png" : `card_rarity/rarity_star_${kind}.png`
  );

/**
 * Character filter options from any list of `{ id, name }`; the label follows the content
 * translation mode, so call it inside a `$derived`.
 */
export const characterFilterOptions = (
  characters: readonly { id: number; name: string }[]
): IconFilterOption<number>[] =>
  characters.map((character) => ({
    value: character.id,
    label: characterNameText(character.id, character.name),
    src: characterIconURL(character.id)
  }));

/** Unit filter options; `label` names each unit (from the unit profiles). */
export const unitFilterOptions = (
  units: readonly { unit: string; name: string }[]
): IconFilterOption<string>[] =>
  units.map((unit) => ({ value: unit.unit, label: unit.name, src: unitMiniLogoURL(unit.unit) }));

/** Attribute filter options; `labels` names each attribute. */
export const attributeFilterOptions = (
  labels: Record<ClassicAttribute, string>
): IconFilterOption<ClassicAttribute>[] =>
  CLASSIC_ATTRIBUTES.map((attribute) => ({
    value: attribute,
    label: labels[attribute],
    src: attributeFilterIconURL(attribute)
  }));

/** Adds or removes one value of a multi-select filter. */
export const toggleValue = <V>(selected: readonly V[], value: V): V[] =>
  selected.includes(value) ? selected.filter((entry) => entry !== value) : [...selected, value];

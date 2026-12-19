import { isUnitCode, unitKeyByCode, rarityStars } from "@platform/sekai-domain";
import type { NeoText } from "#lib/i18n/runtime.js";
import attrCoolUrl from "@platform/image-composer/assets/card-icons/icon_attribute_cool_64.png";
import attrCuteUrl from "@platform/image-composer/assets/card-icons/icon_attribute_cute_64.png";
import attrHappyUrl from "@platform/image-composer/assets/card-icons/icon_attribute_happy_64.png";
import attrMysteriousUrl from "@platform/image-composer/assets/card-icons/icon_attribute_mysterious_64.png";
import attrPureUrl from "@platform/image-composer/assets/card-icons/icon_attribute_pure_64.png";
import skillJudgmentUp from "#lib/assets/game-icons/skill_judgment_up.webp";
import unitLogoIdolUrl from "#lib/assets/unit-logos/logo_idol.png";
import unitLogoLightSoundUrl from "#lib/assets/unit-logos/logo_light_sound.png";
import unitLogoPiaproUrl from "#lib/assets/unit-logos/logo_piapro.png";
import unitLogoSchoolRefusalUrl from "#lib/assets/unit-logos/logo_school_refusal.png";
import unitLogoStreetUrl from "#lib/assets/unit-logos/logo_street.png";
import unitLogoThemeParkUrl from "#lib/assets/unit-logos/logo_theme_park.png";
import unitIdolUrl from "#lib/assets/unit-icons/icon_idol.png";
import unitLightSoundUrl from "#lib/assets/unit-icons/icon_light_sound.png";
import unitPiaproUrl from "#lib/assets/unit-icons/icon_piapro.png";
import unitSchoolRefusalUrl from "#lib/assets/unit-icons/icon_school_refusal.png";
import unitStreetUrl from "#lib/assets/unit-icons/icon_street.png";
import unitThemeParkUrl from "#lib/assets/unit-icons/icon_theme_park.png";
import skillLifeRecovery from "#lib/assets/game-icons/skill_life_recovery.webp";
import skillScoreUp from "#lib/assets/game-icons/skill_score_up.webp";

// Labels of game values. Keys live in packages/i18n-source/sekai-viewer-neo/content.json, and
// in common.json for characters and units.

export const characterName = (text: NeoText, id: number | null | undefined): string =>
  id ? text.t(`character.${id}`) : "—";

/** A character's given name ("Ichika"), where the full name does not fit. */
export const characterShortName = (text: NeoText, id: number | null | undefined): string =>
  id ? text.t(`character.short.${id}`) : "—";

/** A unit code of the master API ("light_sound") as its name. */
export const unitName = (text: NeoText, code: string | null | undefined): string =>
  isUnitCode(code) ? text.t(`unit.${unitKeyByCode[code]}`) : "—";

/** The game's icon for a unit (drawn on a white disc, `UnitIcon`). */
const unitIcons: Readonly<Record<string, string>> = {
  idol: unitIdolUrl,
  light_sound: unitLightSoundUrl,
  piapro: unitPiaproUrl,
  school_refusal: unitSchoolRefusalUrl,
  street: unitStreetUrl,
  theme_park: unitThemeParkUrl
};

export const unitIcon = (code: string | null | undefined): string | null =>
  (code && unitIcons[code]) || null;

/** The game's logo for a unit (drawn on a white plate: the Virtual Singer logo is black). */
const unitLogos: Readonly<Record<string, string>> = {
  idol: unitLogoIdolUrl,
  light_sound: unitLogoLightSoundUrl,
  piapro: unitLogoPiaproUrl,
  school_refusal: unitLogoSchoolRefusalUrl,
  street: unitLogoStreetUrl,
  theme_park: unitLogoThemeParkUrl
};

export const unitLogo = (code: string | null | undefined): string | null =>
  (code && unitLogos[code]) || null;

export const attrName = (text: NeoText, attr: string | null | undefined): string =>
  attr ? text.t(`content.attr.${attr}`) : "—";

/** "4★", or "BD" (birthday). */
export const rarityName = (text: NeoText, rarity: string | null | undefined): string =>
  rarity === "rarity_birthday"
    ? text.t("content.rarity.birthday")
    : `${rarityStars(rarity ?? null)}★`;

/** The game's icon for a card attribute. */
const attrIcons: Readonly<Record<string, string>> = {
  cool: attrCoolUrl,
  cute: attrCuteUrl,
  happy: attrHappyUrl,
  mysterious: attrMysteriousUrl,
  pure: attrPureUrl
};

export const attrIcon = (attr: string | null | undefined): string | null =>
  (attr && attrIcons[attr]) || null;

/** The game's icon for a skill type (`descriptionSpriteName`), taken from the game's own UI. */
const skillIcons: Readonly<Record<string, string>> = {
  score_up: skillScoreUp,
  life_recovery: skillLifeRecovery,
  judgment_up: skillJudgmentUp
};

export const skillIcon = (kind: string | null | undefined): string | null =>
  (kind && skillIcons[kind]) || null;

export const skillName = (text: NeoText, kind: string | null | undefined): string =>
  kind ? text.t(`content.skill.${kind}`) : "—";

export const eventTypeName = (text: NeoText, type: string | null | undefined): string =>
  type ? text.t(`content.eventType.${type}`) : "—";

export const attrColors: Readonly<Record<string, string>> = {
  cute: "#ff6699",
  cool: "#4455dd",
  pure: "#33bb55",
  happy: "#ff9900",
  mysterious: "#884499"
};

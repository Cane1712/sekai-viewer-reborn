import attrCoolUrl from "@platform/image-composer/assets/card-icons/icon_attribute_cool_64.png";
import attrCuteUrl from "@platform/image-composer/assets/card-icons/icon_attribute_cute_64.png";
import attrHappyUrl from "@platform/image-composer/assets/card-icons/icon_attribute_happy_64.png";
import attrMysteriousUrl from "@platform/image-composer/assets/card-icons/icon_attribute_mysterious_64.png";
import attrPureUrl from "@platform/image-composer/assets/card-icons/icon_attribute_pure_64.png";
import attrCool88Url from "@platform/image-composer/assets/card-icons/icon_attribute_cool_88.png";
import attrCute88Url from "@platform/image-composer/assets/card-icons/icon_attribute_cute_88.png";
import attrHappy88Url from "@platform/image-composer/assets/card-icons/icon_attribute_happy_88.png";
import attrMysterious88Url from "@platform/image-composer/assets/card-icons/icon_attribute_mysterious_88.png";
import attrPure88Url from "@platform/image-composer/assets/card-icons/icon_attribute_pure_88.png";

const attrIconUrlByAttr: Readonly<Record<string, string>> = {
  cool: attrCoolUrl,
  cute: attrCuteUrl,
  happy: attrHappyUrl,
  mysterious: attrMysteriousUrl,
  pure: attrPureUrl
};

const largeAttrIconUrlByAttr: Readonly<Record<string, string>> = {
  cool: attrCool88Url,
  cute: attrCute88Url,
  happy: attrHappy88Url,
  mysterious: attrMysterious88Url,
  pure: attrPure88Url
};

/** Bundled 64px icon of a known card attribute; null for a missing or unknown attribute. */
export const getCardAttrIconUrl = (attr: string | null | undefined): string | null =>
  attr && Object.hasOwn(attrIconUrlByAttr, attr) ? attrIconUrlByAttr[attr] : null;

/**
 * Bundled 88px icon (88×92) of a known card attribute, the one the game draws on its 940×530
 * landscape card; null for a missing or unknown attribute.
 */
export const getCardLargeAttrIconUrl = (attr: string | null | undefined): string | null =>
  attr && Object.hasOwn(largeAttrIconUrlByAttr, attr) ? largeAttrIconUrlByAttr[attr] : null;

import attrCoolUrl from "@platform/image-composer/assets/card-icons/icon_attribute_cool_64.png";
import attrCuteUrl from "@platform/image-composer/assets/card-icons/icon_attribute_cute_64.png";
import attrHappyUrl from "@platform/image-composer/assets/card-icons/icon_attribute_happy_64.png";
import attrMysteriousUrl from "@platform/image-composer/assets/card-icons/icon_attribute_mysterious_64.png";
import attrPureUrl from "@platform/image-composer/assets/card-icons/icon_attribute_pure_64.png";

const attrIconUrlByAttr: Readonly<Record<string, string>> = {
  cool: attrCoolUrl,
  cute: attrCuteUrl,
  happy: attrHappyUrl,
  mysterious: attrMysteriousUrl,
  pure: attrPureUrl
};

/** Bundled 64px icon of a known card attribute; null for a missing or unknown attribute. */
export const getCardAttrIconUrl = (attr: string | null | undefined): string | null =>
  attr && Object.hasOwn(attrIconUrlByAttr, attr) ? attrIconUrlByAttr[attr] : null;

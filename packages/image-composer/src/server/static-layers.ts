import type { StaticLayerName } from "../layout";
// `?inline` makes Vite (the apps' build and Vitest) embed each file as a data URL in the module
// itself, so the layers travel inside the server bundle and nothing is read from disk at runtime.
import frame1 from "../assets/card-frames/cardFrame_S_1.png?inline";
import frame2 from "../assets/card-frames/cardFrame_S_2.png?inline";
import frame3 from "../assets/card-frames/cardFrame_S_3.png?inline";
import frame4 from "../assets/card-frames/cardFrame_S_4.png?inline";
import frameBirthday from "../assets/card-frames/cardFrame_S_bd.png?inline";
import attrCool from "../assets/card-icons/icon_attribute_cool_64.png?inline";
import attrCute from "../assets/card-icons/icon_attribute_cute_64.png?inline";
import attrHappy from "../assets/card-icons/icon_attribute_happy_64.png?inline";
import attrMysterious from "../assets/card-icons/icon_attribute_mysterious_64.png?inline";
import attrPure from "../assets/card-icons/icon_attribute_pure_64.png?inline";
import rarityBirthday from "../assets/card-icons/rarity_birthday.png?inline";
import rarityStarAfterTraining from "../assets/card-icons/rarity_star_afterTraining.png?inline";
import rarityStarNormal from "../assets/card-icons/rarity_star_normal.png?inline";

const STATIC_LAYER_DATA_URLS: Readonly<Record<StaticLayerName, string>> = {
  "card-frames/cardFrame_S_1.png": frame1,
  "card-frames/cardFrame_S_2.png": frame2,
  "card-frames/cardFrame_S_3.png": frame3,
  "card-frames/cardFrame_S_4.png": frame4,
  "card-frames/cardFrame_S_bd.png": frameBirthday,
  "card-icons/icon_attribute_cool_64.png": attrCool,
  "card-icons/icon_attribute_cute_64.png": attrCute,
  "card-icons/icon_attribute_happy_64.png": attrHappy,
  "card-icons/icon_attribute_mysterious_64.png": attrMysterious,
  "card-icons/icon_attribute_pure_64.png": attrPure,
  "card-icons/rarity_birthday.png": rarityBirthday,
  "card-icons/rarity_star_afterTraining.png": rarityStarAfterTraining,
  "card-icons/rarity_star_normal.png": rarityStarNormal
};

const PNG_DATA_URL_PREFIX = "data:image/png;base64,";

/** The bytes of a static layer, decoded from the data URL embedded at build time. */
export const readStaticLayer = (name: StaticLayerName): Buffer => {
  const dataUrl = STATIC_LAYER_DATA_URLS[name];
  if (!dataUrl.startsWith(PNG_DATA_URL_PREFIX)) {
    throw new Error(`Static layer ${name} was not embedded as a PNG data URL.`);
  }
  return Buffer.from(dataUrl.slice(PNG_DATA_URL_PREFIX.length), "base64");
};

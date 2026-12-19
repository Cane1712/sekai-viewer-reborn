// Labels and colors of gacha values. Keys live in packages/i18n-source/sekai-viewer-neo/gacha.json.
import type { GachaBehavior, GachaKind } from "@platform/sekai-domain";
import type { NeoText } from "#lib/i18n/runtime.js";

/** The rarity frame colors (★1–★2 grey, ★3 blue, ★4 gold, birthday pink), as data. */
export const rarityColors: Readonly<Record<string, string>> = {
  rarity_1: "#9aa6a4",
  rarity_2: "#9aa6a4",
  rarity_3: "#4f8fe0",
  rarity_4: "#e3b33f",
  rarity_birthday: "#f08fb4"
};

export const rarityColor = (rarity: string | null | undefined): string =>
  rarityColors[rarity ?? ""] ?? "#9aa6a4";

export const kindName = (text: NeoText, kind: GachaKind): string => {
  switch (kind) {
    case "limited":
      return text.t("gacha.kind.limited");
    case "colorful_festival":
      return text.t("gacha.kind.colorfulFestival");
    case "bloom_festival":
      return text.t("gacha.kind.bloomFestival");
    case "birthday":
      return text.t("gacha.kind.birthday");
    case "unit_event":
      return text.t("gacha.kind.unitEvent");
    case "collaboration":
      return text.t("gacha.kind.collaboration");
    case "beginner":
      return text.t("gacha.kind.beginner");
    case "gift":
      return text.t("gacha.kind.gift");
    case "permanent":
      return text.t("gacha.kind.permanent");
    default:
      return text.t("gacha.kind.other");
  }
};

/** What a draw option is called: a single pull, a ten-pull, the daily pull… */
export const behaviorName = (text: NeoText, behavior: GachaBehavior): string => {
  if (behavior.type === "once_a_day") return text.t("gacha.cost.daily");
  if (behavior.type === "once_a_week") return text.t("gacha.cost.weekly");
  if (behavior.spinCount === 1) return text.t("gacha.cost.single");
  if (behavior.executeLimit !== null) {
    return text.f("gacha.cost.limitedPulls", { count: behavior.spinCount });
  }
  return behavior.spinCount === 10
    ? text.t("gacha.cost.ten")
    : text.f("gacha.cost.pulls", { count: behavior.spinCount });
};

/** What a draw option costs, such as "3,000 crystals". */
export const behaviorCost = (text: NeoText, behavior: GachaBehavior): string => {
  const count = behavior.costQuantity ?? 0;
  if (behavior.spinnable === "colorful_pass" && behavior.costType === null) {
    return text.t("gacha.cost.pass");
  }
  switch (behavior.costType) {
    case "jewel":
      return text.f("gacha.cost.crystals", { count });
    case "paid_jewel":
      return text.f("gacha.cost.paidCrystals", { count });
    case "gacha_ticket":
      return text.f("gacha.cost.tickets", { count });
    case null:
      return text.t("gacha.cost.free");
    default:
      return text.f("gacha.cost.items", { count });
  }
};

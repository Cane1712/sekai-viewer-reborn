// The filter guides of the card, music and virtual live lists: one step per filter row the
// list's panel shows, in the panel's order, with Reborn's guide wording (`filterGuide.*`).
import { filterGuideStepTitleKey } from "#content/lib/filter-onboarding.js";

export type FilterGuideList = "cards" | "musics" | "virtualLives";

export const FILTER_GUIDE_TARGETS: Readonly<Record<FilterGuideList, readonly string[]>> = {
  cards: [
    "cardUnit",
    "characters",
    "appearance",
    "supportUnit",
    "skills",
    "rarity",
    "cardType",
    "extras",
    "name",
    "actions"
  ],
  musics: ["tags", "category", "vocals", "credits", "name", "level", "actions"],
  virtualLives: ["name", "id", "liveType", "actions"]
};

export const filterGuideSteps = (
  list: FilterGuideList,
  t: (key: string) => string
): { icon: string; title: string; description: string }[] =>
  FILTER_GUIDE_TARGETS[list].map((target) => ({
    icon: target === "actions" ? "mdi:check" : "mdi:filter-variant",
    title: t(filterGuideStepTitleKey(target)),
    description: t(`filterGuide.steps.${target}.description`)
  }));

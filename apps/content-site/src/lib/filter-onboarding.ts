// Steps whose title is a shared catalogue string; the rest use their own guide key.
const sharedStepTitleKeys: Readonly<Record<string, string>> = {
  rarity: "shared.game.rarity"
};

export const filterGuideStepTitleKey = (target: string): string =>
  sharedStepTitleKeys[target] ?? `filterGuide.steps.${target}.title`;

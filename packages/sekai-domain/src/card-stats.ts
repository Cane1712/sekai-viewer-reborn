import type { CardEpisode, CardPower } from "./cards.js";

export type CardStatValues = {
  readonly performance: number;
  readonly technique: number;
  readonly stamina: number;
};

export type CardMaxStats = CardStatValues & { readonly level: number; readonly total: number };

/**
 * A card's power at its highest level, trained (when `trainingBonus` is given) and with every
 * side story read: the figure the card layer and Me › Compare show. Null without parameters.
 */
export const cardMaxStats = (
  powers: readonly CardPower[],
  episodes: readonly Pick<CardEpisode, "bonus">[],
  trainingBonus: CardStatValues | null
): CardMaxStats | null => {
  const top = powers.at(-1);
  if (!top) return null;
  const bonus = episodes.reduce(
    (total, episode) => ({
      performance: total.performance + episode.bonus.performance,
      technique: total.technique + episode.bonus.technique,
      stamina: total.stamina + episode.bonus.stamina
    }),
    trainingBonus ?? { performance: 0, technique: 0, stamina: 0 }
  );
  const performance = top.performance + bonus.performance;
  const technique = top.technique + bonus.technique;
  const stamina = top.stamina + bonus.stamina;
  return {
    level: top.level,
    performance,
    technique,
    stamina,
    total: performance + technique + stamina
  };
};

import {
  eventPhase,
  objs,
  toEventCards,
  toEventDeckBonuses,
  toEventSummary,
  toRarityBonuses,
  type EventDeckBonus,
  type EventSummary,
  type MasterApi,
  type RarityBonus,
  type Region
} from "@platform/sekai-domain";
import { listSpoiler, optional } from "../api.js";

/**
 * The bonus table of the event running now (ongoing or aggregating), for the card layer's "your
 * copy" figure: the deck bonuses, the rarity bonuses by master rank and the event's own cards.
 */
export type CurrentEventBonus = {
  readonly event: { readonly id: number; readonly name: string };
  readonly deck: readonly EventDeckBonus[];
  readonly rarity: readonly RarityBonus[];
  readonly cards: readonly { readonly cardId: number; readonly bonusRate: number }[];
};

export const loadCurrentEventBonus = async (
  api: MasterApi,
  region: Region,
  now = Date.now()
): Promise<CurrentEventBonus | null> => {
  const list = await api.get(`events/${region}/list`, {
    page: 1,
    page_size: 4,
    spoiler: listSpoiler(),
    sort_by: "startAt",
    sort_order: "desc"
  });
  const current = objs(list.items)
    .map(toEventSummary)
    .filter((event): event is EventSummary => event !== null)
    .find((event) => {
      const phase = eventPhase(event, now);
      return phase === "ongoing" || phase === "aggregating";
    });
  if (!current) return null;
  const [bonuses, cards] = await Promise.all([
    optional(() => api.get(`events/${region}/${current.id}/bonuses`)),
    optional(() => api.get(`events/${region}/${current.id}/cards`))
  ]);
  return {
    event: { id: current.id, name: current.name },
    deck: toEventDeckBonuses(bonuses?.eventDeckBonuses),
    rarity: toRarityBonuses(bonuses?.eventRarityBonusRates),
    cards: toEventCards(cards?.items).map(({ cardId, bonusRate }) => ({ cardId, bonusRate }))
  };
};

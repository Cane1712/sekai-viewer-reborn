import type { CompareCard, SongTitle } from "#lib/server/loaders/me.js";
import type { WantedGacha } from "#lib/server/loaders/wanted.js";
import { cardsById, type MeCard } from "./me-data.js";
import { viewHref } from "#lib/prefs/view-url.js";

// The browser side of /api/me/*: the visitor's data is local, so Me asks for what it shows.

const getJson = async <T>(url: string): Promise<T> => {
  const response = await fetch(viewHref(url), { headers: { accept: "application/json" } });
  if (!response.ok) throw new Error(`${response.status}`);
  return (await response.json()) as T;
};

const cardIndexes: Record<string, Promise<MeCard[]> | undefined> = {};

/** Every card of a region, fetched once per visit (and cached by the browser). */
export const loadCardIndex = (region: string): Promise<MeCard[]> => {
  let index = cardIndexes[region];
  if (!index) {
    index = getJson<MeCard[]>(`/api/me/${region}/cards`);
    index.catch(() => {
      cardIndexes[region] = undefined;
    });
    cardIndexes[region] = index;
  }
  return index;
};

export const loadCompare = (region: string, ids: readonly number[]): Promise<CompareCard[]> =>
  ids.length === 0
    ? Promise.resolve([])
    : getJson<CompareCard[]>(`/api/me/${region}/compare?ids=${ids.join(",")}`);

export const loadSongTitles = (region: string, ids: readonly number[]): Promise<SongTitle[]> =>
  ids.length === 0
    ? Promise.resolve([])
    : getJson<SongTitle[]>(
        `/api/me/${region}/songs?ids=${[...ids].sort((a, b) => a - b).join(",")}`
      );

const wantedRequests: Record<string, Promise<WantedGacha[]> | undefined> = {};

/** The running gachas holding the wanted cards, once per region and list of cards a visit. */
export const loadWanted = (region: string, ids: readonly number[]): Promise<WantedGacha[]> => {
  if (ids.length === 0) return Promise.resolve([]);
  const url = `/api/me/${region}/wanted?ids=${[...ids].sort((a, b) => a - b).join(",")}`;
  let request = wantedRequests[url];
  if (!request) {
    request = getJson<WantedGacha[]>(url);
    request.catch(() => {
      wantedRequests[url] = undefined;
    });
    wantedRequests[url] = request;
  }
  return request;
};

/**
 * A region's cards as reactive state: `cards` is null while they load, `failed` when they could
 * not be. Call in a component (it uses an effect); `region` is read reactively, and null loads
 * nothing (yet). After a region change `cards` is null again until the new region's arrive, so
 * the previous region's cards never show under the new one.
 */
export const useCardIndex = (region: () => string | null) => {
  let loaded = $state<{ region: string; cards: MeCard[] } | null>(null);
  let failed = $state(false);
  const cards = $derived(loaded !== null && loaded.region === region() ? loaded.cards : null);
  const byId = $derived(cardsById(cards ?? []));
  $effect(() => {
    const current = region();
    if (current === null) return;
    let live = true;
    failed = false;
    loadCardIndex(current).then(
      (index) => {
        if (live) loaded = { region: current, cards: index };
      },
      () => {
        if (live) failed = true;
      }
    );
    return () => {
      live = false;
    };
  });
  return {
    get cards() {
      return cards;
    },
    get failed() {
      return failed;
    },
    get byId() {
      return byId;
    }
  };
};

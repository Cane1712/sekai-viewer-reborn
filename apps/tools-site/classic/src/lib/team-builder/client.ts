import { withBase } from "#classic/paths.js";
import type { TeamBuilderCardDetail, TeamBuilderEventData, TeamBuilderIndex } from "./types.js";

/** Root-relative; requests add the build's base path. */
export const TEAM_BUILDER_ENDPOINT = "/event_calc/team-builder";

type Fetcher = typeof globalThis.fetch;

/** Rejects unless the server answered with data, so only data is ever kept. */
const getAvailable = async <T extends { status: string }>(
  fetcher: Fetcher,
  url: string
): Promise<T> => {
  const response = await fetcher(url, { headers: { accept: "application/json" } });
  if (!response.ok) throw new Error(`Request failed: ${response.status}`);
  const body = (await response.json()) as T;
  if (body.status !== "available") throw new Error(`Data ${body.status}`);
  return body;
};

/** Each piece that loads is kept for the rest of the visit; a failed one is asked for again. */
export class TeamBuilderData {
  readonly region: string;
  #fetch: Fetcher;
  #index: Promise<TeamBuilderIndex> | null = null;
  #details = new Map<number, TeamBuilderCardDetail>();
  #events = new Map<number, Promise<TeamBuilderEventData>>();

  constructor(region: string, fetcher: Fetcher = (...args) => globalThis.fetch(...args)) {
    this.region = region;
    this.#fetch = fetcher;
  }

  #url(path: string, params: Record<string, string>): string {
    return `${withBase(TEAM_BUILDER_ENDPOINT)}/${path}?${new URLSearchParams({ region: this.region, ...params })}`;
  }

  index(): Promise<TeamBuilderIndex> {
    if (!this.#index) {
      this.#index = getAvailable<TeamBuilderIndex>(this.#fetch, this.#url("index", {})).catch(
        (error: unknown) => {
          this.#index = null;
          throw error;
        }
      );
    }
    return this.#index;
  }

  detail(cardId: number): TeamBuilderCardDetail | undefined {
    return this.#details.get(cardId);
  }

  /** Fetches only the cards not held yet. */
  async details(cardIds: readonly number[]): Promise<TeamBuilderCardDetail[]> {
    const missing = [...new Set(cardIds)].filter((id) => !this.#details.has(id));
    if (missing.length > 0) {
      const result = await getAvailable<{ status: string; cards: TeamBuilderCardDetail[] }>(
        this.#fetch,
        this.#url("cards", { ids: missing.join(",") })
      );
      for (const card of result.cards ?? []) this.#details.set(card.id, card);
    }
    return cardIds
      .map((id) => this.#details.get(id))
      .filter((card): card is TeamBuilderCardDetail => card !== undefined);
  }

  event(eventId: number): Promise<TeamBuilderEventData> {
    let pending = this.#events.get(eventId);
    if (!pending) {
      pending = getAvailable<TeamBuilderEventData>(
        this.#fetch,
        this.#url("event", { eventId: String(eventId) })
      ).catch((error: unknown) => {
        this.#events.delete(eventId);
        throw error;
      });
      this.#events.set(eventId, pending);
    }
    return pending;
  }
}

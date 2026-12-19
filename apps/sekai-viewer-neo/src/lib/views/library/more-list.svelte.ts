// "Show more" for a paged list: the first page comes from the page's load, later pages from
// the `/library/more` endpoint, appended in place.

import { viewHref } from "#lib/prefs/view-url.js";

export type Paged<T> = {
  readonly items: readonly T[];
  readonly hasNext: boolean;
  readonly page: number;
  readonly total: number;
};

export class MoreList<T> {
  items: T[] = $state([]);
  hasNext = $state(false);
  loading = $state(false);
  failed = $state(false);
  total = $state(0);
  #page = 1;
  #href: (page: number) => string;
  /** Answers to an older list (before `reset`) are dropped. */
  #generation = 0;

  constructor(first: Paged<T>, href: (page: number) => string) {
    this.#href = href;
    this.reset(first, href);
  }

  /** Starts over from a new first page (the page's data changed). */
  reset = (first: Paged<T>, href: (page: number) => string): void => {
    this.#generation += 1;
    this.items = [...first.items];
    this.hasNext = first.hasNext;
    this.total = first.total;
    this.#page = first.page;
    this.#href = href;
    this.loading = false;
    this.failed = false;
  };

  more = async (): Promise<void> => {
    if (this.loading || !this.hasNext) return;
    const generation = this.#generation;
    this.loading = true;
    this.failed = false;
    try {
      const response = await fetch(viewHref(this.#href(this.#page + 1)));
      if (!response.ok) throw new Error(String(response.status));
      const next = (await response.json()) as Paged<T>;
      if (generation !== this.#generation) return;
      this.items = [...this.items, ...next.items];
      this.hasNext = next.hasNext;
      this.#page = next.page;
    } catch {
      if (generation === this.#generation) this.failed = true;
    } finally {
      if (generation === this.#generation) this.loading = false;
    }
  };
}

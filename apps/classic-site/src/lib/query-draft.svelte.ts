// A URL-backed list query with changes not yet in the URL. Staged selections wait for
// `apply()`; commits go to the URL at once, each building on the previous commit rather than the
// URL, because the router drops all but the last of several quick navigations.

type Navigate<Q> = (query: Q) => Promise<unknown> | void;

const without = <Q extends object>(source: Partial<Q>, keys: readonly string[]): Partial<Q> =>
  Object.fromEntries(Object.entries(source).filter(([key]) => !keys.includes(key))) as Partial<Q>;

export class QueryDraft<Q extends object> {
  readonly #applied: () => Q;
  readonly #navigate: Navigate<Q>;
  #inFlight = $state<Partial<Q>>({});
  #staged = $state<Partial<Q>>({});
  #token = 0;

  constructor(applied: () => Q, navigate: Navigate<Q>) {
    this.#applied = applied;
    this.#navigate = navigate;
  }

  /** The URL's query with the commits still on their way: what the list shows next. */
  get committed(): Q {
    return { ...this.#applied(), ...this.#inFlight };
  }

  /** What the filter panel shows: the committed query with the staged selections. */
  get current(): Q {
    return { ...this.committed, ...this.#staged };
  }

  /** Whether the panel holds selections that Apply would send. */
  get dirty(): boolean {
    return Object.keys(this.#staged).length > 0;
  }

  /** A selection held until `apply()`. */
  stage = (overrides: Partial<Q>): void => {
    this.#staged = { ...this.#staged, ...overrides };
  };

  /** A change sent to the URL now; staged selections of the same keys give way to it. */
  commit = (overrides: Partial<Q>): void => {
    this.#inFlight = { ...this.#inFlight, ...overrides };
    this.#staged = without(this.#staged, Object.keys(overrides));
    const token = ++this.#token;
    const settle = (): void => {
      if (token === this.#token) this.#inFlight = {};
    };
    void Promise.resolve(this.#navigate(this.committed)).then(settle, settle);
  };

  /** Sends the staged selections (the Apply button). */
  apply = (): void => {
    if (this.dirty) this.commit({ ...this.#staged });
  };

  /** Drops the staged selections. */
  discard = (): void => {
    this.#staged = {};
  };
}

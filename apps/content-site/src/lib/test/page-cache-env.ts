// A `$app/env/private` stand-in whose page cache switch a test can turn on, for tests of the
// loads' cache flag: `vi.mock("$app/env/private", () => import("#lib/test/page-cache-env.js"))`.
export * from "./private-env";

export let PAGE_CACHE = "";

export const setPageCache = (value: string): void => {
  PAGE_CACHE = value;
};

/** The `locals` that `handle` gives a browser's GET document request under the current switch. */
export const documentLocals = (): App.Locals => ({ pageCacheEligible: PAGE_CACHE === "true" });

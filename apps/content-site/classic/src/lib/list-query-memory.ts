// Each list remembers its filters, sort and view across visits: its query parameters are saved
// in localStorage and put back when the list is opened without any search criteria. An explicit
// query always wins, and a reset saves an empty query, which clears the memory.

type UrlLike = { readonly pathname: string; readonly search: string; readonly hash?: string };

type ParamsFor = readonly string[] | ((url: UrlLike) => readonly string[]);

export type ListQueryMemoryOptions = {
  /** The storage key for a list URL; `null` for a URL that is not remembered. */
  key: (url: UrlLike) => string | null;
  /**
   * The query parameters that make up the remembered state (not `page`, not identity such as
   * `family`); a function when one route serves several lists.
   */
  params: ParamsFor;
  /**
   * Parameters that name the list or only change how it is shown (`family`, a view that has its
   * own storage). A URL with only these still opens the remembered query, and keeps them.
   */
  context?: ParamsFor;
};

/** Written into list URLs from the display settings; they are not search criteria. */
const DISPLAY_SETTING_PARAMS: readonly string[] = ["spoiler", "ongoing_first"];

export const listQueryParamsFor = (
  params: ParamsFor | undefined,
  url: UrlLike
): readonly string[] => (typeof params === "function" ? params(url) : (params ?? []));

/** The remembered parameters of a query, in their order. */
export const pickListQueryParams = (search: string, params: readonly string[]): string => {
  const kept = new URLSearchParams();
  for (const [name, value] of new URLSearchParams(search)) {
    if (params.includes(name)) kept.append(name, value);
  }
  return kept.toString();
};

/**
 * True when the URL carries no search criteria: every parameter names the list, only changes its
 * presentation, or comes from the display settings. `page` counts as a criterion.
 */
export const isBareListUrl = (url: UrlLike, context: readonly string[]): boolean =>
  [...new URLSearchParams(url.search).keys()].every(
    (name) => context.includes(name) || DISPLAY_SETTING_PARAMS.includes(name)
  );

/**
 * The URL to open instead of a bare list URL: the saved parameters plus the URL's own. `null`
 * when the URL has search criteria of its own or nothing is saved.
 */
export const restoredListHref = (
  url: UrlLike,
  saved: string | null,
  params: readonly string[],
  context: readonly string[] = []
): string | null => {
  if (!saved || !isBareListUrl(url, context)) return null;
  const next = new URLSearchParams(pickListQueryParams(saved, params));
  if (next.toString() === "") return null;
  for (const [name, value] of new URLSearchParams(url.search)) {
    if (!params.includes(name)) next.append(name, value);
  }
  return `${url.pathname}?${next.toString()}${url.hash ?? ""}`;
};

export const readListQueryMemory = (key: string): string | null => {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
};

export const writeListQueryMemory = (key: string, query: string): void => {
  try {
    window.localStorage.setItem(key, query);
  } catch {
    // Storage may be unavailable (private mode); the URL still carries the state.
  }
};

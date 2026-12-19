import { getContext, setContext } from "svelte";

/**
 * How a content view (a card, an event…) is shown: as a full page at its URL, or as a layer
 * over another page. Views read their URL here and change it (a tab) without a new history entry.
 */
export type ViewContext = {
  readonly mode: "page" | "layer";
  /** The view's URL: the page's, or the layer's. */
  readonly url: () => URL;
  /** Replaces the view's URL in place, such as for a tab. */
  readonly setUrl: (href: string) => void;
};

const key = Symbol("neo-view");

export const setViewContext = (context: ViewContext): void => {
  setContext(key, context);
};

export const useView = (): ViewContext => getContext<ViewContext>(key);

/** `url` with `name` set to `value` (or removed for null), as a path and query. */
export const withParam = (url: URL, name: string, value: string | null): string => {
  const next = new URL(url);
  if (value === null) next.searchParams.delete(name);
  else next.searchParams.set(name, value);
  return `${next.pathname}${next.search}`;
};

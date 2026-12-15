// Wires the list memory to a list page; call during component setup. A list URL without search
// criteria opens the saved query, except on Back or Forward, so the history entry returned to is the one left.
import { afterNavigate, beforeNavigate, goto } from "$app/navigation";
import { page } from "$app/state";
import { getCurrentListUrl } from "#content/lib/list-return.svelte.js";
import {
  listQueryParamsFor,
  pickListQueryParams,
  readListQueryMemory,
  restoredListHref,
  writeListQueryMemory,
  type ListQueryMemoryOptions
} from "./list-query-memory.js";

export type { ListQueryMemoryOptions } from "./list-query-memory.js";

export const rememberListQuery = (options: ListQueryMemoryOptions): void => {
  const { key, params, context } = options;
  let ready = $state(false);

  const targetFor = (url: Parameters<typeof key>[0]): string | null => {
    const storageKey = key(url);
    return storageKey
      ? restoredListHref(
          url,
          readListQueryMemory(storageKey),
          listQueryParamsFor(params, url),
          listQueryParamsFor(context, url)
        )
      : null;
  };

  // The first call is the navigation that opened the page.
  afterNavigate((navigation) => {
    if (ready) return;
    const url = navigation.to?.url ?? page.url;
    const target = navigation.type === "popstate" ? null : targetFor(url);
    if (!target) {
      ready = true;
      return;
    }
    void goto(target, { replace: true, reset: false }).finally(() => {
      ready = true;
    });
  });

  beforeNavigate((navigation) => {
    if (!ready || navigation.type !== "link" || !navigation.to) return;
    if (navigation.to.url.pathname !== page.url.pathname) return;
    const target = targetFor(navigation.to.url);
    if (!target) return;
    navigation.cancel();
    void goto(target, { reset: false });
  });

  $effect(() => {
    // The current address, so a view changed through shallow routing is remembered too.
    const url = getCurrentListUrl();
    if (!ready) return;
    const storageKey = key(url);
    if (storageKey) {
      writeListQueryMemory(
        storageKey,
        pickListQueryParams(url.search, listQueryParamsFor(params, url))
      );
    }
  });
};

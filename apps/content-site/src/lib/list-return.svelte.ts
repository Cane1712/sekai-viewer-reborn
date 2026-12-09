import { afterNavigate, beforeNavigate } from "$app/navigation";
import { navigating, page } from "$app/state";
import { onDestroy, untrack } from "svelte";
import {
  captureListAnchor,
  getListReturnKey,
  restoreListAnchor,
  saveListReturn,
  takeListReturn,
  type ListAnchor
} from "./list-return.js";

export type ListReturnOptions<S> = {
  /** The results container; its item links are the scroll anchors. */
  root: () => Element | null | undefined;
  /** Whether spoilers are shown; a list kept under another setting loads afresh. */
  spoiler: () => boolean;
  /** The state to keep and how many items it holds, or null while the list is not ready. */
  capture: () => { state: S; itemCount: number } | null;
};

/** The address the list shows now, including query changes made through shallow routing. */
export const getCurrentListUrl = () => page.shallow?.url ?? page.url;

/**
 * Keeps a list page's state when the user leaves it and hands it back when they return
 * through history. Call during component setup; call `take()` where the page starts loading
 * its first page and use the returned state instead when there is one.
 */
export const createListReturn = <S>(options: ListReturnOptions<S>) => {
  let pendingAnchor: ListAnchor | null = null;
  let stopRestore: (() => void) | null = null;

  beforeNavigate((navigation) => {
    // Query changes made through shallow routing stay on the same list.
    if (navigation.willUnload || navigation.shallow || !navigation.to) return;
    const captured = options.capture();
    if (!captured) return;
    saveListReturn(getListReturnKey(getCurrentListUrl()), {
      state: captured.state,
      spoiler: options.spoiler(),
      itemCount: captured.itemCount,
      anchor: captureListAnchor(options.root(), navigation.to.url.pathname, window.innerHeight)
    });
  });

  afterNavigate((navigation) => {
    const anchor = pendingAnchor;
    pendingAnchor = null;
    stopRestore?.();
    stopRestore = null;
    const root = options.root();
    if (navigation.type !== "popstate" || !anchor || !root) return;
    stopRestore = restoreListAnchor(root, anchor);
  });

  onDestroy(() => stopRestore?.());

  return {
    /** The kept state when this navigation came back through history, otherwise null. */
    take(): S | null {
      return untrack(() => {
        if (navigating.type !== "popstate" || !navigating.to) return null;
        const entry = takeListReturn<S>(getListReturnKey(navigating.to.url), options.spoiler());
        pendingAnchor = entry?.anchor ?? null;
        return entry?.state ?? null;
      });
    }
  };
};

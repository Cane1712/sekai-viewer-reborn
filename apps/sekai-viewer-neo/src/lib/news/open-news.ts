import { openNews } from "#lib/layers/controller.js";
import { canFrameNews } from "./news-frame.js";

/**
 * A click on a notice's row: a game notice opens in the news layer; a click with a modifier (a
 * new tab or window) or on another site's link is left to the browser.
 */
export const openFramed = (
  event: MouseEvent,
  item: { readonly title: string; readonly url: string | null }
): void => {
  if (!canFrameNews(item.url)) return;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0)
    return;
  event.preventDefault();
  openNews({ title: item.title, url: item.url });
};

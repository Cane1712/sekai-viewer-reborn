import type { SharedComicResponse } from "@platform/sekai-master-api-sdk";

export type ComicItem = SharedComicResponse;

/** The comics whose title contains the search text, ignoring case. */
export const filterComicsByTitle = (
  comics: readonly ComicItem[],
  name: string
): readonly ComicItem[] => {
  const search = name.trim().toLowerCase();
  if (search === "") return comics;
  return comics.filter((comic) => comic.title?.toLowerCase().includes(search));
};

/**
 * The comic's episode number: the number in its `comic_NNNN` bundle name, which every region
 * shares (TW/KR/CN lists start at `comic_0041`), or its ID when the name has no number.
 */
export const getComicEpisodeNumber = (comic: ComicItem): number | null => {
  const match = /^comic_(\d+)$/.exec(comic.assetbundleName ?? "");
  const episode = match ? Number(match[1]) : 0;
  if (episode > 0) return episode;
  return comic.id ?? null;
};

export type ComicSortOrder = "asc" | "desc";

/** The `sort_order` URL value as a sort order; anything but `desc` is the default `asc`. */
export const parseComicSortOrder = (value: string | null): ComicSortOrder =>
  value === "desc" ? "desc" : "asc";

/** The list page URL's query for a search and an order, without defaults. */
export const toComicSearchParams = (name: string, order: ComicSortOrder): URLSearchParams => {
  const params = new URLSearchParams();
  if (name) params.set("name", name);
  if (order === "desc") params.set("sort_order", "desc");
  return params;
};

/** The comics in episode (ID) order; comics without an ID go last. */
export const sortComicsById = (
  comics: readonly ComicItem[],
  order: ComicSortOrder
): ComicItem[] => {
  const direction = order === "asc" ? 1 : -1;
  return [...comics].sort((left, right) => {
    if (left.id === undefined || right.id === undefined) {
      return Number(left.id === undefined) - Number(right.id === undefined);
    }
    return (left.id - right.id) * direction;
  });
};

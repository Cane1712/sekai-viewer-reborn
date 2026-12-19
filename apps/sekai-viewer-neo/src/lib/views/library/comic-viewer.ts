// Comics open in the image viewer, stepping through the comics on screen (their order there).
import type { ComicSummary, Region } from "@platform/sekai-domain";
import { assets } from "#lib/data/assets.js";
import { openGallery } from "#lib/layers/controller.js";
import type { GalleryViewItem } from "#lib/layers/gallery-state.js";

export const comicItems = (comics: readonly ComicSummary[], region: Region): GalleryViewItem[] =>
  comics.flatMap((comic): GalleryViewItem[] => {
    const url = assets.comic(comic.assetBundleName, region);
    return url ? [{ key: String(comic.id), label: comic.title, sources: [url] }] : [];
  });

export const openComic = (
  title: string,
  comics: readonly ComicSummary[],
  region: Region,
  id: number
): void => {
  const items = comicItems(comics, region);
  openGallery({
    title,
    items,
    index: Math.max(
      0,
      items.findIndex((item) => item.key === String(id))
    )
  });
};

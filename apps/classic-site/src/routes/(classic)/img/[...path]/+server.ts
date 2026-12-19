import type { RequestHandler } from "./$types";
import { answerComposedImage } from "#content/lib/server/composed-image.js";
import {
  getImageCacheHeaders,
  getPartialImageCacheHeaders
} from "#content/lib/server/page-cache.js";
import { toRootRelativeURL } from "#classic/composed-image.js";

/** Reborn's composed pictures (`#content/routes/img/[...path]`), below the base path. */
export const GET: RequestHandler = ({ request, url }) =>
  answerComposedImage({
    request,
    url: toRootRelativeURL(url),
    cacheHeaders: getImageCacheHeaders(),
    partialCacheHeaders: getPartialImageCacheHeaders()
  });

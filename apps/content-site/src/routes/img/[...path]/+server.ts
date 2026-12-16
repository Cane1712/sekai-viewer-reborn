import type { RequestHandler } from "./$types";
import { answerComposedImage } from "#lib/server/composed-image.js";
import { getImageCacheHeaders, getPartialImageCacheHeaders } from "#lib/server/page-cache.js";

/** Composed pictures; the URL contract is in `@platform/image-composer` (`buildPictureUrl`). */
export const GET: RequestHandler = ({ request, url }) =>
  answerComposedImage({
    request,
    url,
    cacheHeaders: getImageCacheHeaders(),
    partialCacheHeaders: getPartialImageCacheHeaders()
  });

import { PUBLIC_MEDIA_LAB_SITE_BASE_URL } from "$app/env/public";
import { getMysekaiFixtureThumbnailURL, type MysekaiFixtureAsset } from "#lib/assets/index.js";
import type { SupportedRegion } from "#lib/domain/regions.js";
import { crossSiteHref, withBase } from "#classic/paths.js";

/**
 * The chibi icon of a character unit (`static/chibi_icon/<id>.webp`): IDs 1 to 26 are the
 * characters, 27 to 56 the Virtual Singers in each unit,
 * which is the numbering of MySekai talks' `characterUnitIds`.
 */
export const getMysekaiChibiIconURL = (characterUnitId: number): string | null =>
  Number.isInteger(characterUnitId) && characterUnitId >= 1 && characterUnitId <= 56
    ? withBase(`/chibi_icon/${characterUnitId}.webp`)
    : null;

/**
 * A fixture thumbnail in one of its colours. The catalogue thumbnail is colour 1; a fixture's
 * `anotherColors` name the others by texture ID, which is the thumbnail's number.
 */
export const getMysekaiFixtureColorThumbnailURL = (
  fixture: MysekaiFixtureAsset,
  textureId: number
): string | null => {
  const url = getMysekaiFixtureThumbnailURL(fixture);
  if (url === null || textureId === 1) return url;
  const suffix = "_1.webp";
  return url.endsWith(suffix) ? `${url.slice(0, -suffix.length)}_${textureId}.webp` : url;
};

/**
 * The Story Reader link of a MySekai character talk (`/story-reader/<region>/mysekai-talk/<id>`
 * on the media lab); null while the media lab is not configured.
 */
export const getMysekaiTalkReaderHref = (
  region: SupportedRegion,
  talkId: number
): string | null => {
  if (!PUBLIC_MEDIA_LAB_SITE_BASE_URL?.trim()) return null;
  if (!Number.isSafeInteger(talkId) || talkId <= 0) return null;
  return crossSiteHref(
    PUBLIC_MEDIA_LAB_SITE_BASE_URL,
    `/story-reader/${region}/mysekai-talk/${talkId}`
  );
};

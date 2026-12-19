import { isRegion, type Region } from "@platform/sekai-domain";

/**
 * The server a URL's content is from: the region in its path (`/card/jp/1`,
 * `/mysekai/fixture/tw/2`), then `?region=`; null when the URL names none.
 */
export const urlRegion = (url: {
  readonly pathname: string;
  readonly searchParams: { get(name: string): string | null };
}): Region | null => {
  const segments = url.pathname.split("/").filter(Boolean);
  const inPath = segments.slice(1, 3).find((segment) => isRegion(segment));
  if (inPath !== undefined && isRegion(inPath)) return inPath;
  const query = url.searchParams.get("region");
  return isRegion(query) ? query : null;
};

// A game notice opened in the news layer. The game's notices live on its web view hosts, which
// let other sites frame them; external links (X, YouTube, the official site) do not, and open
// in a new tab instead. The layer's state lives in the history entry, so it is checked when
// read back: only the web view hosts ever load in the frame.
import type { Region } from "@platform/sekai-domain";

/** The game's web views, which `internal` notices name by a path. TW, KR and CN use the JP
 * host, as the old site did (apps/content-site/src/lib/server/game-news.ts). */
export const newsBases: Readonly<Record<Region, string>> = {
  jp: "https://production-web.sekai.colorfulpalette.org/",
  tw: "https://production-web.sekai.colorfulpalette.org/",
  en: "https://n-production-web.sekai-en.com/",
  kr: "https://production-web.sekai.colorfulpalette.org/",
  cn: "https://production-web.sekai.colorfulpalette.org/"
};

const framedOrigins: ReadonlySet<string> = new Set(
  Object.values(newsBases).map((base) => new URL(base).origin)
);

/** The notice's page is on one of the game's web view hosts, so it can open in the layer. */
export const canFrameNews = (url: string | null | undefined): url is string => {
  if (typeof url !== "string") return false;
  try {
    return framedOrigins.has(new URL(url).origin);
  } catch {
    return false;
  }
};

export type NewsFrameState = {
  /** The notice's title, the layer's name. */
  readonly title: string;
  /** The notice's page on a web view host. */
  readonly url: string;
};

export const isNewsFrameState = (value: unknown): value is NewsFrameState => {
  if (typeof value !== "object" || value === null) return false;
  const state = value as Record<string, unknown>;
  return typeof state.title === "string" && canFrameNews(state.url as string | null);
};

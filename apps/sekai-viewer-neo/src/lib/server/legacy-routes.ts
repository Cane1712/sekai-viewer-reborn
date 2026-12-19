// Addresses of the old Reborn content site that Neo serves elsewhere (DESIGN.md › Library):
// its list pages (`/cards/jp`, `/mysekai/fixtures/en`…) are Library tabs now, so they
// redirect permanently (308) to `/library?cat=…`, keeping the server and the conditions Neo
// understands. See `pnpm neo:check-routes`.
import { redirect } from "@sveltejs/kit";
import { isRegion } from "@platform/sekai-domain";

/** The Library tab of each old list page. */
export const legacyListCategories = {
  cards: "cards",
  events: "events",
  gachas: "gacha",
  musics: "songs",
  "virtual-lives": "live",
  costumes: "costumes",
  honors: "honors",
  stamps: "stamps",
  comics: "comics",
  "mysekai/fixtures": "fixtures",
  "mysekai/materials": "materials",
  "mysekai/photo-frames": "frames",
  "mysekai/shop": "shop",
  "mysekai/soundtracks": "soundtracks",
  missions: "missions",
  news: "news"
} as const;
export type LegacyList = keyof typeof legacyListCategories;

const missionFamilies: Readonly<Record<string, string>> = {
  normalMissions: "normal",
  characterMissionV2s: "character",
  storyMissions: "story"
};

/** The Library address of an old list page with its query. */
export const legacyListHref = (
  list: LegacyList,
  region: string | undefined,
  from: URLSearchParams
): string => {
  const cat = legacyListCategories[list];
  const params = new URLSearchParams({ cat });
  const copy = (name: string, as: string = name): void => {
    const value = from.get(name)?.trim();
    if (value) params.set(as, value);
  };
  copy("name", "q");
  if (cat === "fixtures") {
    copy("main_genre_id", "genre");
    copy("sub_genre_id", "sub");
    for (const tag of ["series", "unit", "character"]) {
      if (!params.has("tag")) copy(tag, "tag");
    }
    if (from.get("sort_order") === "desc") params.set("order", "desc");
  }
  if (cat === "soundtracks") copy("category");
  if (cat === "missions") {
    const family = missionFamilies[from.get("family") ?? ""];
    if (family) params.set("family", family);
    if (family === "character") copy("character", "c");
  }
  if (isRegion(region)) params.set("region", region);
  return `/library?${params.toString()}`;
};

/** Redirects an old list page to its Library tab. */
export const redirectLegacyList = (list: LegacyList, region: string | undefined, url: URL) =>
  redirect(308, legacyListHref(list, region, url.searchParams));

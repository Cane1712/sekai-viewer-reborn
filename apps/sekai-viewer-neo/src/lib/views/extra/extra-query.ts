// The Library categories added for route parity with the old content site: MySekai
// (fixtures, materials, photo frames, the secret shop, sound tracks), missions and news. Each
// lives in the Library's address like the others (`/library?cat=fixtures&genre=2&q=…`); this
// module reads and writes their own conditions. The Library hosts them as tabs.
import { isCharacterId, mysekaiMaterialTabs } from "@platform/sekai-domain";
import type { MissionFamily, MysekaiMaterialTab } from "@platform/sekai-domain";

export const extraCategories = [
  "fixtures",
  "materials",
  "frames",
  "shop",
  "soundtracks",
  "missions",
  "news"
] as const;
export type ExtraCategory = (typeof extraCategories)[number];

export const isExtraCategory = (value: unknown): value is ExtraCategory =>
  typeof value === "string" && (extraCategories as readonly string[]).includes(value);

/** Tab names and groups: the MySekai categories, then missions and news. */
export const extraCategoryInfo: Readonly<
  Record<ExtraCategory, { readonly labelKey: string; readonly group: "mysekai" | "game" }>
> = {
  fixtures: { labelKey: "mysekai.cat.fixtures", group: "mysekai" },
  materials: { labelKey: "mysekai.cat.materials", group: "mysekai" },
  frames: { labelKey: "mysekai.cat.frames", group: "mysekai" },
  shop: { labelKey: "mysekai.cat.shop", group: "mysekai" },
  soundtracks: { labelKey: "mysekai.cat.soundtracks", group: "mysekai" },
  missions: { labelKey: "missions.cat", group: "game" },
  news: { labelKey: "news.cat", group: "game" }
};

/** The categories the search field can search (by the API or in the loaded list). */
export const searchableExtraCategories: ReadonlySet<ExtraCategory> = new Set([
  "fixtures",
  "materials",
  "shop",
  "soundtracks",
  "news"
]);

const positiveId = (value: string | null): number | null => {
  if (!/^\d{1,9}$/.test(value ?? "")) return null;
  const id = Number(value);
  return id > 0 ? id : null;
};

const text = (params: URLSearchParams, searchable: boolean): string =>
  searchable ? (params.get("q") ?? "").trim().slice(0, 100) : "";

export type FixtureQuery = {
  readonly cat: "fixtures";
  readonly q: string;
  readonly page: number;
  readonly genre: number | null;
  /** A sub-genre narrows its main genre only. */
  readonly sub: number | null;
  /** A series, unit or character tag. */
  readonly tag: number | null;
  readonly order: "asc" | "desc";
};
export type MaterialQuery = {
  readonly cat: "materials";
  readonly q: string;
  readonly tab: MysekaiMaterialTab | null;
};
export type FrameQuery = { readonly cat: "frames" };
export type ShopQuery = {
  readonly cat: "shop";
  readonly q: string;
  readonly type: "material" | "tool" | null;
};
export type SoundtrackQuery = {
  readonly cat: "soundtracks";
  readonly q: string;
  readonly page: number;
  readonly category: number | null;
};
/** Missions: one family at a time; character missions of one character. */
export type MissionQuery = {
  readonly cat: "missions";
  readonly page: number;
  readonly family: MissionFamily;
  readonly character: number;
};
export type NewsTag = "information" | "event" | "gacha" | "music" | "campaign" | "bug" | "update";
export const newsTags: readonly NewsTag[] = [
  "information",
  "event",
  "gacha",
  "music",
  "campaign",
  "bug",
  "update"
];
/** A news category's color (`--news-<tag>` in src/app.css). */
export const newsTagColor = (tag: NewsTag): string => `var(--news-${tag})`;
export type NewsQuery = { readonly cat: "news"; readonly q: string; readonly tag: NewsTag | null };

export type ExtraQuery =
  | FixtureQuery
  | MaterialQuery
  | FrameQuery
  | ShopQuery
  | SoundtrackQuery
  | MissionQuery
  | NewsQuery;

/** Missions open on the normal missions; character missions on Hatsune Miku's. */
export const DEFAULT_MISSION_CHARACTER = 21;
const familyParams: Readonly<Record<string, MissionFamily>> = {
  normal: "normalMissions",
  character: "characterMissionV2s",
  story: "storyMissions"
};
export const familyParam = (family: MissionFamily): string =>
  Object.entries(familyParams).find(([, value]) => value === family)?.[0] ?? "normal";

/** The query of a category from the address; anything unknown falls back to the default. */
export const parseExtraQuery = (cat: ExtraCategory, params: URLSearchParams): ExtraQuery => {
  const page = positiveId(params.get("page")) ?? 1;
  const q = text(params, searchableExtraCategories.has(cat));
  switch (cat) {
    case "fixtures": {
      const genre = positiveId(params.get("genre"));
      return {
        cat,
        q,
        page,
        genre,
        sub: genre === null ? null : positiveId(params.get("sub")),
        tag: positiveId(params.get("tag")),
        order: params.get("order") === "desc" ? "desc" : "asc"
      };
    }
    case "materials": {
      const tab = params.get("tab");
      return {
        cat,
        q,
        tab: (mysekaiMaterialTabs as readonly string[]).includes(tab ?? "")
          ? (tab as MysekaiMaterialTab)
          : null
      };
    }
    case "frames":
      return { cat };
    case "shop": {
      const type = params.get("type");
      return { cat, q, type: type === "material" || type === "tool" ? type : null };
    }
    case "soundtracks":
      return { cat, q, page, category: positiveId(params.get("category")) };
    case "missions": {
      const character = Number(params.get("c"));
      return {
        cat,
        page,
        family: familyParams[params.get("family") ?? ""] ?? "normalMissions",
        character: isCharacterId(character) ? character : DEFAULT_MISSION_CHARACTER
      };
    }
    case "news": {
      const tag = params.get("tag");
      return { cat, q, tag: newsTags.find((value) => value === tag) ?? null };
    }
  }
};

/** The address parameters of a query, defaults left out (`cat` first). */
export const extraParams = (query: ExtraQuery): URLSearchParams => {
  const params = new URLSearchParams({ cat: query.cat });
  const set = (name: string, value: string | number | null | undefined): void => {
    if (value !== null && value !== undefined && value !== "") params.set(name, String(value));
  };
  switch (query.cat) {
    case "fixtures":
      set("genre", query.genre);
      set("sub", query.genre === null ? null : query.sub);
      set("tag", query.tag);
      if (query.order === "desc") set("order", "desc");
      break;
    case "materials":
      set("tab", query.tab);
      break;
    case "shop":
      set("type", query.type);
      break;
    case "soundtracks":
      set("category", query.category);
      break;
    case "missions":
      if (query.family !== "normalMissions") set("family", familyParam(query.family));
      if (query.family === "characterMissionV2s") set("c", query.character);
      break;
    case "news":
      set("tag", query.tag);
      break;
    case "frames":
      break;
  }
  if ("q" in query) set("q", query.q);
  if ("page" in query && query.page > 1) set("page", query.page);
  return params;
};

/** The Library address of a query. */
export const extraHref = (query: ExtraQuery): string => `/library?${extraParams(query).toString()}`;

/** The JSON endpoint that serves page `page` of a query ("Show more"). */
export const extraMoreHref = (query: ExtraQuery, page: number, region: string): string => {
  const params = extraParams(query);
  params.set("page", String(page));
  params.set("region", region);
  return `/api/list/${query.cat}?${params.toString()}`;
};

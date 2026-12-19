import type {
  MasterApi,
  Mission,
  MysekaiFixtureFilters,
  MysekaiFixtureRow,
  MysekaiMaterial,
  MysekaiPhotoFrame,
  MysekaiShopItem,
  MysekaiSoundtrack,
  MysekaiSoundtrackCategory,
  Region
} from "@platform/sekai-domain";
import { optional } from "#lib/server/api.js";
import type {
  ExtraQuery,
  FixtureQuery,
  FrameQuery,
  MaterialQuery,
  MissionQuery,
  NewsQuery,
  ShopQuery,
  SoundtrackQuery
} from "#lib/views/extra/extra-query.js";
import type { ListPage } from "./events-list.js";
import { fetchMissionPage } from "./missions.js";
import {
  fetchMysekaiFixtureFilters,
  fetchMysekaiFixturePage,
  fetchMysekaiFramePage,
  fetchMysekaiMaterialPage,
  fetchMysekaiShopPage,
  fetchMysekaiSoundtrackCategories,
  fetchMysekaiSoundtrackPage
} from "./mysekai.js";
import { fetchNewsPage, type NewsItem } from "./news.js";

// The Library categories of `extra-query.ts`: one page of a category (`fetchExtraList`, also
// "Show more") and the first page with what the category's filters offer (`fetchExtraPage`).

export type ExtraList =
  | { readonly cat: "fixtures"; readonly page: ListPage<MysekaiFixtureRow> }
  | { readonly cat: "materials"; readonly page: ListPage<MysekaiMaterial> }
  | { readonly cat: "frames"; readonly page: ListPage<MysekaiPhotoFrame> }
  | { readonly cat: "shop"; readonly page: ListPage<MysekaiShopItem> }
  | { readonly cat: "soundtracks"; readonly page: ListPage<MysekaiSoundtrack> }
  | { readonly cat: "missions"; readonly page: ListPage<Mission> }
  | { readonly cat: "news"; readonly page: ListPage<NewsItem> };

/** One page of a category. */
export const fetchExtraList = async (
  api: MasterApi,
  region: Region,
  query: ExtraQuery
): Promise<ExtraList> => {
  switch (query.cat) {
    case "fixtures":
      return { cat: query.cat, page: await fetchMysekaiFixturePage(api, region, query) };
    case "materials":
      return { cat: query.cat, page: await fetchMysekaiMaterialPage(api, region, query) };
    case "frames":
      return { cat: query.cat, page: await fetchMysekaiFramePage(api, region) };
    case "shop":
      return { cat: query.cat, page: await fetchMysekaiShopPage(api, region, query) };
    case "soundtracks":
      return { cat: query.cat, page: await fetchMysekaiSoundtrackPage(api, region, query) };
    case "missions":
      return { cat: query.cat, page: await fetchMissionPage(api, region, query) };
    case "news":
      return { cat: query.cat, page: await fetchNewsPage(api, region, query) };
  }
};

/** What a category view takes: the region, its query, its first page and its filters' data. */
export type ExtraPageData =
  | {
      readonly region: Region;
      readonly cat: "fixtures";
      readonly query: FixtureQuery;
      readonly page: ListPage<MysekaiFixtureRow>;
      /** Null when the filters failed to load: the list still shows. */
      readonly filters: MysekaiFixtureFilters | null;
    }
  | {
      readonly region: Region;
      readonly cat: "materials";
      readonly query: MaterialQuery;
      readonly page: ListPage<MysekaiMaterial>;
    }
  | {
      readonly region: Region;
      readonly cat: "frames";
      readonly query: FrameQuery;
      readonly page: ListPage<MysekaiPhotoFrame>;
    }
  | {
      readonly region: Region;
      readonly cat: "shop";
      readonly query: ShopQuery;
      readonly page: ListPage<MysekaiShopItem>;
    }
  | {
      readonly region: Region;
      readonly cat: "soundtracks";
      readonly query: SoundtrackQuery;
      readonly page: ListPage<MysekaiSoundtrack>;
      readonly categories: MysekaiSoundtrackCategory[];
    }
  | {
      readonly region: Region;
      readonly cat: "missions";
      readonly query: MissionQuery;
      readonly page: ListPage<Mission>;
    }
  | {
      readonly region: Region;
      readonly cat: "news";
      readonly query: NewsQuery;
      readonly page: ListPage<NewsItem>;
    };

/** The first page of a category with its filters' data (API failures throw, as `withApi` expects). */
export const fetchExtraPage = async (
  api: MasterApi,
  region: Region,
  query: ExtraQuery
): Promise<ExtraPageData> => {
  const first = { ...query, ...("page" in query ? { page: 1 } : {}) } as ExtraQuery;
  switch (first.cat) {
    case "fixtures": {
      const [page, filters] = await Promise.all([
        fetchMysekaiFixturePage(api, region, first),
        optional(() => fetchMysekaiFixtureFilters(api, region))
      ]);
      return { region, cat: first.cat, query: first, page, filters };
    }
    case "soundtracks": {
      const [page, categories] = await Promise.all([
        fetchMysekaiSoundtrackPage(api, region, first),
        optional(() => fetchMysekaiSoundtrackCategories(api, region))
      ]);
      return { region, cat: first.cat, query: first, page, categories: categories ?? [] };
    }
    default: {
      const list = await fetchExtraList(api, region, first);
      return { region, query: first, ...list } as ExtraPageData;
    }
  }
};

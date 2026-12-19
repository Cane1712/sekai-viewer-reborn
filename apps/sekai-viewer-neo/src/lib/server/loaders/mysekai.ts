import {
  filterMysekaiMaterials,
  toMysekaiFixtureDetail,
  toMysekaiFixtureFilters,
  toMysekaiFixtureRow,
  toMysekaiMaterial,
  toMysekaiMaterialDetail,
  toMysekaiPhotoFrame,
  toMysekaiShopItem,
  toMysekaiSoundtrack,
  toMysekaiSoundtrackCategories,
  type MasterApi,
  type MysekaiFixtureFilters,
  type MysekaiFixtureRow,
  type MysekaiMaterial,
  type MysekaiPhotoFrame,
  type MysekaiShopItem,
  type MysekaiSoundtrack,
  type MysekaiSoundtrackCategory,
  type Region
} from "@platform/sekai-domain";
import { error } from "@sveltejs/kit";
import type {
  FixtureQuery,
  MaterialQuery,
  ShopQuery,
  SoundtrackQuery
} from "#lib/views/extra/extra-query.js";
import { fetchAllPages, toListPage, type ListPage } from "./events-list.js";

// MySekai: every region has it (fixtures, materials, sound tracks, photo frames); only JP has
// the secret shop so far. Pictures and sounds come from the JP asset bucket.

/** Rows per page of the paged lists: 48 fills whole rows of 2, 3, 4, 6 and 8 columns. */
export const MYSEKAI_PAGE_SIZE = 48;

/** A list held whole (a hundred items or fewer), as one page. */
const wholePage = <T>(items: T[]): ListPage<T> => ({
  items,
  total: items.length,
  hasNext: false,
  page: 1
});

// ---- materials ----

const fetchAllMaterials = (api: MasterApi, region: Region): Promise<MysekaiMaterial[]> =>
  fetchAllPages(async (page) =>
    toListPage(
      await api.get(`mysekaiMaterials/${region}/list`, { page, page_size: 100 }),
      toMysekaiMaterial
    )
  );

/** Every material of a tab whose name has the text (about a hundred, filtered here). */
export const fetchMysekaiMaterialPage = async (
  api: MasterApi,
  region: Region,
  query: MaterialQuery
): Promise<ListPage<MysekaiMaterial>> =>
  wholePage(filterMysekaiMaterials(await fetchAllMaterials(api, region), query.tab, query.q));

/** A material, where it is gathered and the fixtures it builds. */
export const loadMysekaiMaterial = async (api: MasterApi, region: Region, id: number) => {
  const material = toMysekaiMaterialDetail(await api.get(`mysekaiMaterials/${region}/${id}`));
  if (material === null) error(404, "Not found");
  return { region, material };
};

// ---- fixtures ----

export const fetchMysekaiFixturePage = async (
  api: MasterApi,
  region: Region,
  query: FixtureQuery
): Promise<ListPage<MysekaiFixtureRow>> =>
  toListPage(
    await api.get(`mysekaiFixtures/${region}/list`, {
      page: query.page,
      page_size: MYSEKAI_PAGE_SIZE,
      sort_by: "id",
      sort_order: query.order,
      name: query.q || undefined,
      main_genre_id: query.genre ?? undefined,
      sub_genre_id: query.genre === null ? undefined : (query.sub ?? undefined),
      tag_id: query.tag ?? undefined
    }),
    toMysekaiFixtureRow
  );

/** The genres and the series, unit and character tags the fixture list filters by. */
export const fetchMysekaiFixtureFilters = async (
  api: MasterApi,
  region: Region
): Promise<MysekaiFixtureFilters> =>
  toMysekaiFixtureFilters(await api.get(`mysekaiFixtures/${region}/filters`));

/** A fixture: its recipe, how it is obtained, what it breaks into, its bonus and colors. */
export const loadMysekaiFixture = async (api: MasterApi, region: Region, id: number) => {
  const fixture = toMysekaiFixtureDetail(await api.get(`mysekaiFixtures/${region}/${id}`));
  if (fixture === null) error(404, "Not found");
  return { region, fixture };
};

// ---- the secret shop ----

/** The secret shop's items of a type whose names have the text, in the game's order. */
export const fetchMysekaiShopPage = async (
  api: MasterApi,
  region: Region,
  query: ShopQuery
): Promise<ListPage<MysekaiShopItem>> => {
  const search = query.q.toLowerCase();
  const items = await fetchAllPages(async (page) =>
    toListPage(
      await api.get(`mysekaiShops/${region}/list`, { page, page_size: 100 }),
      toMysekaiShopItem
    )
  );
  return wholePage(
    items
      .filter(
        (item) =>
          (query.type === null || item.shopType === query.type) &&
          (search === "" ||
            item.resources.some((resource) => resource.name?.toLowerCase().includes(search)))
      )
      .sort((a, b) => (a.seq ?? a.id) - (b.seq ?? b.id))
  );
};

// ---- photo frames ----

/** Every photo frame (about a dozen), in the game's order. */
export const fetchMysekaiFramePage = async (
  api: MasterApi,
  region: Region
): Promise<ListPage<MysekaiPhotoFrame>> => {
  const frames = await fetchAllPages(async (page) =>
    toListPage(
      await api.get(`mysekaiPhotoDecorations/${region}/list`, { page, page_size: 100 }),
      toMysekaiPhotoFrame
    )
  );
  return wholePage(frames.sort((a, b) => (a.seq ?? a.id) - (b.seq ?? b.id) || a.id - b.id));
};

// ---- sound tracks ----

/** Sound tracks are the music records of the `music_sound_track` type. */
export const fetchMysekaiSoundtrackPage = async (
  api: MasterApi,
  region: Region,
  query: SoundtrackQuery
): Promise<ListPage<MysekaiSoundtrack>> =>
  toListPage(
    await api.get(`mysekaiMusicRecords/${region}/list`, {
      page: query.page,
      page_size: MYSEKAI_PAGE_SIZE,
      track_type: "music_sound_track",
      name: query.q || undefined,
      sound_track_category_id: query.category ?? undefined
    }),
    toMysekaiSoundtrack
  );

export const fetchMysekaiSoundtrackCategories = async (
  api: MasterApi,
  region: Region
): Promise<MysekaiSoundtrackCategory[]> =>
  toMysekaiSoundtrackCategories(await api.get(`mysekaiMusicRecords/${region}/filters`));

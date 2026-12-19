import {
  toComicSummary,
  toCostumeSummary,
  toHonorSummary,
  toStampSummary,
  type ComicSummary,
  type CostumeSummary,
  type HonorSummary,
  type MasterApi,
  type Region,
  type StampSummary
} from "@platform/sekai-domain";
import { listSpoiler } from "../api.js";
import { toListPage, type ListPage } from "./events-list.js";

// Library collections: costumes, honors (titles), stamps and comics.

export type CollectionQuery = {
  readonly page?: number;
  readonly pageSize?: number;
  readonly character?: number | null;
  /** Any of these characters (costumes and stamps; `character` wins when set). */
  readonly characters?: readonly number[];
  /** Name search (costumes and stamps). */
  readonly name?: string;
  readonly sortBy?: string;
  readonly sortOrder?: "asc" | "desc";
};

export const fetchCostumePage = async (
  api: MasterApi,
  region: Region,
  query: CollectionQuery = {}
): Promise<ListPage<CostumeSummary>> =>
  toListPage(
    await api.get(`costume3dOutfits/${region}/list`, {
      page: query.page ?? 1,
      page_size: query.pageSize ?? 48,
      character_id: query.character ?? (query.characters?.join(",") || undefined),
      name: query.name || undefined,
      spoiler: listSpoiler(),
      sort_by: query.sortBy ?? "publishedAt",
      sort_order: query.sortOrder ?? "desc"
    }),
    toCostumeSummary
  );

export const fetchHonorPage = async (
  api: MasterApi,
  region: Region,
  query: CollectionQuery = {}
): Promise<ListPage<HonorSummary>> =>
  toListPage(
    await api.get(`honors/${region}/list`, {
      page: query.page ?? 1,
      page_size: query.pageSize ?? 48,
      sort_by: "id",
      sort_order: query.sortOrder ?? "desc"
    }),
    toHonorSummary
  );

export const fetchStampPage = async (
  api: MasterApi,
  region: Region,
  query: CollectionQuery = {}
): Promise<ListPage<StampSummary>> =>
  toListPage(
    await api.get(`stamps/${region}/list`, {
      page: query.page ?? 1,
      page_size: query.pageSize ?? 48,
      character_id: query.character ?? (query.characters?.join(",") || undefined),
      name: query.name || undefined,
      spoiler: listSpoiler(),
      sort_by: "id",
      sort_order: query.sortOrder ?? "desc"
    }),
    toStampSummary
  );

export const fetchComicPage = async (
  api: MasterApi,
  region: Region,
  query: CollectionQuery = {}
): Promise<ListPage<ComicSummary>> =>
  toListPage(
    await api.get(`comics/${region}/list`, {
      page: query.page ?? 1,
      page_size: query.pageSize ?? 48
    }),
    toComicSummary
  );

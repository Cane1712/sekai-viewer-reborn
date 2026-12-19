// The master API's cross-language search (`search/{region}`): song, card and event names match
// in every region's language, and the region's own items come back in the shape of their lists.
// A kind's search takes the same filters and sorts as its list, so every song, card and event
// list with text asks the search instead (`fetchKindPage`, `events-list.ts`), and an English
// title finds the song on any server.
import { obj, type Json, type MasterApi, type Region } from "@platform/sekai-domain";
import { toListPage, type ListPage, type SearchKind } from "./events-list.js";

export type { SearchKind };

export type SearchRequest = {
  readonly q: string;
  /** One kind, or all three. */
  readonly type?: SearchKind;
  readonly page?: number;
  /** Items of each kind. */
  readonly pageSize: number;
  readonly spoiler?: true;
};

/** All three kinds at once (no filters): All's sections when text is their only condition. */
export const fetchSearch = (
  api: MasterApi,
  region: Region,
  request: SearchRequest
): Promise<Json> =>
  api.get(`search/${region}`, {
    q: request.q,
    type: request.type,
    page: request.page ?? 1,
    page_size: request.pageSize,
    spoiler: request.spoiler
  });

/** One kind's page of a search answer; empty when the answer lacks it. */
export const searchKindPage = <T>(
  body: Json,
  kind: SearchKind,
  read: (value: unknown) => T | null
): ListPage<T> => toListPage(obj(body[kind]) ?? {}, read);

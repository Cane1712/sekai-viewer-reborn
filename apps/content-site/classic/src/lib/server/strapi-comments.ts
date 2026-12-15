// Read-only comments and announcement translators from Strapi: posting needs a sign-in this site
// does not have. Only the fields the page shows leave this module (no e-mail addresses or report
// records), and comment bodies are parsed into a Markdown tree, never passed on as HTML.
import { SEKAI_STRAPI_BASE_URL } from "$app/env/private";
import { parseMarkdown, type MdBlock } from "#classic/markdown.js";
import { createSwrCache } from "@platform/ui-classic/server/swr-cache";

/** The content kinds comments attach to. */
export type CommentContentKind = "card" | "music" | "event" | "virtualLive" | "announcement";

type KindConfig = {
  /** The Strapi collection that maps a game id to the comment id (absent for announcements). */
  collection?: { path: string; field: string };
  /** The comment thread prefix (`/comments/<type>:<id>`). */
  commentType: string;
};

const KINDS: Record<CommentContentKind, KindConfig> = {
  card: { collection: { path: "cards", field: "cardId" }, commentType: "cards" },
  music: { collection: { path: "musics", field: "musicId" }, commentType: "musics" },
  event: { collection: { path: "events", field: "eventId" }, commentType: "event" },
  virtualLive: {
    collection: { path: "virtual-lives", field: "virtualLiveId" },
    commentType: "virtual-live"
  },
  announcement: { commentType: "announcement" }
};

export type CommentView = {
  id: number;
  author: string;
  /** An https avatar URL, or null. */
  avatar: string | null;
  createdAt: string | null;
  points: number;
  body: MdBlock[];
};

export type CommentListResult =
  /** The content has a comment thread (possibly empty). */
  | { status: "ready"; comments: CommentView[] }
  /** Strapi knows no record for this content: no comment section. */
  | { status: "none" }
  /** No Strapi configured, or it failed: the section is left out. */
  | { status: "unavailable" };

export type ContributorView = { id: number; name: string; avatar: string | null };

export const STRAPI_REQUEST_TIMEOUT_MS = 5_000;

type Fetcher = typeof globalThis.fetch;

const getStrapiBaseUrl = (): string | null => {
  const value = SEKAI_STRAPI_BASE_URL?.trim().replace(/\/+$/, "");
  return value ? value : null;
};

const commentCache = createSwrCache<CommentListResult>({
  freshMs: 5 * 60_000,
  staleMs: 60 * 60_000,
  failureMs: 60_000,
  maxEntries: 500,
  isFailure: (value) => value.status === "unavailable"
});

const contributorCache = createSwrCache<ContributorView[] | null>({
  freshMs: 30 * 60_000,
  staleMs: 24 * 60 * 60_000,
  failureMs: 60_000,
  maxEntries: 200,
  isFailure: (value) => value === null
});

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const toText = (value: unknown): string => (typeof value === "string" ? value : "");

const toHttpsUrl = (value: unknown): string | null => {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
};

/**
 * Production passes no fetcher: SvelteKit's event `fetch` adds an `Origin` header, and Strapi
 * answers a foreign Origin with a 500 (see `routes/announcement/announcements.server.ts`).
 */
const getJson = async (fetcher: Fetcher, url: string): Promise<unknown> => {
  const response = await fetcher(url, {
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(STRAPI_REQUEST_TIMEOUT_MS)
  });
  if (!response.ok) throw new Error(`Strapi request failed with ${response.status}`);
  return response.json();
};

/** One comment as the page shows it; blocked and removed comments are left out. */
export const normalizeComment = (value: unknown): CommentView | null => {
  if (!isRecord(value)) return null;
  if (value.blocked === true || value.removed === true) return null;
  const id = typeof value.id === "number" ? value.id : Number(value.id);
  if (!Number.isInteger(id) || id <= 0) return null;
  const user = isRecord(value.authorUser) ? value.authorUser : {};
  const createdAt = toText(value.created_at);
  return {
    id,
    author: toText(user.nickname) || toText(value.authorName),
    avatar: toHttpsUrl(value.authorAvatar),
    createdAt: createdAt && !Number.isNaN(Date.parse(createdAt)) ? createdAt : null,
    points: typeof value.points === "number" ? value.points : 0,
    body: parseMarkdown(toText(value.content))
  };
};

const fetchComments = async (
  fetcher: Fetcher,
  baseUrl: string,
  kind: CommentContentKind,
  contentId: number
): Promise<CommentListResult> => {
  const config = KINDS[kind];
  try {
    let threadId = contentId;
    if (config.collection) {
      const query = new URLSearchParams({
        _limit: "1",
        [config.collection.field]: String(contentId)
      });
      const records = await getJson(fetcher, `${baseUrl}/${config.collection.path}?${query}`);
      const record = Array.isArray(records) ? records[0] : null;
      const id = isRecord(record) ? Number(record.id) : NaN;
      if (!Number.isInteger(id) || id <= 0) return { status: "none" };
      threadId = id;
    }
    const payload = await getJson(fetcher, `${baseUrl}/comments/${config.commentType}:${threadId}`);
    const comments = (Array.isArray(payload) ? payload : []).flatMap((entry) => {
      const comment = normalizeComment(entry);
      return comment ? [comment] : [];
    });
    return { status: "ready", comments };
  } catch (error: unknown) {
    console.warn(`[comments] ${kind} ${contentId} request failed`, error);
    return { status: "unavailable" };
  }
};

/**
 * The comments on one piece of content. Never rejects; meant to be returned unawaited from a
 * load so the page streams it after first paint.
 */
export const loadComments = async (
  kind: CommentContentKind,
  contentId: number | string,
  fetcher: Fetcher = globalThis.fetch
): Promise<CommentListResult> => {
  const baseUrl = getStrapiBaseUrl();
  const id = Number(contentId);
  if (!baseUrl || !Number.isSafeInteger(id) || id <= 0) return { status: "unavailable" };
  try {
    return await commentCache.get(`${kind}:${id}`, () => fetchComments(fetcher, baseUrl, kind, id));
  } catch {
    return { status: "unavailable" };
  }
};

/** A translation's contributor as the announcement page shows it. */
export const normalizeContributor = (value: unknown): ContributorView | null => {
  if (!isRecord(value)) return null;
  const id = typeof value.id === "number" ? value.id : Number(value.id);
  if (!Number.isInteger(id) || id <= 0) return null;
  const avatar = isRecord(value.avatar) ? toHttpsUrl(value.avatar.url) : null;
  return { id, name: toText(value.nickname), avatar };
};

/**
 * The translators of an announcement (users of the first translation whose target is
 * `announcement:<id>`). Empty when it is not a translation or on failure.
 */
export const loadAnnouncementTranslators = async (
  announcementId: number | string,
  fetcher: Fetcher = globalThis.fetch
): Promise<ContributorView[]> => {
  const baseUrl = getStrapiBaseUrl();
  const id = Number(announcementId);
  if (!baseUrl || !Number.isSafeInteger(id) || id <= 0) return [];
  try {
    const result = await contributorCache.get(`announcement:${id}`, async () => {
      const response = await fetcher(`${baseUrl}/translations/slug/target/announcement:${id}`, {
        headers: { accept: "application/json" },
        signal: AbortSignal.timeout(STRAPI_REQUEST_TIMEOUT_MS)
      });
      // Strapi answers 404 for an announcement that is not a translation.
      if (response.status === 404) return [];
      if (!response.ok) return null;
      const payload: unknown = await response.json();
      const first = Array.isArray(payload) ? payload[0] : null;
      if (!isRecord(first) || !Array.isArray(first.users)) return [];
      return first.users.flatMap((user) => {
        const contributor = normalizeContributor(user);
        return contributor ? [contributor] : [];
      });
    });
    return result ?? [];
  } catch {
    return [];
  }
};

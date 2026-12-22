// The visitor's own data, kept on this device only (no account): oshi, favorites, compare list,
// reading progress, history, planner inputs and reminders, and per server what a game account
// holds (owned cards, the visitor's copy of each, clear marks, wanted cards, crystals). Pure
// helpers; the reactive store is local-store.svelte.ts.
import { isRegion, regions, type Region } from "@platform/sekai-domain";

export type ReadingProgress = {
  /** Line index the visitor reached. */
  readonly line: number;
  readonly total: number;
  readonly read: boolean;
  readonly at: number;
  /** The episode's title as the reader showed it, for Me › History. */
  readonly title?: string;
};

export type Viewed = {
  readonly kind: "card" | "event" | "song" | "gacha" | "virtualLive";
  readonly href: string;
  readonly title: string;
  readonly at: number;
};

/**
 * The last search: the library's query string (`c=17&q=…` for All, as `/find` had it, or
 * `cat=songs&q=…`), its conditions as one line, and when.
 */
export type LastFind = { readonly query: string; readonly label: string; readonly at: number };

export type PlannerInput = {
  readonly current: number;
  readonly target: number;
  readonly objective: "plays" | "time" | "overflow";
  readonly mode: "solo" | "auto";
};

/**
 * The visitor's own copy of an owned card, as the card layer edits it. Cards without one are
 * taken as fully raised: top level, trained, both side stories, top skill level, master rank 0.
 */
export type CardDetail = {
  readonly level: number;
  readonly trained: boolean;
  /** 0–5. */
  readonly masterRank: number;
  /** 1–4 (the card's skill's top level). */
  readonly skillLevel: number;
  /** Side stories read, in order: 0, 1 (the first) or 2. */
  readonly sideStories: number;
  readonly updatedAt: number;
};

/** A song difficulty's best result: 1 Clear, 2 Full Combo, 3 All Perfect. */
export type ClearMark = 1 | 2 | 3;

/** What just went into a server's account: a card marked owned or wanted, or a song's first clear. */
export const accountAddKinds = ["owned", "wanted", "clear"] as const;
export type AccountAddKind = (typeof accountAddKinds)[number];
export const isAccountAddKind = (value: unknown): value is AccountAddKind =>
  typeof value === "string" && (accountAddKinds as readonly string[]).includes(value);
export type ClearRecord = { readonly mark: ClearMark; readonly updatedAt: number };

/** What one server's game account holds. */
export type AccountData = {
  owned: number[];
  /** When each owned card was added in bulk, for the "new" mark. */
  ownedAddedAt: Record<string, number>;
  /** Owned cards' levels and the rest, by card ID. */
  cardDetails: Record<string, CardDetail>;
  /** Clear marks by "musicId/difficulty" (`clearKey`). */
  clears: Record<string, ClearRecord>;
  /** Cards the visitor wants, in the order they were added. */
  wanted: number[];
  /** The crystals the visitor has, for the wishlist's odds; null until entered. */
  crystals: number | null;
};

/** Each server's account; a server the visitor has not used has none. */
export type Accounts = Partial<Record<Region, AccountData>>;

export type LocalData = {
  /** Character IDs, in the order the visitor picked them. */
  oshi: number[];
  favoriteCards: number[];
  favoriteSongs: number[];
  /** Story keys, such as "event/12/3" (see the reader). */
  favoriteStories: string[];
  compare: number[];
  /** Reading progress by story key. */
  reading: Record<string, ReadingProgress>;
  viewed: Viewed[];
  lastFind: LastFind | null;
  planner: Record<string, PlannerInput>;
  /** Virtual live shows to remind, as "liveId@startTime". */
  reminders: string[];
  accounts: Accounts;
};

export const emptyAccount = (): AccountData => ({
  owned: [],
  ownedAddedAt: {},
  cardDetails: {},
  clears: {},
  wanted: [],
  crystals: null
});

export const emptyLocalData = (): LocalData => ({
  oshi: [],
  favoriteCards: [],
  favoriteSongs: [],
  favoriteStories: [],
  compare: [],
  reading: {},
  viewed: [],
  lastFind: null,
  planner: {},
  reminders: [],
  accounts: {}
});

export const localDataKeys = Object.keys(emptyLocalData()) as (keyof LocalData)[];
const accountKeys = Object.keys(emptyAccount()) as (keyof AccountData)[];

export const MAX_COMPARE = 3;
export const MAX_VIEWED = 30;

/** `list` with `value` added at the end, or removed when present. */
export const toggle = <T>(list: readonly T[], value: T): T[] =>
  list.includes(value) ? list.filter((item) => item !== value) : [...list, value];

/** Compare keeps the newest `MAX_COMPARE` cards. */
export const toggleCompare = (list: readonly number[], id: number): number[] =>
  list.includes(id) ? list.filter((item) => item !== id) : [...list, id].slice(-MAX_COMPARE);

/** The `clears` key of a song's difficulty. */
export const clearKey = (musicId: number, difficulty: string): string => `${musicId}/${difficulty}`;

/** The mark after `mark` when it is tapped: none → Clear → FC → AP → none. */
export const nextClearMark = (mark: ClearMark | null | undefined): ClearMark | null =>
  mark === 3 ? null : (((mark ?? 0) + 1) as ClearMark);

export const MAX_CRYSTALS = 9_999_999;

export const pushViewed = (list: readonly Viewed[], item: Viewed): Viewed[] =>
  [item, ...list.filter((entry) => entry.href !== item.href)].slice(0, MAX_VIEWED);

const isNumberList = (value: unknown): value is number[] =>
  Array.isArray(value) && value.every((item) => typeof item === "number" && Number.isFinite(item));
const isStringList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === "string");
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);
const viewedKinds: readonly Viewed["kind"][] = ["card", "event", "song", "gacha", "virtualLive"];
/** A path on this site ("/card/jp/1"), never another origin or a `javascript:` URL. */
const isSitePath = (value: unknown): value is string =>
  typeof value === "string" && value.startsWith("/") && !value.startsWith("//");

const isViewed = (value: unknown): value is Viewed =>
  isRecord(value) &&
  viewedKinds.includes(value.kind as Viewed["kind"]) &&
  isSitePath(value.href) &&
  typeof value.title === "string" &&
  isNumber(value.at);

const isReading = (value: unknown): value is ReadingProgress =>
  isRecord(value) &&
  isNumber(value.line) &&
  isNumber(value.total) &&
  typeof value.read === "boolean" &&
  isNumber(value.at) &&
  (value.title === undefined || typeof value.title === "string");

const isPlannerInput = (value: unknown): value is PlannerInput =>
  isRecord(value) &&
  isNumber(value.current) &&
  isNumber(value.target) &&
  typeof value.objective === "string" &&
  typeof value.mode === "string";

const isIntIn = (value: unknown, low: number, high: number): value is number =>
  Number.isInteger(value) && (value as number) >= low && (value as number) <= high;

const isCardDetail = (value: unknown): value is CardDetail =>
  isRecord(value) &&
  isIntIn(value.level, 1, 100) &&
  typeof value.trained === "boolean" &&
  isIntIn(value.masterRank, 0, 5) &&
  isIntIn(value.skillLevel, 1, 4) &&
  isIntIn(value.sideStories, 0, 2) &&
  isNumber(value.updatedAt);

const isClearRecord = (value: unknown): value is ClearRecord =>
  isRecord(value) && isIntIn(value.mark, 1, 3) && isNumber(value.updatedAt);

/** "123/master": a song ID and a difficulty name. */
const isClearKey = (key: string): boolean => /^[1-9]\d*\/[a-z]+$/.test(key);
const isCardKey = (key: string): boolean => /^[1-9]\d*$/.test(key);

const isLastFind = (value: unknown): value is LastFind =>
  isRecord(value) &&
  typeof value.query === "string" &&
  typeof value.label === "string" &&
  isNumber(value.at);

/** The entries of a stored map whose values pass `check` (and whose keys pass `key`). */
const recordOf = <T>(
  raw: unknown,
  check: (value: unknown) => value is T,
  key: (name: string) => boolean = () => true
): Record<string, T> =>
  isRecord(raw)
    ? Object.fromEntries(
        Object.entries(raw).filter(
          (entry): entry is [string, T] => key(entry[0]) && check(entry[1])
        )
      )
    : {};

/** One account's stored field, or its default when it is missing or malformed. */
const parseAccountField = <K extends keyof AccountData>(key: K, raw: unknown): AccountData[K] => {
  switch (key) {
    case "ownedAddedAt":
      return recordOf(raw, isNumber) as AccountData[K];
    case "cardDetails":
      return recordOf(raw, isCardDetail, isCardKey) as AccountData[K];
    case "clears":
      return recordOf(raw, isClearRecord, isClearKey) as AccountData[K];
    case "crystals":
      return (isIntIn(raw, 0, MAX_CRYSTALS) ? raw : null) as AccountData[K];
    default:
      return (isNumberList(raw) ? raw : emptyAccount()[key]) as AccountData[K];
  }
};

/** A stored account, its malformed fields at their defaults. */
const parseAccount = (source: unknown): AccountData => {
  const record = isRecord(source) ? source : {};
  return Object.fromEntries(
    accountKeys.map((key) => [key, parseAccountField(key, record[key])])
  ) as AccountData;
};

const parseAccounts = (raw: unknown): Accounts => {
  if (!isRecord(raw)) return {};
  const accounts: Accounts = {};
  for (const region of regions) {
    if (isRecord(raw[region])) accounts[region] = parseAccount(raw[region]);
  }
  return accounts;
};

/**
 * One stored value, or the default when it is missing or malformed. Entries that are not well
 * formed are dropped one by one, so a hand-edited backup cannot break the pages or inject links.
 */
export const parseStored = <K extends keyof LocalData>(key: K, raw: unknown): LocalData[K] => {
  const fallback = emptyLocalData()[key];
  switch (key) {
    case "favoriteStories":
    case "reminders":
      return (isStringList(raw) ? raw : fallback) as LocalData[K];
    case "viewed":
      return (Array.isArray(raw) ? raw.filter(isViewed) : fallback) as LocalData[K];
    case "lastFind":
      return (isLastFind(raw) ? raw : null) as LocalData[K];
    case "reading":
      return recordOf(raw, isReading) as LocalData[K];
    case "planner":
      return recordOf(raw, isPlannerInput) as LocalData[K];
    case "accounts":
      return parseAccounts(raw) as LocalData[K];
    default:
      return (isNumberList(raw) ? raw : fallback) as LocalData[K];
  }
};

const union = <T>(a: readonly T[], b: readonly T[]): T[] => [...new Set([...a, ...b])];

/** Two maps of dated records joined entry by entry: the newer record of a key wins. */
const newest = <T extends { readonly updatedAt: number }>(
  current: Record<string, T>,
  other: Record<string, T>
): Record<string, T> => {
  const joined = { ...current };
  for (const [key, record] of Object.entries(other)) {
    const here = joined[key];
    if (!here || record.updatedAt > here.updatedAt) joined[key] = record;
  }
  return joined;
};

/** One episode's progress on two sides: reading only goes on, so the furthest line and "read" stay. */
export const joinReading = (a: ReadingProgress, b: ReadingProgress): ReadingProgress => {
  const [later, earlier] = a.at >= b.at ? [a, b] : [b, a];
  const title = later.title ?? earlier.title;
  return {
    ...later,
    line: later.total === earlier.total ? Math.max(later.line, earlier.line) : later.line,
    read: later.read || earlier.read,
    ...(title === undefined ? {} : { title })
  };
};

const joinReadings = (
  current: LocalData["reading"],
  other: LocalData["reading"]
): LocalData["reading"] => {
  const joined = { ...current };
  for (const [key, there] of Object.entries(other)) {
    const here = joined[key];
    joined[key] = here ? joinReading(here, there) : there;
  }
  return joined;
};

const laterFind = (here: LastFind | null, there: LastFind | null): LastFind | null =>
  here && there && there.at > here.at ? there : (here ?? there);

/** Two accounts joined: lists merged, the newer dated record of a key, the crystals here kept. */
export const mergeAccount = (current: AccountData, other: AccountData): AccountData => ({
  owned: union(current.owned, other.owned),
  ownedAddedAt: { ...other.ownedAddedAt, ...current.ownedAddedAt },
  cardDetails: newest(current.cardDetails, other.cardDetails),
  clears: newest(current.clears, other.clears),
  wanted: union(current.wanted, other.wanted),
  crystals: current.crystals ?? other.crystals
});

/**
 * Restores a backup into `current`: lists are merged and nothing already here is overwritten,
 * except dated records (card details, clears, views, the last search), where the newer of the two
 * stays, and reading progress, which keeps the furthest. Accounts merge server by server.
 */
export const mergeBackup = (current: LocalData, backup: unknown): LocalData => {
  const source = isRecord(backup) && isRecord(backup.data) ? backup.data : backup;
  if (!isRecord(source)) return current;
  const read = <K extends keyof LocalData>(key: K): LocalData[K] => parseStored(key, source[key]);
  const accounts: Accounts = { ...current.accounts };
  for (const [server, account] of Object.entries(read("accounts"))) {
    if (!isRegion(server) || !account) continue;
    const here = accounts[server];
    accounts[server] = here ? mergeAccount(here, account) : account;
  }
  return {
    oshi: union(current.oshi, read("oshi")),
    favoriteCards: union(current.favoriteCards, read("favoriteCards")),
    favoriteSongs: union(current.favoriteSongs, read("favoriteSongs")),
    favoriteStories: union(current.favoriteStories, read("favoriteStories")),
    // The backup's cards fill only the room left: the ones here stay.
    compare: union(current.compare, read("compare")).slice(0, MAX_COMPARE),
    reading: joinReadings(current.reading, read("reading")),
    viewed: [...current.viewed, ...read("viewed")]
      .sort((a, b) => b.at - a.at)
      .filter((item, index, all) => all.findIndex((other) => other.href === item.href) === index)
      .slice(0, MAX_VIEWED),
    lastFind: laterFind(current.lastFind, read("lastFind")),
    planner: { ...read("planner"), ...current.planner },
    reminders: union(current.reminders, read("reminders")),
    accounts
  };
};

export const BACKUP_FORMAT = "sekai-viewer-neo-backup";

/** Whether `value` is a backup file's content (`toBackup`), as opposed to any other JSON. */
export const isBackup = (value: unknown): boolean =>
  isRecord(value) && value.format === BACKUP_FORMAT && isRecord(value.data);

/** The backup's settings (storage key → value), or none. */
export const backupSettings = (value: unknown): Record<string, string> => {
  const settings = isRecord(value) && isRecord(value.settings) ? value.settings : {};
  return Object.fromEntries(
    Object.entries(settings).filter(
      (entry): entry is [string, string] => typeof entry[1] === "string"
    )
  );
};

/** "sekai-viewer-neo-backup-2026-12-15.json", dated in the visitor's calendar. */
export const backupFileName = (now: number): string => {
  const date = new Date(now);
  const pad = (value: number): string => String(value).padStart(2, "0");
  return `${BACKUP_FORMAT}-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.json`;
};

export const toBackup = (data: LocalData, settings: Record<string, string>, now: number) => ({
  format: BACKUP_FORMAT,
  version: 1,
  exportedAt: new Date(now).toISOString(),
  data,
  settings
});

// Joins two devices' changes item by item (DESIGN.md › Account). Each side is compared with
// `base`, what both held after the last sync, so what one side added, changed or took out is told
// from what it never had: no removal marks are kept, and clocks only decide when both sides
// changed the same item. Pure.
import {
  MAX_COMPARE,
  MAX_VIEWED,
  emptyAccount,
  emptyLocalData,
  joinReading,
  type AccountData,
  type Accounts,
  type LocalData,
  type LastFind,
  type ReadingProgress,
  type Viewed
} from "#lib/local/local-data.js";
import { regions } from "@platform/sekai-domain";

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Whether two JSON values are equal; the order of an object's keys does not count (jsonb). */
export const same = (a: unknown, b: unknown): boolean => {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((item, index) => same(item, b[index]));
  }
  if (!isObject(a) || !isObject(b)) return false;
  const keys = Object.keys(a).filter((key) => a[key] !== undefined);
  return (
    keys.length === Object.keys(b).filter((key) => b[key] !== undefined).length &&
    keys.every((key) => same(a[key], b[key]))
  );
};

/** One value on the three sides; `hereNewer` decides when both sides changed it. */
type Sides<T> = {
  readonly base: T;
  readonly here: T;
  readonly there: T;
  readonly hereNewer: boolean;
};

const mergeValue = <T>({ base, here, there, hereNewer }: Sides<T>): T => {
  if (same(here, base)) return there;
  if (same(there, base)) return here;
  return hereNewer ? here : there;
};

/** Lists of IDs: what either side added or took out counts, in the newer side's order. */
const mergeList = <T>(sides: Sides<readonly T[]>): T[] => {
  const { base, here, there, hereNewer } = sides;
  if (same(here, base)) return [...there];
  if (same(there, base)) return [...here];
  const lead = hereNewer ? here : there;
  const other = hereNewer ? there : here;
  const known = new Set(base);
  const inLead = new Set(lead);
  const inOther = new Set(other);
  return [
    ...lead.filter((item) => inOther.has(item) || !known.has(item)),
    ...other.filter((item) => !inLead.has(item) && !known.has(item))
  ];
};

/** When a record says itself it changed (`updatedAt`, `at`), or null. */
const timeOf = (record: unknown): number | null => {
  if (!isObject(record)) return null;
  const time = record.updatedAt ?? record.at;
  return typeof time === "number" ? time : null;
};

/** Joins an entry both sides changed. */
type Join<T> = (here: T, there: T, hereNewer: boolean) => T;

const newerOf = <T>(here: T, there: T, hereNewer: boolean): T => {
  const mine = timeOf(here);
  const theirs = timeOf(there);
  if (mine !== null && theirs !== null) return mine > theirs ? here : there;
  return hereNewer ? here : there;
};

/** One entry; undefined on a side that has none. A change beats a removal. */
const mergeEntry = <T>(
  { base, here, there, hereNewer }: Sides<T | undefined>,
  join: Join<T> = newerOf
): T | undefined => {
  if (same(here, base)) return there;
  if (same(there, base)) return here;
  if (here === undefined || there === undefined) return here ?? there;
  return join(here, there, hereNewer);
};

/** Maps, entry by entry. */
export const mergeRecord = <T>(
  sides: Sides<Readonly<Record<string, T>>>,
  join?: Join<T>
): Record<string, T> => {
  const { base, here, there, hereNewer } = sides;
  const merged: [string, T][] = [];
  for (const key of new Set([...Object.keys(there), ...Object.keys(here)])) {
    const value = mergeEntry(
      { base: base[key], here: here[key], there: there[key], hereNewer },
      join
    );
    if (value !== undefined) merged.push([key, value]);
  }
  return Object.fromEntries(merged);
};

const byHref = (list: readonly Viewed[]): Record<string, Viewed> =>
  Object.fromEntries(list.map((item) => [item.href, item]));

/** The history, page by page, newest first. */
const mergeViewed = ({ base, here, there, hereNewer }: Sides<readonly Viewed[]>): Viewed[] =>
  Object.values(
    mergeRecord({ base: byHref(base), here: byHref(here), there: byHref(there), hereNewer })
  )
    .sort((a, b) => b.at - a.at)
    .slice(0, MAX_VIEWED);

/** `sides` narrowed to one field of its objects. */
const field = <T, K extends keyof T>(sides: Sides<T>, key: K): Sides<T[K]> => ({
  base: sides.base[key],
  here: sides.here[key],
  there: sides.there[key],
  hereNewer: sides.hereNewer
});

const mergeAccountData = (sides: Sides<AccountData>): AccountData => ({
  owned: mergeList(field(sides, "owned")),
  ownedAddedAt: mergeRecord(field(sides, "ownedAddedAt")),
  cardDetails: mergeRecord(field(sides, "cardDetails")),
  clears: mergeRecord(field(sides, "clears")),
  wanted: mergeList(field(sides, "wanted")),
  crystals: mergeValue(field(sides, "crystals"))
});

/** The game accounts, server by server; a side without one holds an empty one. */
const mergeAccounts = ({ base, here, there, hereNewer }: Sides<Accounts>): Accounts => {
  const merged: Accounts = {};
  for (const region of regions) {
    if (!here[region] && !there[region]) continue;
    const account = mergeAccountData({
      base: base[region] ?? emptyAccount(),
      here: here[region] ?? emptyAccount(),
      there: there[region] ?? emptyAccount(),
      hereNewer
    });
    // Cleared on one side and unchanged on the other: gone, not an empty account.
    if ((here[region] && there[region]) || !same(account, emptyAccount())) merged[region] = account;
  }
  return merged;
};

type Mergers = { readonly [K in keyof LocalData]: (sides: Sides<LocalData[K]>) => LocalData[K] };

const mergers: Mergers = {
  oshi: mergeList,
  favoriteCards: mergeList,
  favoriteSongs: mergeList,
  favoriteStories: mergeList,
  // Both sides may have filled it: the ones added last stay, as when a card is added by hand.
  compare: (sides) => mergeList(sides).slice(-MAX_COMPARE),
  reading: (sides) => mergeRecord<ReadingProgress>(sides, joinReading),
  viewed: mergeViewed,
  lastFind: ({ base, here, there, hereNewer }) =>
    mergeEntry<LastFind>({
      base: base ?? undefined,
      here: here ?? undefined,
      there: there ?? undefined,
      hereNewer
    }) ?? null,
  planner: (sides) => mergeRecord(sides),
  reminders: mergeList,
  accounts: mergeAccounts
};

/** One local data key joined; a missing side holds the key's default. Values are parsed ones. */
export const mergeKey = <K extends keyof LocalData>(
  key: K,
  sides: Sides<unknown>
): LocalData[K] => {
  const fallback = emptyLocalData()[key];
  return mergers[key]({
    base: (sides.base ?? fallback) as LocalData[K],
    here: (sides.here ?? fallback) as LocalData[K],
    there: (sides.there ?? fallback) as LocalData[K],
    hereNewer: sides.hereNewer
  });
};

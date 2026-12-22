// Polls supporters vote on (DESIGN.md › Vote), as sekai-api answers them (`GET /polls`,
// `GET /me/votes`). Framework-free; `votes.svelte.ts` holds them.
import { obj, objs } from "@platform/sekai-domain";
import { repoLocaleByUiLocale, type SupportedUiLocale } from "@platform/i18n-runtime";

/** The languages a poll's texts are written in; English is always there. */
export const pollLanguages = ["en", "ja", "ko", "zh-CN", "zh-TW"] as const;
export type PollLanguage = (typeof pollLanguages)[number];
export type PollTexts = { readonly en: string } & { readonly [L in PollLanguage]?: string };

export type PollOption = {
  readonly id: string;
  readonly text: PollTexts;
  readonly votes: number;
};
export type Poll = {
  readonly id: string;
  readonly title: PollTexts;
  /** ISO times. */
  readonly opensAt: string;
  readonly closesAt: string;
  readonly options: readonly PollOption[];
};

/** Votes by option id. */
export type Votes = Readonly<Record<string, number>>;
export type MyVotes = {
  readonly id: string;
  /** How many votes the visitor's level gives them in this poll. */
  readonly allowance: number;
  readonly votes: Votes;
};

const textsOf = (value: unknown): PollTexts | null => {
  const root = obj(value);
  if (typeof root?.en !== "string") return null;
  const entries = pollLanguages.flatMap((language) =>
    typeof root[language] === "string" ? [[language, root[language]]] : []
  );
  return Object.fromEntries(entries) as PollTexts;
};

const isTime = (value: unknown): value is string =>
  typeof value === "string" && Number.isFinite(Date.parse(value));

/** One poll, or null when the answer is not one. */
export const pollOf = (value: unknown): Poll | null => {
  const root = obj(value);
  const title = textsOf(root?.title);
  if (typeof root?.id !== "string" || !title) return null;
  const { id, opensAt, closesAt } = root;
  if (!isTime(opensAt) || !isTime(closesAt)) return null;
  const options = objs(root.options).flatMap((each) => {
    const text = textsOf(each.text);
    return typeof each.id === "string" && text
      ? [{ id: each.id, text, votes: typeof each.votes === "number" ? each.votes : 0 }]
      : [];
  });
  return { id, title, opensAt, closesAt, options };
};

/** sekai-api's polls, or null when the answer is not a list of them. */
export const pollsOf = (value: unknown): Poll[] | null => {
  const root = obj(value);
  return Array.isArray(root?.polls)
    ? root.polls.map(pollOf).filter((poll): poll is Poll => poll !== null)
    : null;
};

const votesOf = (value: unknown): Votes =>
  Object.fromEntries(
    Object.entries(obj(value) ?? {}).filter(
      (entry): entry is [string, number] => typeof entry[1] === "number" && entry[1] > 0
    )
  );

export const myVotesOf = (value: unknown): MyVotes | null => {
  const root = obj(value);
  return typeof root?.id === "string" && typeof root.allowance === "number"
    ? { id: root.id, allowance: root.allowance, votes: votesOf(root.votes) }
    : null;
};

/** The visitor's votes by poll id, or null when the answer is not a list of them. */
export const allMyVotesOf = (value: unknown): ReadonlyMap<string, MyVotes> | null => {
  const root = obj(value);
  if (!Array.isArray(root?.polls)) return null;
  return new Map(
    root.polls.flatMap((each) => {
      const mine = myVotesOf(each);
      return mine ? [[mine.id, mine] as const] : [];
    })
  );
};

/** A poll's text in the page's language, else in English. */
export const pollText = (texts: PollTexts, uiLocale: string): string => {
  const language = repoLocaleByUiLocale[uiLocale as SupportedUiLocale] as PollLanguage | undefined;
  return (language && texts[language]) || texts.en;
};

export const totalOf = (votes: Votes): number =>
  Object.values(votes).reduce((sum, each) => sum + each, 0);

export const sameVotes = (a: Votes, b: Votes): boolean =>
  [...new Set([...Object.keys(a), ...Object.keys(b)])].every((id) => (a[id] ?? 0) === (b[id] ?? 0));

/** `votes` with an option set to `count`. */
export const withVotes = (votes: Votes, id: string, count: number): Votes =>
  votesOf({ ...votes, [id]: count });

/** A poll's counts after the visitor's votes went from `before` to `after`. */
export const recounted = (poll: Poll, before: Votes, after: Votes): Poll => ({
  ...poll,
  options: poll.options.map((option) => ({
    ...option,
    votes: Math.max(0, option.votes + (after[option.id] ?? 0) - (before[option.id] ?? 0))
  }))
});

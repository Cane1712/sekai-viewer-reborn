// The admin routes of Neo's server (`/api/account/admin/…`), which forwards them to sekai-api's
// `/admin` with the admin's token (DESIGN.md › Admin).
import { obj, objs } from "@platform/sekai-domain";
import { accountRequest, readAnswer } from "#lib/account/supporter-api.js";
import { supporter } from "#lib/account/supporter.svelte.js";
import { record } from "./record.svelte.js";
import { pollOf, pollsOf, type Poll, type PollTexts } from "#lib/polls/polls.js";
import { isSupporterLevel, type SupporterLevel } from "#lib/support/entitlements.js";
import { avatarUrl, sitesOf, type Supporter } from "#lib/supporters.js";

export const ticketStates = ["unused", "used", "ended", "revoked"] as const;
export type AdminTicket = {
  readonly id: string;
  readonly source: "kofi" | "afdian" | "manual";
  readonly level: SupporterLevel;
  readonly days: number;
  readonly state: (typeof ticketStates)[number];
  readonly createdAt: string;
  /** The end of its time once used, else the last day to use it. */
  readonly until: string;
  readonly sentAt: string | null;
  readonly hasCode: boolean;
  /** What the payer can be looked up by at the site, for a code that was not delivered. */
  readonly payer?: string | null;
};

/** A Ko-fi membership that runs. */
export type AdminMember = {
  readonly key: string;
  readonly level: SupporterLevel;
  readonly until: string;
};

/** A poll as an admin sends it: an option with an `id` is one it has already. */
export type PollInput = {
  readonly title: PollTexts;
  readonly opensAt: string;
  readonly closesAt: string;
  readonly options: readonly { readonly id?: string; readonly text: PollTexts }[];
};

export type Found = {
  readonly tickets: readonly AdminTicket[];
  readonly members: readonly AdminMember[];
};

/** Someone on the public supporters, or hidden from them. */
export type AdminSupporter = Omit<Supporter, "level"> & {
  readonly key: string;
  /** 0 for one-off support. */
  readonly level: 0 | SupporterLevel;
  /** Who hid them. */
  readonly hidden: "owner" | "self" | null;
};

/** One change an admin made. */
export type AdminAction = {
  readonly id: string;
  readonly at: string;
  readonly name: string | null;
  readonly action: string;
  readonly details: Readonly<Record<string, unknown>>;
};

const ticketsOf = (value: unknown): AdminTicket[] =>
  objs(value).filter(
    (each) =>
      typeof each.id === "string" &&
      isSupporterLevel(each.level) &&
      ticketStates.includes(each.state as AdminTicket["state"])
  ) as unknown as AdminTicket[];

const membersOf = (value: unknown): AdminMember[] =>
  objs(value).filter(
    (each) => typeof each.key === "string" && isSupporterLevel(each.level)
  ) as unknown as AdminMember[];

const supportersOf = (value: unknown): AdminSupporter[] | null =>
  Array.isArray(value)
    ? objs(value).flatMap(({ key, name, level, sites, avatar, hidden }) =>
        typeof key === "string" &&
        typeof name === "string" &&
        (level === 0 || isSupporterLevel(level))
          ? [
              {
                key,
                name,
                level,
                sites: sitesOf(sites),
                avatar: avatarUrl(avatar),
                hidden: hidden === "owner" || hidden === "self" ? hidden : null
              }
            ]
          : []
      )
    : null;

const send = accountRequest((...args) => globalThis.fetch(...args));

const ask = <T>(
  parse: (value: Record<string, unknown>) => T | null,
  path: string,
  method?: string,
  body?: Readonly<Record<string, unknown>>
): Promise<T> =>
  supporter.as(async (token) =>
    readAnswer(await send(token, `admin/${path}`, method, body), (value) => {
      const root = obj(value);
      return root ? parse(root) : null;
    })
  );
const change = (path: string, body: Readonly<Record<string, unknown>> = {}): Promise<void> =>
  supporter.as(async (token) => void (await send(token, `admin/${path}`, "POST", body)));
/** Also after a failure: only the answer may have been lost. */
const recorded = async <T>(request: Promise<T>): Promise<T> => {
  try {
    return await request;
  } finally {
    record.changes += 1;
  }
};
const codeOf = ({ code }: Record<string, unknown>): string | null =>
  typeof code === "string" && code ? code : null;

export const adminApi = {
  /** Tickets whose payer could not be sent the code. */
  undelivered: (): Promise<AdminTicket[]> =>
    ask((root) => ticketsOf(root.tickets), "tickets/undelivered"),
  /** Tickets and Ko-fi memberships by what a payer can name. */
  find: (query: string): Promise<Found> =>
    ask(
      (root) => ({ tickets: ticketsOf(root.tickets), members: membersOf(root.members) }),
      "support/find",
      "POST",
      { query }
    ),
  /** Makes a ticket by hand; answers its code. */
  issue: (ticket: { level: SupporterLevel; days: number; note: string }): Promise<string> =>
    recorded(ask(codeOf, "tickets", "POST", ticket)),
  newCode: (id: string): Promise<string> => recorded(ask(codeOf, `tickets/${id}/code`, "POST", {})),
  revoke: (id: string): Promise<void> => recorded(change(`tickets/${id}/revoke`)),
  /** Ends a Ko-fi membership, which Ko-fi never reports as refunded. */
  endMember: (key: string): Promise<void> => recorded(change("members/end", { key })),
  supporters: (): Promise<AdminSupporter[]> =>
    ask((root) => supportersOf(root.supporters), "supporters"),
  /** Takes someone off the public supporters, or puts them back. */
  hideSupporter: (key: string, hidden: boolean): Promise<void> =>
    recorded(change("supporters/hidden", { key, hidden })),
  polls: (): Promise<Poll[]> => ask(pollsOf, "polls"),
  /** Creates a poll, or replaces the one with `id`. */
  savePoll: (id: string | null, poll: PollInput): Promise<Poll> =>
    recorded(
      id === null ? ask(pollOf, "polls", "POST", poll) : ask(pollOf, `polls/${id}`, "PUT", poll)
    ),
  deletePoll: (id: string): Promise<void> =>
    recorded(
      supporter.as(async (token) => void (await send(token, `admin/polls/${id}`, "DELETE")))
    ),
  actions: (): Promise<AdminAction[]> =>
    ask(
      (root) =>
        objs(root.actions).map((each) => ({
          ...each,
          details: obj(each.details) ?? {}
        })) as unknown as AdminAction[],
      "actions"
    )
};

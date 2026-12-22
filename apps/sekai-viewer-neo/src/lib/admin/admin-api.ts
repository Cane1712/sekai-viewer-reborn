// The admin routes of Neo's server (`/api/account/admin/…`), which forwards them to sekai-api's
// `/admin` with the admin's token (DESIGN.md › Admin).
import { obj, objs } from "@platform/sekai-domain";
import { accountRequest, readAnswer } from "#lib/account/supporter-api.js";
import { supporter } from "#lib/account/supporter.svelte.js";
import { isSupporterLevel, type SupporterLevel } from "#lib/support/entitlements.js";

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

export type Found = {
  readonly tickets: readonly AdminTicket[];
  readonly members: readonly AdminMember[];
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
    ask(codeOf, "tickets", "POST", ticket),
  newCode: (id: string): Promise<string> => ask(codeOf, `tickets/${id}/code`, "POST", {}),
  revoke: (id: string): Promise<void> => change(`tickets/${id}/revoke`),
  /** Ends a Ko-fi membership, which Ko-fi never reports as refunded. */
  endMember: (key: string): Promise<void> => change("members/end", { key }),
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

// The supporter routes of Neo's server (`/api/account/entitlements`, `/api/account/links`,
// `/api/account/tickets`, `/api/account/supporter-list`), which forwards them to sekai-api with the visitor's token.
import { obj } from "@platform/sekai-domain";
import {
  entitlementsOf,
  linksOf,
  ticketsOf,
  type Entitlements,
  type LinkProvider,
  type SupporterLinks,
  type SupporterTicket
} from "#lib/support/entitlements.js";

const TIMEOUT_MS = 20_000;

/** A request sekai-api refused or that failed; `code` is sekai-api's, or null. */
export class SupporterError extends Error {
  constructor(readonly code: string | null) {
    super(`supporter request failed: ${code ?? "no answer"}`);
  }
}

export type CodeSite = Exclude<LinkProvider, "patreon">;

/** Asks a route of Neo's server under `/api/account` with the visitor's token. */
export const accountRequest =
  (fetch: typeof globalThis.fetch) =>
  async (
    token: string,
    path: string,
    method = "GET",
    body?: Readonly<Record<string, unknown>>
  ): Promise<unknown> => {
    let response: Response;
    let answer: unknown;
    try {
      response = await fetch(`/api/account/${path}`, {
        method,
        headers: {
          authorization: `Bearer ${token}`,
          ...(body ? { "content-type": "application/json" } : {})
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(TIMEOUT_MS)
      });
      const text = await response.text();
      answer = text ? JSON.parse(text) : null;
    } catch {
      throw new SupporterError(null);
    }
    if (response.ok) return answer;
    const code = obj(answer)?.code;
    throw new SupporterError(typeof code === "string" ? code : null);
  };
/** The answer read by `parse`; one it cannot read is a failure. */
export const readAnswer = <T>(answer: unknown, parse: (value: unknown) => T | null): T => {
  const value = parse(answer);
  if (value === null) throw new SupporterError(null);
  return value;
};

export const supporterApi = (fetch: typeof globalThis.fetch) => {
  const send = accountRequest(fetch);
  const read = readAnswer;
  return {
    entitlements: async (token: string): Promise<Entitlements> =>
      read(await send(token, "entitlements"), entitlementsOf),
    links: async (token: string): Promise<SupporterLinks> =>
      read(await send(token, "links"), linksOf),
    /** Where Patreon asks the visitor to agree. */
    startPatreon: async (token: string, redirectUri: string): Promise<string> =>
      read(await send(token, "links/patreon/start", "POST", { redirectUri }), (value) => {
        const url = obj(value)?.url;
        return typeof url === "string" && url.startsWith("https://www.patreon.com/") ? url : null;
      }),
    finishPatreon: async (
      token: string,
      answer: { code: string; state: string; redirectUri: string }
    ): Promise<Entitlements> =>
      read(await send(token, "links/patreon", "POST", answer), entitlementsOf),
    /** Asks for a code; the answer never tells whether the supporter exists. */
    sendCode: async (
      token: string,
      provider: CodeSite,
      input: string,
      language: string
    ): Promise<void> => {
      const field = provider === "kofi" ? "email" : "orderNumber";
      await send(token, `links/${provider}/start`, "POST", { [field]: input, language });
    },
    finishCode: async (token: string, provider: CodeSite, code: string): Promise<Entitlements> =>
      read(await send(token, `links/${provider}`, "POST", { code }), entitlementsOf),
    unlink: async (token: string, provider: LinkProvider): Promise<void> => {
      await send(token, `links/${provider}`, "DELETE");
    },
    /** Takes the visitor off the public supporters or puts them back; answers whether they are off. */
    setHidden: async (token: string, hidden: boolean): Promise<boolean> =>
      read(await send(token, "supporter-list", "PUT", { hidden }), (value) => {
        const now = obj(value)?.hidden;
        return typeof now === "boolean" ? now : null;
      }),
    tickets: async (token: string): Promise<SupporterTicket[]> =>
      read(await send(token, "tickets"), ticketsOf),
    /** Uses a ticket for the visitor. */
    useTicket: async (token: string, id: string): Promise<Entitlements> =>
      read(await send(token, `tickets/${id}/use`, "POST", {}), entitlementsOf),
    /** A new code for a ticket; the one before stops working. */
    ticketCode: async (token: string, id: string): Promise<string> =>
      read(await send(token, `tickets/${id}/code`, "POST", {}), (value) => {
        const code = obj(value)?.code;
        return typeof code === "string" && code ? code : null;
      }),
    redeem: async (token: string, code: string): Promise<Entitlements> =>
      read(await send(token, "tickets/redeem", "POST", { code }), entitlementsOf)
  };
};

export type SupporterApi = ReturnType<typeof supporterApi>;

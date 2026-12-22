// Who is signed in (DESIGN.md › Account): Keycloak tokens for this browser. The access token
// stays in memory; the refresh token, the ID token and the name are kept in localStorage
// (`neo_auth`) so the visitor stays signed in across tabs and visits until the Keycloak session
// ends. A sign-in in progress keeps its PKCE verifier, state and nonce in sessionStorage
// (`neo_auth_pending`). Framework-free; `account.svelte.ts` makes it reactive.
import {
  authorizeUrl,
  callbackOf,
  claimsOf,
  codeGrant,
  logoutUrl,
  pkceChallenge,
  profileOf,
  randomToken,
  refreshGrant,
  returnUri,
  tokenEndpoint,
  tokensOf,
  type OidcConfig,
  type Profile,
  type Tokens
} from "./oidc.js";

export const AUTH_STORAGE_KEY = "neo_auth";
export const PENDING_STORAGE_KEY = "neo_auth_pending";
/** The URL Keycloak came back to, its answer in the fragment (written by `src/app.html`). */
export const ANSWER_STORAGE_KEY = "neo_auth_answer";

/** An access token this close to its end is refreshed before use. */
const EARLY_REFRESH_MS = 30_000;
const TIMEOUT_MS = 20_000;

type Stored = {
  readonly refreshToken: string;
  readonly refreshExpiresAt: number | null;
  readonly idToken: string;
  readonly profile: Profile;
  /** Random, new with every sign-in and kept by its refreshes. */
  readonly signInId: string;
};

type Pending = { readonly state: string; readonly nonce: string; readonly verifier: string };

export type SessionDeps = {
  readonly config: OidcConfig;
  readonly local: Pick<Storage, "getItem" | "setItem" | "removeItem"> | null;
  readonly session: Pick<Storage, "getItem" | "setItem" | "removeItem"> | null;
  readonly fetch: typeof globalThis.fetch;
  readonly now: () => number;
  /** Sends the browser to another page (Keycloak's). */
  readonly go: (url: string) => void;
};

/** What happened to a sign-in answer found in the URL. */
export type CallbackResult = "none" | "signedIn" | "failed";

const read = <T>(
  storage: SessionDeps["local"],
  key: string,
  parse: (raw: string) => T = JSON.parse
): T | null => {
  try {
    const raw = storage?.getItem(key);
    return raw ? parse(raw) : null;
  } catch {
    return null;
  }
};

const write = (storage: SessionDeps["local"], key: string, value: unknown): void => {
  try {
    if (value === null) storage?.removeItem(key);
    else storage?.setItem(key, JSON.stringify(value));
  } catch {
    // Storage blocked or full: the sign-in lasts this page.
  }
};

const isStored = (value: unknown): value is Stored => {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  const profile = record.profile as Record<string, unknown> | null | undefined;
  return (
    typeof record.refreshToken === "string" &&
    typeof record.idToken === "string" &&
    typeof record.signInId === "string" &&
    (record.refreshExpiresAt === null || typeof record.refreshExpiresAt === "number") &&
    typeof profile?.sub === "string" &&
    typeof profile.name === "string"
  );
};

export class Session {
  readonly #deps: SessionDeps;
  #access: { token: string; expiresAt: number; signInId: string } | null = null;
  #refreshing: Promise<string | null> | null = null;

  constructor(deps: SessionDeps) {
    this.#deps = deps;
  }

  /** The stored sign-in, or null (none, malformed, or its refresh token has run out). */
  #stored(): Stored | null {
    const stored = read<unknown>(this.#deps.local, AUTH_STORAGE_KEY);
    if (!isStored(stored)) return null;
    if (stored.refreshExpiresAt !== null && stored.refreshExpiresAt <= this.#deps.now()) {
      return null;
    }
    return stored;
  }

  /** Who is signed in on this browser, or null. */
  profile(): Profile | null {
    return this.#stored()?.profile ?? null;
  }

  /** Names the sign-in on this browser, or null: signing out and in again makes another one. */
  signInId(): string | null {
    return this.#stored()?.signInId ?? null;
  }

  #save(tokens: Tokens, profile: Profile, signInId: string): void {
    this.#access = { token: tokens.accessToken, expiresAt: tokens.accessExpiresAt, signInId };
    write(this.#deps.local, AUTH_STORAGE_KEY, {
      refreshToken: tokens.refreshToken,
      refreshExpiresAt: tokens.refreshExpiresAt,
      idToken: tokens.idToken,
      profile,
      signInId
    } satisfies Stored);
  }

  /** Starts a sign-in: off to Keycloak in Neo's language, back to `href` (the page in view). */
  async signIn(href: string, locale: string): Promise<void> {
    const pending: Pending = {
      state: randomToken(),
      nonce: randomToken(),
      verifier: randomToken(48)
    };
    write(this.#deps.session, PENDING_STORAGE_KEY, pending);
    this.#deps.go(
      authorizeUrl(this.#deps.config, {
        redirectUri: returnUri(href),
        state: pending.state,
        nonce: pending.nonce,
        challenge: await pkceChallenge(pending.verifier),
        locale
      })
    );
  }

  /**
   * Finishes a sign-in Keycloak has answered. "none" when there is no answer for a sign-in this
   * tab started.
   */
  async completeSignIn(): Promise<CallbackResult> {
    const href = read<string>(this.#deps.session, ANSWER_STORAGE_KEY, String);
    write(this.#deps.session, ANSWER_STORAGE_KEY, null);
    const callback = href === null ? null : callbackOf(new URL(href).hash);
    const pending = read<Pending>(this.#deps.session, PENDING_STORAGE_KEY);
    if (href === null || !callback || !pending || callback.state !== pending.state) return "none";
    write(this.#deps.session, PENDING_STORAGE_KEY, null);
    if (callback.kind === "error") return "failed";
    try {
      const response = await this.#deps.fetch(tokenEndpoint(this.#deps.config), {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: codeGrant(this.#deps.config, callback.code, pending.verifier, returnUri(href)),
        signal: AbortSignal.timeout(TIMEOUT_MS)
      });
      if (!response.ok) return "failed";
      const tokens = tokensOf(await response.json(), this.#deps.now());
      if (!tokens || claimsOf(tokens.idToken)?.nonce !== pending.nonce) return "failed";
      const profile = profileOf(tokens.idToken);
      if (!profile) return "failed";
      this.#save(tokens, profile, randomToken());
      return "signedIn";
    } catch {
      return "failed";
    }
  }

  /**
   * A current access token, refreshed when needed; null when signed out or when Keycloak no
   * longer accepts the refresh token (the sign-in is then forgotten). A network failure throws,
   * leaving the sign-in in place.
   */
  async accessToken(): Promise<string | null> {
    const access = this.#access;
    // Another tab may have signed out, or in as someone else, since this token was fetched.
    const usable = access?.signInId === this.signInId();
    if (access && usable && access.expiresAt - EARLY_REFRESH_MS > this.#deps.now()) {
      return access.token;
    }
    this.#refreshing ??= this.#refresh().finally(() => {
      this.#refreshing = null;
    });
    return this.#refreshing;
  }

  async #refresh(): Promise<string | null> {
    const stored = this.#stored();
    if (!stored) {
      this.forget();
      return null;
    }
    const response = await this.#deps.fetch(tokenEndpoint(this.#deps.config), {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: refreshGrant(this.#deps.config, stored.refreshToken),
      signal: AbortSignal.timeout(TIMEOUT_MS)
    });
    const answer: unknown = response.ok ? await response.json() : null;
    const current = this.signInId();
    if (current === null) return null;
    if (current !== stored.signInId) throw new Error("another sign-in took over");
    if (response.status === 400 || response.status === 401) {
      this.forget();
      return null;
    }
    if (!response.ok) throw new Error(`token refresh failed: ${response.status}`);
    const tokens = tokensOf(answer, this.#deps.now(), stored.idToken);
    if (!tokens) throw new Error("token refresh answer incomplete");
    this.#save(tokens, profileOf(tokens.idToken) ?? stored.profile, stored.signInId);
    return tokens.accessToken;
  }

  /** Forgets the sign-in on this browser only (Keycloak's session stays). */
  forget(): void {
    this.#access = null;
    write(this.#deps.local, AUTH_STORAGE_KEY, null);
  }

  /** Signs out here and ends the Keycloak session, coming back to `href`. */
  signOut(href: string): void {
    const idToken = this.#stored()?.idToken;
    this.forget();
    if (idToken) this.#deps.go(logoutUrl(this.#deps.config, idToken, returnUri(href)));
  }
}

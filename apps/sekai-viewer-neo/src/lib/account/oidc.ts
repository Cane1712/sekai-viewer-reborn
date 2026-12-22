// Keycloak sign-in for Neo (DESIGN.md › Account): the Authorization Code flow with PKCE (S256),
// run entirely in the browser against a public client. Keycloak sends the code back in the URL
// fragment (`response_mode=fragment`) to the page the visitor left, so no request with it ever
// reaches Neo's server or the edge cache. Pure helpers; the reactive session is session.svelte.ts.

export type OidcConfig = { readonly issuer: string; readonly clientId: string };

/** The deployment's Keycloak realm and client, or null when either is unset (sign-in hidden). */
export const oidcConfig = (
  issuer: string | undefined,
  clientId: string | undefined
): OidcConfig | null => {
  let base = (issuer ?? "").trim();
  while (base.endsWith("/")) base = base.slice(0, -1);
  const client = (clientId ?? "").trim();
  return base && client ? { issuer: base, clientId: client } : null;
};

const endpoint = (config: OidcConfig, name: "auth" | "token" | "logout"): string =>
  `${config.issuer}/protocol/openid-connect/${name}`;

export const tokenEndpoint = (config: OidcConfig): string => endpoint(config, "token");

/** Bytes as base64url without padding. */
export const base64Url = (bytes: Uint8Array): string => {
  let binary = "";
  for (const byte of bytes) binary += String.fromCodePoint(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
};

/** A random, URL-safe string of `bytes` random bytes (state, nonce, PKCE verifier). */
export const randomToken = (bytes = 32): string =>
  base64Url(crypto.getRandomValues(new Uint8Array(bytes)));

/** The PKCE S256 challenge of a verifier. */
export const pkceChallenge = async (verifier: string): Promise<string> =>
  base64Url(
    new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)))
  );

/** The page a sign-in returns to: the current URL without its fragment. */
export const returnUri = (href: string): string => {
  const url = new URL(href);
  url.hash = "";
  return url.href;
};

export type AuthorizeRequest = {
  readonly redirectUri: string;
  readonly state: string;
  readonly nonce: string;
  readonly challenge: string;
  /** Neo's language, for Keycloak's own pages. */
  readonly locale: string;
};

/** Keycloak's sign-in page for this request (its own page also offers to register). */
export const authorizeUrl = (config: OidcConfig, request: AuthorizeRequest): string => {
  const params = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: request.redirectUri,
    response_type: "code",
    response_mode: "fragment",
    scope: "openid",
    state: request.state,
    nonce: request.nonce,
    code_challenge: request.challenge,
    code_challenge_method: "S256",
    ui_locales: request.locale
  });
  return `${endpoint(config, "auth")}?${params.toString()}`;
};

/** Ends the Keycloak session, then comes back to `redirectUri`. */
export const logoutUrl = (config: OidcConfig, idToken: string, redirectUri: string): string => {
  const params = new URLSearchParams({
    client_id: config.clientId,
    post_logout_redirect_uri: redirectUri,
    id_token_hint: idToken
  });
  return `${endpoint(config, "logout")}?${params.toString()}`;
};

/** Keycloak's page where the visitor adds and removes passkeys; it links back to `backTo`. */
export const passkeysUrl = (config: OidcConfig, backTo: string): string => {
  const params = new URLSearchParams({ referrer: config.clientId, referrer_uri: backTo });
  return `${config.issuer}/account/account-security/signing-in?${params.toString()}`;
};

export type Callback =
  | { readonly kind: "code"; readonly state: string; readonly code: string }
  | { readonly kind: "error"; readonly state: string; readonly error: string };

/** A sign-in answer in a URL fragment (`#state=…&code=…` or `#error=…&state=…`), or null. */
export const callbackOf = (hash: string): Callback | null => {
  const params = new URLSearchParams(hash.startsWith("#") ? hash.slice(1) : hash);
  const state = params.get("state");
  if (!state) return null;
  const code = params.get("code");
  if (code) return { kind: "code", state, code };
  const error = params.get("error");
  return error ? { kind: "error", state, error } : null;
};

/** The form body that trades a code for tokens. */
export const codeGrant = (
  config: OidcConfig,
  code: string,
  verifier: string,
  redirectUri: string
): URLSearchParams =>
  new URLSearchParams({
    grant_type: "authorization_code",
    client_id: config.clientId,
    code,
    code_verifier: verifier,
    redirect_uri: redirectUri
  });

/** The form body that trades a refresh token for new tokens. */
export const refreshGrant = (config: OidcConfig, refreshToken: string): URLSearchParams =>
  new URLSearchParams({
    grant_type: "refresh_token",
    client_id: config.clientId,
    refresh_token: refreshToken
  });

/** A JWT's payload, read without checking its signature (only for what the page shows). */
export const claimsOf = (jwt: string): Record<string, unknown> | null => {
  const part = jwt.split(".")[1];
  if (!part) return null;
  try {
    const base64 = part.replaceAll("-", "+").replaceAll("_", "/");
    const bytes = Uint8Array.from(atob(base64), (char) => char.codePointAt(0) ?? 0);
    const claims: unknown = JSON.parse(new TextDecoder().decode(bytes));
    return typeof claims === "object" && claims !== null && !Array.isArray(claims)
      ? (claims as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
};

/** The Keycloak realm role that opens /admin; sekai-api's `OIDC_ADMIN_ROLE`. */
const ADMIN_ROLE = "neo-admin";

/** Whether an access token names an admin: only for what the page shows, sekai-api checks it. */
export const isAdminToken = (accessToken: string): boolean => {
  const access = claimsOf(accessToken)?.realm_access as { roles?: unknown } | null | undefined;
  return Array.isArray(access?.roles) && access.roles.includes(ADMIN_ROLE);
};

export type Tokens = {
  readonly accessToken: string;
  /** Epoch ms. */
  readonly accessExpiresAt: number;
  readonly refreshToken: string;
  /** Epoch ms; null when Keycloak gives no end (an offline session). */
  readonly refreshExpiresAt: number | null;
  readonly idToken: string;
};

const positive = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;

/**
 * The token endpoint's answer, or null when it is not a complete one. A refresh answer may leave
 * out the ID token: `idToken` keeps the one from before.
 */
export const tokensOf = (body: unknown, now: number, idToken = ""): Tokens | null => {
  if (typeof body !== "object" || body === null) return null;
  const record = body as Record<string, unknown>;
  const access = record.access_token;
  const refresh = record.refresh_token;
  const expires = positive(record.expires_in);
  const id = typeof record.id_token === "string" ? record.id_token : idToken;
  if (typeof access !== "string" || typeof refresh !== "string" || expires === null || !id) {
    return null;
  }
  const refreshExpires = positive(record.refresh_expires_in);
  return {
    accessToken: access,
    accessExpiresAt: now + expires * 1000,
    refreshToken: refresh,
    refreshExpiresAt: refreshExpires === null ? null : now + refreshExpires * 1000,
    idToken: id
  };
};

export type Profile = { readonly sub: string; readonly name: string };

/** Who signed in, from the ID token: the user name, else the name or the email. */
export const profileOf = (idToken: string): Profile | null => {
  const claims = claimsOf(idToken);
  const sub = claims?.sub;
  if (typeof sub !== "string" || !sub) return null;
  const name = [claims?.preferred_username, claims?.name, claims?.email].find(
    (value): value is string => typeof value === "string" && value.trim() !== ""
  );
  return { sub, name: name ?? sub };
};

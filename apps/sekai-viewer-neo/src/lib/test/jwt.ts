import { base64Url } from "#lib/account/oidc.js";

/** An unsigned JWT with `claims` (the page never checks signatures). */
export const jwt = (claims: Record<string, unknown>): string =>
  `e30.${base64Url(new TextEncoder().encode(JSON.stringify(claims)))}.sig`;

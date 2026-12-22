import { describe, expect, it } from "vitest";
import {
  authorizeUrl,
  base64Url,
  callbackOf,
  claimsOf,
  codeGrant,
  logoutUrl,
  oidcConfig,
  passkeysUrl,
  pkceChallenge,
  profileOf,
  randomToken,
  refreshGrant,
  returnUri,
  tokenEndpoint,
  tokensOf
} from "./oidc.js";
import { jwt } from "#lib/test/jwt.js";

const config = { issuer: "https://auth.test/realms/r", clientId: "neo" };

describe("oidcConfig", () => {
  it("needs both values and trims the issuer's trailing slashes", () => {
    expect(oidcConfig(" https://auth.test/realms/r// ", " neo ")).toEqual(config);
    expect(oidcConfig("https://auth.test/realms/r", "")).toBeNull();
    expect(oidcConfig(undefined, "neo")).toBeNull();
  });
});

describe("PKCE", () => {
  it("encodes base64url without padding", () => {
    expect(base64Url(new Uint8Array([251, 255, 191]))).toBe("-_-_");
    expect(base64Url(new Uint8Array([1]))).toBe("AQ");
  });

  it("makes URL-safe random tokens of the asked size", () => {
    const token = randomToken(48);
    expect(token).toMatch(/^[\w-]{64}$/);
    expect(randomToken()).not.toBe(randomToken());
  });

  it("derives the RFC 7636 S256 challenge", async () => {
    expect(await pkceChallenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")).toBe(
      "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM"
    );
  });
});

describe("URLs", () => {
  it("returns to the page without its fragment", () => {
    expect(returnUri("https://neo.test/me?region=en#x")).toBe("https://neo.test/me?region=en");
  });

  it("asks Keycloak for a code in the fragment with PKCE", () => {
    const url = new URL(
      authorizeUrl(config, {
        redirectUri: "https://neo.test/me",
        state: "s",
        nonce: "n",
        challenge: "c",
        locale: "ja-JP"
      })
    );
    expect(url.origin + url.pathname).toBe(
      "https://auth.test/realms/r/protocol/openid-connect/auth"
    );
    expect(Object.fromEntries(url.searchParams)).toEqual({
      client_id: "neo",
      redirect_uri: "https://neo.test/me",
      response_type: "code",
      response_mode: "fragment",
      scope: "openid",
      state: "s",
      nonce: "n",
      code_challenge: "c",
      code_challenge_method: "S256",
      ui_locales: "ja-JP"
    });
  });

  it("ends the session with the ID token and comes back", () => {
    const url = new URL(logoutUrl(config, "id", "https://neo.test/"));
    expect(url.pathname).toBe("/realms/r/protocol/openid-connect/logout");
    expect(url.searchParams.get("id_token_hint")).toBe("id");
    expect(url.searchParams.get("post_logout_redirect_uri")).toBe("https://neo.test/");
    expect(url.searchParams.get("client_id")).toBe("neo");
  });

  it("opens Keycloak's passkey page with a way back to the page", () => {
    const url = new URL(passkeysUrl(config, "https://neo.test/songs?layer=settings"));
    expect(url.pathname).toBe("/realms/r/account/account-security/signing-in");
    expect(url.searchParams.get("referrer")).toBe("neo");
    expect(url.searchParams.get("referrer_uri")).toBe("https://neo.test/songs?layer=settings");
  });

  it("names the token endpoint", () => {
    expect(tokenEndpoint(config)).toBe("https://auth.test/realms/r/protocol/openid-connect/token");
  });
});

describe("callbackOf", () => {
  it("reads a code or an error with its state", () => {
    expect(callbackOf("#state=s&session_state=x&code=c")).toEqual({
      kind: "code",
      state: "s",
      code: "c"
    });
    expect(callbackOf("error=access_denied&state=s")).toEqual({
      kind: "error",
      state: "s",
      error: "access_denied"
    });
  });

  it("ignores fragments that are not an answer", () => {
    expect(callbackOf("")).toBeNull();
    expect(callbackOf("#settings")).toBeNull();
    expect(callbackOf("#code=c")).toBeNull();
    expect(callbackOf("#state=s")).toBeNull();
  });
});

describe("grants", () => {
  it("trades a code with its verifier", () => {
    expect(Object.fromEntries(codeGrant(config, "c", "v", "https://neo.test/"))).toEqual({
      grant_type: "authorization_code",
      client_id: "neo",
      code: "c",
      code_verifier: "v",
      redirect_uri: "https://neo.test/"
    });
  });

  it("trades a refresh token", () => {
    expect(Object.fromEntries(refreshGrant(config, "r"))).toEqual({
      grant_type: "refresh_token",
      client_id: "neo",
      refresh_token: "r"
    });
  });
});

describe("tokensOf", () => {
  const body = {
    access_token: "a",
    expires_in: 300,
    refresh_token: "r",
    refresh_expires_in: 1800,
    id_token: "i"
  };

  it("dates the tokens from now", () => {
    expect(tokensOf(body, 1000)).toEqual({
      accessToken: "a",
      accessExpiresAt: 301_000,
      refreshToken: "r",
      refreshExpiresAt: 1_801_000,
      idToken: "i"
    });
  });

  it("keeps the earlier ID token and allows a refresh token without an end", () => {
    const tokens = tokensOf({ ...body, id_token: undefined, refresh_expires_in: 0 }, 0, "old");
    expect(tokens?.idToken).toBe("old");
    expect(tokens?.refreshExpiresAt).toBeNull();
  });

  it("refuses incomplete answers", () => {
    expect(tokensOf(null, 0)).toBeNull();
    expect(tokensOf({ ...body, access_token: 1 }, 0)).toBeNull();
    expect(tokensOf({ ...body, expires_in: -1 }, 0)).toBeNull();
    expect(tokensOf({ ...body, id_token: undefined }, 0)).toBeNull();
  });
});

describe("claims and profile", () => {
  it("reads a JWT's payload, unicode included", () => {
    expect(claimsOf(jwt({ sub: "u", name: "ミク" }))).toEqual({ sub: "u", name: "ミク" });
  });

  it("gives null for what is not a JWT payload object", () => {
    expect(claimsOf("nodots")).toBeNull();
    expect(claimsOf("a.!!!.b")).toBeNull();
    expect(claimsOf(`a.${base64Url(new TextEncoder().encode("[1]"))}.b`)).toBeNull();
  });

  it("names the visitor by user name, then name, then email, then subject", () => {
    expect(profileOf(jwt({ sub: "u", preferred_username: "miku", name: "M" }))).toEqual({
      sub: "u",
      name: "miku"
    });
    expect(profileOf(jwt({ sub: "u", preferred_username: " ", email: "m@x" }))?.name).toBe("m@x");
    expect(profileOf(jwt({ sub: "u" }))?.name).toBe("u");
    expect(profileOf(jwt({ name: "no subject" }))).toBeNull();
  });
});

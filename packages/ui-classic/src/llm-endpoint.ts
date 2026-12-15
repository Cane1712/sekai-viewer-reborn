// Where the visitor's own LLM API key may be sent. A URL that is not absolute (`api.openai.com/v1`,
// `/v1`) resolves against the current page, which would hand the key to the server of this site,
// so only an absolute http(s) URL on another origin qualifies. The URL parser forgives more than
// that: it reads `https:/host`, `https:host` and backslashes as if `//` had been written, and drops
// whitespace, while a browser fetching the same string may resolve it as a path on this site. So
// the written form must already be plain `scheme://host...`, and the caller must send the parsed
// URL this returns rather than the string it was given. A URL with a user name or password is
// refused too: `fetch` rejects it, and the credentials would otherwise sit in a saved setting.

// eslint-disable-next-line no-control-regex
const unsafeCharacter = /[\s\x00-\x1F\x7F\\]/;
const writtenAuthority = /^https?:\/\/[^/?#]/i;

/** The canonical URL a request carrying the API key may go to, or null when `url` is not allowed. */
export const resolveApiKeyUrl = (
  url: string,
  pageOrigin: string | undefined = globalThis.location?.origin
): string | null => {
  if (unsafeCharacter.test(url) || !writtenAuthority.test(url)) return null;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
  if (parsed.username !== "" || parsed.password !== "") return null;
  return parsed.origin === pageOrigin ? null : parsed.href;
};

/** Whether a typed endpoint setting is usable: empty (the provider's default) or allowed. */
export const isApiKeyEndpointSettingValid = (
  endpoint: string,
  pageOrigin: string | undefined = globalThis.location?.origin
): boolean => endpoint.trim() === "" || resolveApiKeyUrl(endpoint.trim(), pageOrigin) !== null;

/**
 * Hotlink protection by `Referer`, with the asset host's policy: a request without a `Referer`
 * is allowed, one from an allowed host is allowed, and anything else (another host, a value
 * that is not an http(s) URL) is refused. An empty list turns the check off.
 */

const HOST_LABEL = "[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?";
const ALLOWED_HOST_PATTERN = new RegExp(`^\\.?${HOST_LABEL}(?:\\.${HOST_LABEL})*$`);

/**
 * Reads an allow list: host names separated by commas or white space, each an exact host
 * (`example.org`) or a leading-dot suffix (`.example.org`) that allows its subdomains (not the
 * bare `example.org`). Throws on an entry that is not a lower-case host name.
 */
export const parseRefererAllowlist = (value: string | undefined): readonly string[] => {
  const entries = (value ?? "").split(/[\s,]+/).filter((entry) => entry.length > 0);
  for (const entry of entries) {
    if (!ALLOWED_HOST_PATTERN.test(entry)) {
      throw new Error("Each entry must be a lower-case host name, optionally with a leading dot.");
    }
  }
  return entries;
};

const getRefererHost = (referer: string): string | null => {
  try {
    const url = new URL(referer);
    return url.protocol === "https:" || url.protocol === "http:" ? url.hostname : null;
  } catch {
    return null;
  }
};

export const isRefererAllowed = (referer: string | null, allowlist: readonly string[]): boolean => {
  if (allowlist.length === 0 || referer === null) return true;
  const host = getRefererHost(referer);
  if (host === null) return false;
  return allowlist.some((entry) =>
    entry.startsWith(".") ? host.endsWith(entry) && host.length > entry.length : host === entry
  );
};

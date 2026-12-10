/** Cloudflare Web Analytics beacon script; it sets no cookies and reports to Cloudflare only. */
export const CLOUDFLARE_BEACON_SRC = "https://static.cloudflareinsights.com/beacon.min.js";

const CLOUDFLARE_BEACON_ATTRIBUTE = "data-cf-beacon";
const SITE_TOKEN_PATTERN = /^[0-9a-f]{32}$/;

/** Returns the site token when it has the shape Cloudflare issues (32 hex digits), else `null`. */
export const normalizeWebAnalyticsToken = (input: string | null | undefined): string | null => {
  const token = input?.trim().toLowerCase() ?? "";
  return SITE_TOKEN_PATTERN.test(token) ? token : null;
};

/**
 * `defineEnvVars` schema for `PUBLIC_CF_WEB_ANALYTICS_TOKEN`: unset or blank stays `""` (no
 * analytics); a set value must be a Cloudflare Web Analytics site token, so a typo fails at
 * startup instead of silently reporting nothing.
 */
export const envWebAnalyticsToken = (input: string | undefined): string => {
  if (input === undefined || input.trim().length === 0) return "";
  const token = normalizeWebAnalyticsToken(input);
  if (token === null) {
    throw new Error("Value must be a Cloudflare Web Analytics site token (32 hex digits).");
  }
  return token;
};

/**
 * Loads the Cloudflare Web Analytics beacon once per page. Without a valid token nothing is
 * added, so local, test, and unconfigured deployments report nothing. The beacon follows History
 * API navigation on its own, so client-side route changes count as page views.
 *
 * @returns whether the beacon script is present after the call
 */
export const loadCloudflareWebAnalytics = (
  token: string | null | undefined,
  target: Document = document
): boolean => {
  const siteToken = normalizeWebAnalyticsToken(token);
  if (siteToken === null) return false;
  if (target.querySelector(`script[${CLOUDFLARE_BEACON_ATTRIBUTE}]`) !== null) return true;

  const script = target.createElement("script");
  // Same shape as the snippet Cloudflare issues for manual setup.
  script.type = "module";
  script.src = CLOUDFLARE_BEACON_SRC;
  script.setAttribute(CLOUDFLARE_BEACON_ATTRIBUTE, JSON.stringify({ token: siteToken }));
  target.head.append(script);
  return true;
};

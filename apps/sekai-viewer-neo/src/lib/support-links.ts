// The donation links of `/support`, from PUBLIC_PATREON_URL and PUBLIC_KOFI_URL. Only a plain
// https link to the provider's own site is shown; anything else is left out.

const approved = (value: string | undefined, hosts: readonly string[]): string | null => {
  const candidate = value?.trim();
  if (!candidate) return null;
  try {
    const url = new URL(candidate);
    const plain = !url.username && !url.password && !url.port;
    return url.protocol === "https:" && plain && hosts.includes(url.hostname) ? url.href : null;
  } catch {
    return null;
  }
};

export const patreonUrl = (value: string | undefined): string | null =>
  approved(value, ["patreon.com", "www.patreon.com"]);

export const kofiUrl = (value: string | undefined): string | null =>
  approved(value, ["ko-fi.com", "www.ko-fi.com"]);

export type DonationSite = "Patreon" | "Ko-fi";

/** The donation links the deployment sets, in this order, each only when approved. */
export const donationLinks = (
  patreon: string | undefined,
  kofi: string | undefined
): { readonly site: DonationSite; readonly href: string }[] =>
  [
    { site: "Patreon" as const, href: patreonUrl(patreon) },
    { site: "Ko-fi" as const, href: kofiUrl(kofi) }
  ].filter((link): link is { site: DonationSite; href: string } => link.href !== null);

// The support band on Now (`SupportCard`): × hides it on this device for 30 days. The inline
// script in src/app.html reads the same key before first paint and sets
// `data-support-hidden` on <html>, so a hidden band never flashes.
export const SUPPORT_HIDDEN_KEY = "neo_support_hidden_until";
export const SUPPORT_HIDE_MS = 30 * 24 * 60 * 60 * 1000;

/** Whether the saved "hidden until" time (ms, as stored) is still ahead of `now`. */
export const supportBandHidden = (saved: string | null, now: number): boolean => {
  const until = Number(saved);
  return Number.isFinite(until) && until > now;
};

/** The "hidden until" time to save when × is pressed at `now`. */
export const supportHiddenUntil = (now: number): string => String(now + SUPPORT_HIDE_MS);

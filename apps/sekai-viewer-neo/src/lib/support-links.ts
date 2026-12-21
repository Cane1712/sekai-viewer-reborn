// The donation links of `/support`, from PUBLIC_PATREON_URL, PUBLIC_KOFI_URL and PUBLIC_AFDIAN_URL. Only a plain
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

export const afdianUrl = (value: string | undefined): string | null =>
  approved(value, [
    "afdian.com",
    "www.afdian.com",
    "afdian.net",
    "www.afdian.net",
    "ifdian.net",
    "www.ifdian.net"
  ]);

export type DonationSite = "Patreon" | "Ko-fi" | "afdian";

/**
 * The donation links the deployment sets, each only when approved: Patreon, Ko-fi, then 爱发电
 * (afdian), which comes first for visitors from mainland China (`chinaFirst`).
 */
export const donationLinks = (
  patreon: string | undefined,
  kofi: string | undefined,
  afdian?: string,
  chinaFirst = false
): { readonly site: DonationSite; readonly href: string }[] => {
  const links = [
    { site: "Patreon" as const, href: patreonUrl(patreon) },
    { site: "Ko-fi" as const, href: kofiUrl(kofi) },
    { site: "afdian" as const, href: afdianUrl(afdian) }
  ].filter((link): link is { site: DonationSite; href: string } => link.href !== null);
  return chinaFirst
    ? [
        ...links.filter((link) => link.site === "afdian"),
        ...links.filter((link) => link.site !== "afdian")
      ]
    : links;
};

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

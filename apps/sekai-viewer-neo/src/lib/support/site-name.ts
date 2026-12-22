import type { DonationSite } from "#lib/support-links.js";

/** A donation site's name; 爱发电 has its own in each language. */
export const siteName = (site: DonationSite, text: { t: (key: string) => string }): string =>
  site === "afdian" ? text.t("support.afdian") : site;

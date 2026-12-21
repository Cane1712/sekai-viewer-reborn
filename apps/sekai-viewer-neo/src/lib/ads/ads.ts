// Ads (DESIGN.md › Ads): manual AdSense units in three places, never Auto ads. Each place needs
// its own unit id; the publisher and the units come from PUBLIC_ADSENSE_* and anything that is
// not a plain id leaves the place empty. A visitor with the ad-free perk gets no box and no ad
// script: `neo_entitlements` (written once accounts can hold the perk, see the workspace
// docs/cross-repository/account-sync.md) is read before first paint by src/app.html, which
// sets `data-ad-free` on <html>.

export type AdPlace = "now" | "list" | "detail";

export type AdConfig = {
  readonly client: string;
  readonly slots: Partial<Record<AdPlace, string>>;
};

const CLIENT = /^ca-pub-\d{10,20}$/;
const SLOT = /^\d{6,12}$/;

/** The AdSense set-up, or null when the publisher is missing or malformed. */
export const adConfig = (
  client: string | undefined,
  slots: Readonly<Record<AdPlace, string | undefined>>
): AdConfig | null => {
  const publisher = client?.trim() ?? "";
  if (!CLIENT.test(publisher)) return null;
  const valid: Partial<Record<AdPlace, string>> = {};
  for (const place of Object.keys(slots) as AdPlace[]) {
    const slot = slots[place]?.trim() ?? "";
    if (SLOT.test(slot)) valid[place] = slot;
  }
  return { client: publisher, slots: valid };
};

/** Whether any place shows ads, so the ad-free perk applies. */
export const adsOn = (config: AdConfig | null): boolean =>
  config !== null && Object.keys(config.slots).length > 0;

export const ADSENSE_SCRIPT = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js";

/** The ad script's address for a publisher. */
export const adScriptUrl = (client: string): string =>
  `${ADSENSE_SCRIPT}?client=${encodeURIComponent(client)}`;

export const ENTITLEMENTS_KEY = "neo_entitlements";

/** Whether the saved entitlements (JSON, as stored) hold the ad-free perk still running at `now`. */
export const adFreeFrom = (saved: string | null, now: number): boolean => {
  if (!saved) return false;
  try {
    const until = (JSON.parse(saved) as { adFree?: { until?: unknown } } | null)?.adFree?.until;
    const time = typeof until === "string" ? Date.parse(until) : Number(until);
    return Number.isFinite(time) && time > now;
  } catch {
    return false;
  }
};

/** In the browser: whether this visitor has the perk (the flag src/app.html set). */
export const isAdFree = (): boolean =>
  typeof document !== "undefined" && document.documentElement.hasAttribute("data-ad-free");

let scriptAdded = false;

/** Adds the ad script once per page load; the units then fill as they are pushed. */
export const loadAdScript = (client: string): void => {
  if (scriptAdded || isAdFree()) return;
  scriptAdded = true;
  const script = document.createElement("script");
  script.async = true;
  script.src = adScriptUrl(client);
  script.crossOrigin = "anonymous";
  document.head.append(script);
};

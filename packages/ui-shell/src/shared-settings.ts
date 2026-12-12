import {
  DEFAULT_THEME_NAME,
  isThemeMode,
  parseThemeName,
  type ThemeMode,
  type ThemeName
} from "./theme-controls.types";

// Global settings shared by every site in the same browser. The names are identical on all sites
// so a cookie scoped to the parent domain (`PUBLIC_SHARED_COOKIE_DOMAIN`) carries each setting
// from one site to the next. Per-page preferences such as filters stay per site.
export const SHARED_UI_LOCALE_COOKIE_NAME = "sekai_ui_locale";
export const SHARED_THEME_NAME_COOKIE_NAME = "sekai_theme_name";
export const SHARED_THEME_MODE_COOKIE_NAME = "sekai_theme_mode";
export const SHARED_PREFERRED_REGION_COOKIE_NAME = "sekai_preferred_region";
export const SHARED_TIME_FORMAT_COOKIE_NAME = "sekai_time_format";
export const SHARED_DATE_FORMAT_COOKIE_NAME = "sekai_date_format";
export const SHARED_SETTING_COOKIE_MAX_AGE_SECONDS = 31_536_000;

const hostnameLabel = "[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?";
const cookieDomainPattern = new RegExp(`^${hostnameLabel}(?:\\.${hostnameLabel})+$`);

/**
 * Returns the shared cookie domain as a bare lower-case hostname with at least two labels
 * (`sekai.best`), or `null` for an unset or invalid value. Only hostname characters reach a
 * cookie string, so a malformed value can never add cookie attributes.
 */
export const normalizeSharedCookieDomain = (value: string | null | undefined): string | null => {
  const domain = value?.trim().toLowerCase().replace(/^\./, "") ?? "";
  // An IP address is not a domain a browser shares cookies across.
  const isIpLike = /(?:^|\.)\d+$/.test(domain);
  return domain.length <= 253 && cookieDomainPattern.test(domain) && !isIpLike ? domain : null;
};

/**
 * `defineEnvVars` schema for `PUBLIC_SHARED_COOKIE_DOMAIN`: unset or blank stays `""` (host-only
 * cookies); a set value must be a hostname such as `example.com`, so a typo fails at startup.
 */
export const envCookieDomain = (input: string | undefined): string => {
  if (input === undefined || input.trim().length === 0) return "";
  const domain = normalizeSharedCookieDomain(input);
  if (domain === null) {
    throw new Error("Value must be a hostname such as example.com.");
  }
  return domain;
};

export type SharedSettingCookieOptions = {
  /** Parent domain to share the cookie with; unset or invalid keeps a host-only cookie. */
  readonly domain?: string | null;
  /** Adds `Secure`; set it on https pages only, so plain-http local development keeps working. */
  readonly secure?: boolean;
};

/** Builds the site-wide, one-year, SameSite=Lax cookie string for one shared setting. */
export const buildSharedSettingCookie = (
  name: string,
  value: string,
  { domain, secure = false }: SharedSettingCookieOptions = {}
): string => {
  const sharedDomain = normalizeSharedCookieDomain(domain);
  return [
    `${name}=${encodeURIComponent(value)}`,
    "Path=/",
    `Max-Age=${SHARED_SETTING_COOKIE_MAX_AGE_SECONDS}`,
    "SameSite=Lax",
    ...(sharedDomain ? [`Domain=${sharedDomain}`] : []),
    ...(secure ? ["Secure"] : [])
  ].join("; ");
};

/** Reads one cookie from a `document.cookie` string; `null` when absent or not decodable. */
export const readCookie = (cookieString: string, name: string): string | null => {
  const prefix = `${name}=`;
  const cookie = cookieString
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix));
  if (cookie === undefined) return null;

  try {
    return decodeURIComponent(cookie.slice(prefix.length));
  } catch {
    return null;
  }
};

export type SharedSettingResolution<T> = {
  readonly value: T | null;
  /** True when no shared cookie exists and this site's legacy value should be copied to it. */
  readonly migrate: boolean;
};

/**
 * Picks a setting: a valid shared value wins, then this site's valid legacy value, then `null` so
 * the caller applies its existing fallback. The legacy value is marked for migration only when
 * the shared cookie is absent: a shared value this release cannot parse may come from a newer
 * release of another site, and must not be overwritten.
 */
export const resolveSharedSetting = <T>(
  sharedValue: string | null | undefined,
  legacyValue: string | null | undefined,
  parse: (value: string) => T | null
): SharedSettingResolution<T> => {
  const shared = sharedValue == null ? null : parse(sharedValue);
  if (shared !== null) return { value: shared, migrate: false };

  const legacy = legacyValue == null ? null : parse(legacyValue);
  return { value: legacy, migrate: legacy !== null && sharedValue == null };
};

/**
 * The configured domain when the page's host belongs to it, else `null`. A browser rejects a
 * cookie whose `Domain` does not cover the current host, which would silently drop every write
 * on a preview or alternate host; those keep a host-only cookie instead.
 */
export const resolveSharedCookieDomain = (
  domain: string | null | undefined,
  hostname: string
): string | null => {
  const sharedDomain = normalizeSharedCookieDomain(domain);
  const host = hostname.toLowerCase();
  return sharedDomain !== null && (host === sharedDomain || host.endsWith(`.${sharedDomain}`))
    ? sharedDomain
    : null;
};

/** `document.cookie`, or `""` where the document cannot read cookies. */
export const readDocumentCookie = (): string => {
  try {
    return document.cookie;
  } catch {
    // Cookies are unavailable in sandboxed or opaque-origin documents.
    return "";
  }
};

/** Writes a shared setting cookie from the browser; `Secure` follows the page protocol. */
export const writeSharedSettingCookie = (
  name: string,
  value: string,
  domain: string | null | undefined
): void => {
  const sharedDomain = resolveSharedCookieDomain(domain, location.hostname);
  try {
    if (sharedDomain !== null) {
      // A host-only cookie of the same name (written before the domain was configured) is
      // older, so readers would see it first and the setting would stop changing. Remove it.
      document.cookie = `${name}=; Path=/; Max-Age=0; SameSite=Lax`;
    }
    document.cookie = buildSharedSettingCookie(name, value, {
      domain: sharedDomain,
      secure: location.protocol === "https:"
    });
  } catch {
    // Cookies are unavailable in sandboxed or opaque-origin documents.
  }
};

/**
 * Reads a shared setting in the browser. With no shared cookie, a usable legacy value is copied to
 * it so existing visitors keep their setting on every site. A valid shared value is written back,
 * which renews its one-year lifetime and moves a host-only cookie to the shared domain. Legacy
 * values are left in place on purpose: an older release that only knows them still works after a
 * rollback.
 */
export const migrateSharedSettingCookie = <T extends string>(
  name: string,
  legacyValue: string | null | undefined,
  parse: (value: string) => T | null,
  domain: string | null | undefined
): T | null => {
  const sharedValue = readCookie(readDocumentCookie(), name);
  const { value, migrate } = resolveSharedSetting(sharedValue, legacyValue, parse);
  const fromShared = sharedValue !== null && parse(sharedValue) !== null;
  if (value !== null && (migrate || fromShared)) {
    writeSharedSettingCookie(name, value, domain);
  }
  return value;
};

const readLegacyStorage = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    // Storage can be unavailable in privacy-restricted browsing contexts.
    return null;
  }
};

const parseThemeMode = (value: string): ThemeMode | null => (isThemeMode(value) ? value : null);

export type LegacyThemeStorageKeys = {
  readonly name: string;
  readonly mode: string;
};

/**
 * Reads the shared theme in the browser, falling back to the site's legacy `localStorage` keys
 * (migrated to the shared cookies once), then to the default theme in auto mode. A palette name
 * from an earlier release reads as its successor (`legacyThemeNames`) and is saved as that.
 */
export const loadSharedTheme = (
  legacyKeys: LegacyThemeStorageKeys,
  domain: string | null | undefined
): { name: ThemeName; mode: ThemeMode } => ({
  name:
    migrateSharedSettingCookie(
      SHARED_THEME_NAME_COOKIE_NAME,
      readLegacyStorage(legacyKeys.name),
      parseThemeName,
      domain
    ) ?? DEFAULT_THEME_NAME,
  mode:
    migrateSharedSettingCookie(
      SHARED_THEME_MODE_COOKIE_NAME,
      readLegacyStorage(legacyKeys.mode),
      parseThemeMode,
      domain
    ) ?? "auto"
});

/** Saves the theme to the shared cookies; the legacy `localStorage` keys are no longer written. */
export const saveSharedTheme = (
  name: ThemeName,
  mode: ThemeMode,
  domain: string | null | undefined
): void => {
  writeSharedSettingCookie(SHARED_THEME_NAME_COOKIE_NAME, name, domain);
  writeSharedSettingCookie(SHARED_THEME_MODE_COOKIE_NAME, mode, domain);
};

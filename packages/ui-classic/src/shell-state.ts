// Drawer state in cookies the three apps name alike. They are host-only unless a shared cookie
// domain is given, which carries them to sibling hosts under it. Pages are the same for every
// visitor, so the server never reads these: the layout reads them in the browser, and the inline
// script of `app.html` marks a folded drawer on the root so it keeps the rail width until then.
import type { ClassicNavSectionId } from "./nav";

/** "0" when the desktop drawer is folded to its icon rail; anything else means open. */
export const CLASSIC_DRAWER_OPEN_COOKIE_NAME = "sekai_drawer_open";
/** Set on `<html>` before first paint while the saved drawer state is "folded"; see classic.css. */
export const CLASSIC_DRAWER_RAIL_ROOT_ATTRIBUTE = "data-cv-drawer-rail";
/** Comma-separated ids of the collapsed drawer sections. */
export const CLASSIC_NAV_COLLAPSED_COOKIE_NAME = "sekai_nav_collapsed";
export const CLASSIC_SHELL_COOKIE_MAX_AGE_SECONDS = 31_536_000;

const sectionIds: readonly ClassicNavSectionId[] = ["community", "information", "tools", "about"];

export type ClassicShellState = {
  /** Desktop drawer open (240px) rather than folded to the icon rail. */
  readonly drawerOpen: boolean;
  /** Section ids the visitor collapsed; every other section is expanded. */
  readonly collapsedSections: readonly ClassicNavSectionId[];
};

/** The part of SvelteKit's `cookies` the reader needs. */
export type ClassicShellCookieReader = {
  get: (name: string) => string | undefined;
};

export const parseCollapsedSections = (value: string | null | undefined): ClassicNavSectionId[] =>
  (value ?? "")
    .split(",")
    .map((part) => part.trim())
    .filter((part): part is ClassicNavSectionId =>
      sectionIds.includes(part as ClassicNavSectionId)
    );

/**
 * Reads the shell state from a cookie getter. `legacyCollapsedCookieName` names a per-app
 * "rail collapsed" cookie ("1" collapsed) read when the shared cookie is absent.
 */
export const readClassicShellState = (
  cookies: ClassicShellCookieReader,
  legacyCollapsedCookieName?: string
): ClassicShellState => {
  const open = cookies.get(CLASSIC_DRAWER_OPEN_COOKIE_NAME);
  const legacy = legacyCollapsedCookieName ? cookies.get(legacyCollapsedCookieName) : undefined;
  return {
    drawerOpen: open !== undefined ? open !== "0" : legacy !== "1",
    collapsedSections: parseCollapsedSections(cookies.get(CLASSIC_NAV_COLLAPSED_COOKIE_NAME))
  };
};

/**
 * The `Domain` for the shell cookies: `sharedDomain` (a normalised hostname such as `example.com`,
 * from `PUBLIC_SHARED_COOKIE_DOMAIN`) when it covers `hostname`, else null for a host-only cookie.
 * A browser drops a cookie whose domain does not cover the page's host.
 */
export const resolveShellCookieDomain = (
  sharedDomain: string | null | undefined,
  hostname: string
): string | null => {
  if (!sharedDomain) return null;
  const host = hostname.toLowerCase();
  return host === sharedDomain || host.endsWith(`.${sharedDomain}`) ? sharedDomain : null;
};

const cookie = (name: string, value: string, domain: string | null): string =>
  [
    `${name}=${encodeURIComponent(value)}`,
    "Path=/",
    `Max-Age=${CLASSIC_SHELL_COOKIE_MAX_AGE_SECONDS}`,
    "SameSite=Lax",
    ...(domain ? [`Domain=${domain}`] : [])
  ].join("; ");

/** The drawer cookie; host-only without `domain`. */
export const buildDrawerOpenCookie = (open: boolean, domain: string | null = null): string =>
  cookie(CLASSIC_DRAWER_OPEN_COOKIE_NAME, open ? "1" : "0", domain);

/** The collapsed sections cookie; host-only without `domain`. */
export const buildCollapsedSectionsCookie = (
  collapsed: readonly ClassicNavSectionId[],
  domain: string | null = null
): string => cookie(CLASSIC_NAV_COLLAPSED_COOKIE_NAME, collapsed.join(","), domain);

/** Writes a cookie from the browser; ignored where the document cannot set cookies. */
export const writeShellCookie = (value: string): void => {
  try {
    document.cookie = value;
  } catch {
    // Cookies are unavailable in sandboxed or opaque-origin documents.
  }
};

/**
 * Writes one shell cookie from the browser, on `sharedDomain` when it covers this host. A
 * host-only cookie of the same name, written before the domain was configured, would be read
 * first and keep the old value, so it is removed.
 */
export const saveShellCookie = (
  name: string,
  build: (domain: string | null) => string,
  sharedDomain: string | null | undefined
): void => {
  const domain = resolveShellCookieDomain(sharedDomain, location.hostname);
  if (domain !== null) writeShellCookie(`${name}=; Path=/; Max-Age=0; SameSite=Lax`);
  writeShellCookie(build(domain));
};

const readDocumentCookie = (name: string): string | undefined => {
  try {
    const prefix = `${name}=`;
    const part = document.cookie
      .split(";")
      .map((entry) => entry.trim())
      .find((entry) => entry.startsWith(prefix));
    return part === undefined ? undefined : decodeURIComponent(part.slice(prefix.length));
  } catch {
    // Cookies are unavailable in sandboxed documents; a value may not decode.
    return undefined;
  }
};

/** The shell state saved in this document's cookies; browser only. */
export const readDocumentShellState = (legacyCollapsedCookieName?: string): ClassicShellState =>
  readClassicShellState({ get: readDocumentCookie }, legacyCollapsedCookieName);

/** Drops the before-paint rail mark once the shell renders the saved state itself. */
export const clearDrawerRailRootAttribute = (): void => {
  document.documentElement.removeAttribute(CLASSIC_DRAWER_RAIL_ROOT_ATTRIBUTE);
};

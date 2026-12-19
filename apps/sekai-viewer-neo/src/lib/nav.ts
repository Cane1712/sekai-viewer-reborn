/** The four entries of the site, in navigation order (DESIGN.md › Navigation); keys 1–4 follow it. */
export const navEntries = [
  { id: "now", href: "/", labelKey: "nav.now" },
  { id: "characters", href: "/characters", labelKey: "nav.characters" },
  { id: "library", href: "/library", labelKey: "nav.library" },
  { id: "me", href: "/me", labelKey: "nav.me" }
] as const;

export type NavEntry = (typeof navEntries)[number];
export type NavId = NavEntry["id"];

/** The entry a path belongs to: its own path or anything below it. */
export const findNavEntry = (pathname: string): NavEntry | undefined =>
  navEntries.find((entry) =>
    entry.href === "/"
      ? pathname === "/"
      : pathname === entry.href || pathname.startsWith(`${entry.href}/`)
  );

/** The position of a path's entry in the navigation order, or -1 outside the entries. */
export const navIndex = (pathname: string): number => {
  const entry = findNavEntry(pathname);
  return entry === undefined ? -1 : navEntries.indexOf(entry);
};

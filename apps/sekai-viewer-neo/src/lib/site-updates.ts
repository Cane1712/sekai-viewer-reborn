// Neo's update log (`/updates`), newest first. Each release adds an entry whose version is the
// one the release sets in package.json; its words live in `about.json` (`updates.<version>.*`).

export type SiteUpdate = Readonly<{
  version: string;
  /** The last part of each change's key (`updates.<version>.change.<key>`). */
  changes: readonly string[];
}>;

export const siteUpdates: readonly SiteUpdate[] = [
  {
    version: "0.0.1",
    changes: ["library", "content", "rankings", "stories", "player", "me"]
  }
];

export const updateKey = (version: string, part: string): string => `updates.${version}.${part}`;

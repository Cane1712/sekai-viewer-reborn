// Game news values shared by the server loader and the browser components. Keep this module
// free of server imports so client code can import its values.

/** The in-game information tags, in the order the category tabs show them. */
export const GAME_NEWS_TAGS = [
  "information",
  "event",
  "gacha",
  "music",
  "campaign",
  "bug",
  "update"
] as const;
export type GameNewsTag = (typeof GAME_NEWS_TAGS)[number];

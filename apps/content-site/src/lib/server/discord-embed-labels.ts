import type { ContentSiteServerMessageKey } from "#lib/i18n/runtime.js";
import { localSourceMessagesByNamespace } from "#lib/i18n/source-messages.js";

const SIMPLE_LABEL_KEYS = {
  open: "discordEmbedOpen",
  trained: "discordEmbedTrained",
  birthday: "discordEmbedBirthday",
  composer: "discordEmbedComposer",
  arranger: "discordEmbedArranger",
  lyricist: "discordEmbedLyricist",
  // Template containing a `{title}` placeholder.
  featuring: "discordEmbedFeaturing",
  titleCards: "discordEmbedTitleCards",
  titleMusic: "discordEmbedTitleMusic",
  titleEvents: "discordEmbedTitleEvents"
} as const satisfies Record<string, ContentSiteServerMessageKey>;

/** Card attribute API values mapped to their message keys. */
const ATTRIBUTE_KEYS = {
  cool: "discordEmbedAttrCool",
  cute: "discordEmbedAttrCute",
  happy: "discordEmbedAttrHappy",
  mysterious: "discordEmbedAttrMysterious",
  pure: "discordEmbedAttrPure"
} as const satisfies Record<string, ContentSiteServerMessageKey>;

/** Event type API values mapped to their message keys. */
const EVENT_TYPE_KEYS = {
  marathon: "shared.game.eventType.marathon",
  cheerful_carnival: "shared.game.eventType.cheerfulCarnival",
  world_bloom: "shared.game.eventType.worldLink"
} as const satisfies Record<string, ContentSiteServerMessageKey>;

export type DiscordEmbedLabels = Record<keyof typeof SIMPLE_LABEL_KEYS, string> & {
  attributes: Record<string, string>;
  eventTypes: Record<string, string>;
};

// Link previews are always in the bundled English: the server never fetches a dictionary.
const englishMessages = {
  ...localSourceMessagesByNamespace.shared,
  ...localSourceMessagesByNamespace.server
};

const toLabels = <Name extends string>(
  keys: Record<Name, ContentSiteServerMessageKey>
): Record<Name, string> =>
  Object.fromEntries(
    Object.entries<ContentSiteServerMessageKey>(keys).map(([name, key]) => [
      name,
      englishMessages[key] ?? key
    ])
  ) as Record<Name, string>;

/** The link-preview (crawler embed) labels, in the bundled English. */
export const discordEmbedLabels: DiscordEmbedLabels = {
  ...toLabels(SIMPLE_LABEL_KEYS),
  attributes: toLabels(ATTRIBUTE_KEYS),
  eventTypes: toLabels(EVENT_TYPE_KEYS)
};

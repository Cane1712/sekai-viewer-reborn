import type { ContentSiteTranslator } from "#lib/i18n/runtime.js";

const eventTypeTextKeyMap = {
  marathon: "shared.game.eventType.marathon",
  cheerful_carnival: "shared.game.eventType.cheerfulCarnival",
  world_bloom: "shared.game.eventType.worldLink"
} as const;

export const getEventTypeDisplay = (
  eventType: string | null,
  translate: ContentSiteTranslator
): string | null => {
  if (!eventType) {
    return null;
  }

  const key = eventTypeTextKeyMap[eventType as keyof typeof eventTypeTextKeyMap];
  if (!key) {
    return eventType;
  }

  return translate(key, eventType);
};

import type { I18nMessages } from "@platform/i18n-runtime";
import cardSourceMessages from "@platform/i18n-source/content-site/card.json";
import characterSourceMessages from "@platform/i18n-source/content-site/character.json";
import commonSourceMessages from "@platform/i18n-source/content-site/common.json";
import errorSourceMessages from "@platform/i18n-source/content-site/error.json";
import eventSourceMessages from "@platform/i18n-source/content-site/event.json";
import gachaSourceMessages from "@platform/i18n-source/content-site/gacha.json";
import homeSourceMessages from "@platform/i18n-source/content-site/home.json";
import honorSourceMessages from "@platform/i18n-source/content-site/honor.json";
import missionSourceMessages from "@platform/i18n-source/content-site/mission.json";
import comicSourceMessages from "@platform/i18n-source/content-site/comic.json";
import costumeSourceMessages from "@platform/i18n-source/content-site/costume.json";
import musicSourceMessages from "@platform/i18n-source/content-site/music.json";
import mysekaiSourceMessages from "@platform/i18n-source/content-site/mysekai.json";
import stampSourceMessages from "@platform/i18n-source/content-site/stamp.json";
import serverSourceMessages from "@platform/i18n-source/content-site/server.json";
import virtualLiveSourceMessages from "@platform/i18n-source/content-site/virtual-live.json";
import unitSourceMessages from "@platform/i18n-source/content-site/unit.json";
import sharedSourceMessages from "@platform/i18n-source/shared/shared.json";
import type { I18nNamespace } from "./runtime";

// The English source dictionaries bundled with the app, by namespace.
export const localSourceMessagesByNamespace: Record<I18nNamespace, I18nMessages> = {
  card: cardSourceMessages,
  character: characterSourceMessages,
  common: commonSourceMessages,
  error: errorSourceMessages,
  event: eventSourceMessages,
  comic: comicSourceMessages,
  costume: costumeSourceMessages,
  gacha: gachaSourceMessages,
  home: homeSourceMessages,
  honor: honorSourceMessages,
  mission: missionSourceMessages,
  music: musicSourceMessages,
  mysekai: mysekaiSourceMessages,
  server: serverSourceMessages,
  shared: sharedSourceMessages,
  stamp: stampSourceMessages,
  unit: unitSourceMessages,
  "virtual-live": virtualLiveSourceMessages
};

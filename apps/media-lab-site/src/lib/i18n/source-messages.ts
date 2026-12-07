import type { I18nMessages } from "@platform/i18n-runtime";
import chibiSourceMessages from "@platform/i18n-source/media-lab-site/chibi.json";
import commonSourceMessages from "@platform/i18n-source/media-lab-site/common.json";
import homeSourceMessages from "@platform/i18n-source/media-lab-site/home.json";
import live2dSourceMessages from "@platform/i18n-source/media-lab-site/live2d.json";
import storyReaderSourceMessages from "@platform/i18n-source/media-lab-site/story-reader.json";
import sharedSourceMessages from "@platform/i18n-source/shared/shared.json";
import type { I18nNamespace } from "./runtime";

// The English source dictionaries bundled with the app, by namespace.
export const localSourceMessagesByNamespace: Record<I18nNamespace, I18nMessages> = {
  shared: sharedSourceMessages,
  common: commonSourceMessages,
  home: homeSourceMessages,
  live2d: live2dSourceMessages,
  chibi: chibiSourceMessages,
  "story-reader": storyReaderSourceMessages
};

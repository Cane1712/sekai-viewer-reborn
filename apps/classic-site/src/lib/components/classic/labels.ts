// The strings of the list and detail scaffolding (the `classic.*` keys are in
// classic/src/lib/i18n/en/common.json, which every route loads).
import type { ClassicViewerLabels } from "@platform/ui-classic";
import type { ContentSiteFormatter } from "#content/lib/i18n/formatter.js";
import type { ContentSiteTranslator } from "#content/lib/i18n/runtime.js";

export type ClassicPaginationLabels = {
  navigation: string;
  first: string;
  previous: string;
  next: string;
  last: string;
  page: (page: number) => string;
};

export type ClassicLabels = {
  viewMode: string;
  view: { grid: string; agenda: string; comfy: string };
  filter: string;
  sort: string;
  sortOrder: string;
  sortBy: string;
  ascending: string;
  descending: string;
  apply: string;
  reset: string;
  search: string;
  /** The search field's clear button. */
  clearSearch: string;
  loading: string;
  loadError: string;
  loadMoreError: string;
  retry: string;
  empty: string;
  noMore: string;
  pagination: ClassicPaginationLabels;
  spoiler: string;
  countdown: { day: string; hour: string; minute: string; second: string };
  audio: { play: string; stop: string; download: string };
  viewer: ClassicViewerLabels;
  listMode: { caption: string; infinite: string; pages: string };
  /** Field names many detail pages use. */
  field: {
    id: string;
    title: string;
    startAt: string;
    endAt: string;
    character: string;
    unit: string;
    supportUnit: string;
    attribute: string;
    rarity: string;
  };
};

export const createClassicLabels = (
  t: ContentSiteTranslator,
  tf: ContentSiteFormatter
): ClassicLabels => ({
  viewMode: t("classic.viewMode"),
  view: {
    grid: t("classic.view.grid"),
    agenda: t("classic.view.agenda"),
    comfy: t("classic.view.comfy")
  },
  filter: t("classic.filter"),
  sort: t("classic.sort.caption"),
  sortOrder: t("classic.sort.order"),
  sortBy: t("classic.sort.by"),
  ascending: t("classic.sort.ascending"),
  descending: t("classic.sort.descending"),
  apply: t("classic.apply"),
  reset: t("classic.reset"),
  search: t("classic.search"),
  clearSearch: t("classic.clearSearch"),
  loading: t("classic.loading"),
  loadError: t("classic.loadError"),
  loadMoreError: t("classic.loadMoreError"),
  retry: t("shared.action.tryAgain"),
  empty: t("classic.empty"),
  noMore: t("classic.noMore"),
  pagination: {
    navigation: t("classic.pagination.navigation"),
    first: t("classic.pagination.first"),
    previous: t("classic.pagination.previous"),
    next: t("classic.pagination.next"),
    last: t("classic.pagination.last"),
    page: (page: number) => tf("classic.pagination.page", { page })
  },
  spoiler: t("classic.spoiler"),
  countdown: {
    day: t("classic.countdown.day"),
    hour: t("classic.countdown.hour"),
    minute: t("classic.countdown.minute"),
    second: t("classic.countdown.second")
  },
  audio: {
    play: t("classic.audio.play"),
    stop: t("classic.audio.stop"),
    download: t("classic.audio.download")
  },
  viewer: {
    dialog: t("classic.viewer.dialog"),
    close: t("shared.action.close"),
    previous: t("classic.viewer.previous"),
    next: t("classic.viewer.next"),
    zoomIn: t("classic.viewer.zoomIn"),
    zoomOut: t("classic.viewer.zoomOut"),
    reset: t("classic.viewer.reset"),
    download: t("classic.viewer.download"),
    openInNewWindow: t("gallery.openInNewWindow")
  },
  listMode: {
    caption: t("classic.listMode"),
    infinite: t("classic.listMode.infinite"),
    pages: t("classic.listMode.pages")
  },
  field: {
    id: t("classic.field.id"),
    title: t("classic.field.title"),
    startAt: t("classic.field.startAt"),
    endAt: t("classic.field.endAt"),
    character: t("classic.field.character"),
    unit: t("classic.field.unit"),
    supportUnit: t("classic.field.supportUnit"),
    attribute: t("classic.field.attribute"),
    rarity: t("classic.field.rarity")
  }
});

<script lang="ts">
  import { getDateTimeFormatContext } from "@platform/ui-shell/date-time-format";
  import { formatShortDateRange } from "@platform/ui-shell/short-date";
  import StoryPicker from "#lib/components/story-reader/StoryPicker.svelte";
  import { createI18nFormatter } from "#lib/i18n/formatter.js";
  import { createI18nTranslator } from "#lib/i18n/runtime.js";
  import { createPageTitle } from "#lib/page-title.js";
  import type { PageProps } from "./$types";

  const dateTimeFormat = getDateTimeFormatContext();

  let { data }: PageProps = $props();

  const translate = $derived(createI18nTranslator(data.uiLocale, data.i18nMessages));
  const tf = $derived(createI18nFormatter(data.uiLocale, translate));

  // Validated by `+page.ts`; type navigation lives in the sidebar. The reader
  // mode is asked per story in the picker dialog (optionally remembered in
  // localStorage), so the page itself carries no mode state.
  const storyType = $derived(data.storyType);

  // Each picker sub-page titles itself with its story type name (the same
  // labels the sidebar uses) so the six tabs are tellable apart.
  const storyTypeTitle = $derived(translate(`storyReader.storyType.${storyType}`));
</script>

<svelte:head>
  <title>{createPageTitle(storyTypeTitle)}</title>
</svelte:head>

<StoryPicker
  {storyType}
  labels={{
    storyReader: translate("shared.shell.storyReader"),
    breadcrumb: translate("storyReader.picker.breadcrumb"),
    search: translate("storyReader.picker.search"),
    loading: translate("storyReader.picker.loading"),
    loadFailed: translate("storyReader.picker.loadFailed"),
    empty: translate("storyReader.picker.empty"),
    noMatch: translate("storyReader.picker.noMatch"),
    open: storyTypeTitle,
    sortBy: translate("storyReader.picker.sortBy"),
    sortAscending: translate("storyReader.picker.sortAscending"),
    sortDescending: translate("storyReader.picker.sortDescending"),
    areas: translate("storyReader.picker.areas"),
    filterEventType: translate("storyReader.picker.filterEventType"),
    eventTypeAll: translate("storyReader.picker.eventTypeAll"),
    eventTypeMarathon: translate("shared.game.eventType.marathon"),
    eventTypeCheerfulCarnival: translate("shared.game.eventType.cheerfulCarnival"),
    eventTypeWorldBloom: translate("storyReader.picker.eventTypeWorldBloom"),
    filterCharacter: translate("shared.game.character"),
    backToEvents: translate("storyReader.picker.backToEvents"),
    sortByStartAt: translate("storyReader.picker.sortByStartAt"),
    sortById: translate("storyReader.picker.sortById"),
    cardSortByReleaseAt: translate("storyReader.picker.cardSortByReleaseAt"),
    cardSortById: translate("storyReader.picker.cardSortById"),
    filterUnit: translate("shared.game.unit"),
    mixedUnit: translate("shared.game.mixedUnit"),
    filterOpen: translate("storyReader.picker.filterOpen"),
    filterApply: translate("storyReader.picker.filterApply"),
    filterClear: translate("shared.action.clear"),
    filterSkill: translate("shared.game.skill"),
    filterCardType: translate("storyReader.picker.filterCardType"),
    filterAttr: translate("shared.game.attribute"),
    filterRarity: translate("shared.game.rarity"),
    filterSupportUnit: translate("storyReader.picker.filterSupportUnit"),
    filter3dmvCutIn: translate("storyReader.picker.filter3dmvCutIn"),
    showUnreleased: translate("storyReader.picker.showUnreleased"),
    loadMoreHint: translate("storyReader.picker.loadMoreHint"),
    loadMoreHintTouch: translate("storyReader.picker.loadMoreHintTouch"),
    loadingMore: translate("storyReader.picker.loadingMore"),
    listEnd: translate("storyReader.picker.listEnd"),
    retry: translate("shared.action.retry"),
    modeDialogTitle: translate("storyReader.modeDialog.title"),
    textMode: translate("storyReader.modes.textOnly.title"),
    textModeDescription: translate("storyReader.modes.textOnly.description"),
    playerMode: translate("storyReader.modes.live2dPlayer.title"),
    playerModeDescription: translate("storyReader.modes.live2dPlayer.description"),
    rememberChoice: translate("storyReader.modeDialog.remember"),
    cancel: translate("storyReader.modeDialog.cancel"),
    otherCharacters: translate("storyReader.picker.otherCharacters"),
    regionName: (region) => translate(`region.${region}`),
    episodeNumber: (episodeNo) => tf("storyReader.picker.episodeNumber", { number: episodeNo }),
    storyCount: (count) => tf("storyReader.picker.storyCount", { count }),
    eventCount: (count) => tf("storyReader.picker.eventCount", { count }),
    eventPeriod: (startAt, endAt) =>
      formatShortDateRange(startAt, endAt, data.uiLocale, dateTimeFormat, ""),
    cardCount: (count) => tf("storyReader.picker.cardCount", { count }),
    episodeCount: (count) => tf("storyReader.picker.episodeCount", { count }),
    characterCount: (count) => tf("storyReader.picker.characterCount", { count })
  }}
/>

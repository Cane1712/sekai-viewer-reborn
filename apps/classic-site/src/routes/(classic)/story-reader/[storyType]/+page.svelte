<script lang="ts">
  import "#classic/icons/routes/story-reader.js";
  import { resolve } from "$app/paths";
  import { getDateTimeFormatContext } from "@platform/ui-shell/date-time-format";
  import { formatShortDateRange } from "@platform/ui-shell/short-date";
  import { Tabs } from "@platform/ui-classic";
  import StoryPicker from "#media-lab/lib/components/story-reader/StoryPicker.svelte";
  import { pickerStoryTypes } from "#media-lab/lib/story/story-picker.js";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import { createPageTitle } from "#classic/page-title.js";
  import type { PageProps } from "./$types";

  const dateTimeFormat = getDateTimeFormatContext();

  let { data }: PageProps = $props();

  const text = getClassicText();
  const t = $derived(text.t);
  const tf = $derived(text.tf);

  const storyType = $derived(data.storyType);
  const storyTypeTitle = $derived(t(`storyReader.storyType.${storyType}`));
  const tabs = $derived(
    pickerStoryTypes.map((type) => ({
      value: type,
      label: t(`storyReader.storyType.${type}`),
      href: resolve("/(classic)/story-reader/[storyType]", { storyType: type })
    }))
  );
</script>

<svelte:head>
  <title>{createPageTitle(storyTypeTitle, t("shared.shell.storyReader"))}</title>
</svelte:head>

<div class="cv-container-content flex flex-col gap-4">
  <Tabs
    {tabs}
    value={storyType}
    idPrefix="story-type"
    variant="scrollable"
    divider
    ariaLabel={t("shared.shell.storyReader")}
  />
  <StoryPicker
    {storyType}
    labels={{
      storyReader: t("shared.shell.storyReader"),
      breadcrumb: t("storyReader.picker.breadcrumb"),
      search: t("storyReader.picker.search"),
      loading: t("storyReader.picker.loading"),
      loadFailed: t("storyReader.picker.loadFailed"),
      empty: t("storyReader.picker.empty"),
      noMatch: t("storyReader.picker.noMatch"),
      open: storyTypeTitle,
      sortBy: t("storyReader.picker.sortBy"),
      sortAscending: t("storyReader.picker.sortAscending"),
      sortDescending: t("storyReader.picker.sortDescending"),
      areas: t("storyReader.picker.areas"),
      filterEventType: t("storyReader.picker.filterEventType"),
      eventTypeAll: t("storyReader.picker.eventTypeAll"),
      eventTypeMarathon: t("shared.game.eventType.marathon"),
      eventTypeCheerfulCarnival: t("shared.game.eventType.cheerfulCarnival"),
      eventTypeWorldBloom: t("storyReader.picker.eventTypeWorldBloom"),
      filterCharacter: t("shared.game.character"),
      backToEvents: t("storyReader.picker.backToEvents"),
      sortByStartAt: t("storyReader.picker.sortByStartAt"),
      sortById: t("storyReader.picker.sortById"),
      cardSortByReleaseAt: t("storyReader.picker.cardSortByReleaseAt"),
      cardSortById: t("storyReader.picker.cardSortById"),
      filterUnit: t("shared.game.unit"),
      mixedUnit: t("shared.game.mixedUnit"),
      filterOpen: t("storyReader.picker.filterOpen"),
      filterApply: t("storyReader.picker.filterApply"),
      filterClear: t("shared.action.clear"),
      filterSkill: t("shared.game.skill"),
      filterCardType: t("storyReader.picker.filterCardType"),
      filterAttr: t("shared.game.attribute"),
      filterRarity: t("shared.game.rarity"),
      filterSupportUnit: t("storyReader.picker.filterSupportUnit"),
      filter3dmvCutIn: t("storyReader.picker.filter3dmvCutIn"),
      showUnreleased: t("storyReader.picker.showUnreleased"),
      loadMoreHint: t("storyReader.picker.loadMoreHint"),
      loadMoreHintTouch: t("storyReader.picker.loadMoreHintTouch"),
      loadingMore: t("storyReader.picker.loadingMore"),
      listEnd: t("storyReader.picker.listEnd"),
      retry: t("shared.action.retry"),
      modeDialogTitle: t("storyReader.modeDialog.title"),
      textMode: t("storyReader.modes.textOnly.title"),
      textModeDescription: t("storyReader.modes.textOnly.description"),
      playerMode: t("storyReader.modes.live2dPlayer.title"),
      playerModeDescription: t("storyReader.modes.live2dPlayer.description"),
      rememberChoice: t("storyReader.modeDialog.remember"),
      cancel: t("storyReader.modeDialog.cancel"),
      otherCharacters: t("storyReader.picker.otherCharacters"),
      regionName: (region) => t(`region.${region}`),
      episodeNumber: (episodeNo) => tf("storyReader.picker.episodeNumber", { number: episodeNo }),
      storyCount: (count) => tf("storyReader.picker.storyCount", { count }),
      eventCount: (count) => tf("storyReader.picker.eventCount", { count }),
      eventPeriod: (startAt, endAt) =>
        formatShortDateRange(startAt, endAt, text.locale, dateTimeFormat, ""),
      cardCount: (count) => tf("storyReader.picker.cardCount", { count }),
      episodeCount: (count) => tf("storyReader.picker.episodeCount", { count }),
      characterCount: (count) => tf("storyReader.picker.characterCount", { count })
    }}
  />
</div>

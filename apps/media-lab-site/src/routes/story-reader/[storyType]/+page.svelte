<script lang="ts">
  import StoryPicker from "#lib/components/story-reader/StoryPicker.svelte";
  import { createI18nTranslator } from "#lib/i18n/runtime.js";
  import { createPageTitle } from "#lib/page-title.js";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();

  const translate = $derived(createI18nTranslator(data.uiLocale, data.i18nMessages));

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

<section aria-labelledby="story-reader-landing-title" class="flex flex-col gap-6">
  <header>
    <h1 id="story-reader-landing-title" class="text-3xl font-bold tracking-tight text-base-content">
      {translate("shared.shell.storyReader")}
    </h1>
  </header>

  <StoryPicker
    {storyType}
    labels={{
      search: translate("storyReader.picker.search"),
      loading: translate("storyReader.picker.loading"),
      loadFailed: translate("storyReader.picker.loadFailed"),
      empty: translate("storyReader.picker.empty"),
      noMatch: translate("storyReader.picker.noMatch"),
      open: storyTypeTitle,
      backToUnits: translate("storyReader.picker.backToUnits"),
      filterEventType: translate("storyReader.picker.filterEventType"),
      eventTypeMarathon: translate("shared.game.eventType.marathon"),
      eventTypeCheerfulCarnival: translate("shared.game.eventType.cheerfulCarnival"),
      eventTypeWorldBloom: translate("storyReader.picker.eventTypeWorldBloom"),
      filterCharacter: translate("shared.game.character"),
      backToAreas: translate("storyReader.picker.backToAreas"),
      backToEvents: translate("storyReader.picker.backToEvents"),
      sortByStartAt: translate("storyReader.picker.sortByStartAt"),
      sortById: translate("storyReader.picker.sortById"),
      cardSortByReleaseAt: translate("storyReader.picker.cardSortByReleaseAt"),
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
      playerMode: translate("storyReader.modes.live2dPlayer.title"),
      rememberChoice: translate("storyReader.modeDialog.remember"),
      cancel: translate("storyReader.modeDialog.cancel")
    }}
  />
</section>

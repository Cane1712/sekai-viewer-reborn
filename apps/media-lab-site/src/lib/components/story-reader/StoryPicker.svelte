<script lang="ts">
  import Icon from "@iconify/svelte";
  import { goto } from "$app/navigation";
  import { useRegionSelection } from "#lib/region-selection.svelte.js";
  import {
    readRememberedStoryReaderMode,
    rememberStoryReaderMode,
    type StoryReaderMode
  } from "#lib/story/story-reader-mode.js";
  import AreaTalkStoryPicker from "./AreaTalkStoryPicker.svelte";
  import CardStoryPicker from "./CardStoryPicker.svelte";
  import CharacterStoryPicker from "./CharacterStoryPicker.svelte";
  import EventStoryPicker from "./EventStoryPicker.svelte";
  import PickerSearch from "./PickerSearch.svelte";
  import PickerSkeleton from "./PickerSkeleton.svelte";
  import PickerStatus from "./PickerStatus.svelte";
  import StoryGroupRows from "./StoryGroupRows.svelte";
  import StoryPickerHead from "./StoryPickerHead.svelte";
  import UnitStoryPicker from "./UnitStoryPicker.svelte";
  import { focusRing } from "./picker-styles";
  import {
    pickerMetaLine,
    sumBy,
    type StoryAreaEntry,
    type StoryCatalogGroup,
    type StoryCharacterEntry,
    type StoryPickerLabels,
    type StoryUnitCatalogView,
    type StoryUnitOption
  } from "./story-picker-view";

  /**
   * Story picker for one story type sub-page. The region follows the shared
   * primary-region setting; type navigation lives in the sidebar. Event and
   * card stories are paginated pickers with their own toolbars; unit, area
   * talk, character, and special stories load one catalog per region and
   * filter it locally. Opening a story asks for the reader mode in a dialog
   * unless the user chose to remember one.
   */
  let { storyType, labels }: { storyType: string; labels: StoryPickerLabels } = $props();

  /** Reader route prefix per mode; hrefs differ only in this segment. */
  const MODE_BASES: Record<StoryReaderMode, string> = {
    text: "/story-reader",
    player: "/live2d/story-reader"
  };

  const regionSelection = useRegionSelection();

  let query = $state("");
  let groups = $state<StoryCatalogGroup[]>([]);
  let characters = $state<StoryCharacterEntry[]>([]);
  let areas = $state<StoryAreaEntry[]>([]);
  let units = $state<StoryUnitCatalogView[]>([]);
  let unitOptions = $state<StoryUnitOption[]>([]);
  // True until the first catalog answers, so no empty state or zero count flashes before it.
  let loading = $state(true);
  let loadFailed = $state(false);
  let loadSeq = 0;

  const fetchGroups = async (region: string, nextType: string): Promise<void> => {
    const seq = ++loadSeq;
    loading = true;
    loadFailed = false;
    try {
      const response = await fetch(`/story-reader/api/stories/${region}/${nextType}`);
      if (!response.ok) throw new Error(String(response.status));
      const payload = (await response.json()) as {
        groups?: StoryCatalogGroup[];
        characters?: StoryCharacterEntry[];
        areas?: StoryAreaEntry[];
        units?: StoryUnitCatalogView[];
        unitOptions?: StoryUnitOption[];
      };
      if (seq !== loadSeq) return;
      groups = payload.groups ?? [];
      characters = payload.characters ?? [];
      areas = payload.areas ?? [];
      units = payload.units ?? [];
      unitOptions = payload.unitOptions ?? [];
    } catch {
      if (seq !== loadSeq) return;
      groups = [];
      characters = [];
      areas = [];
      units = [];
      unitOptions = [];
      loadFailed = true;
    } finally {
      if (seq === loadSeq) loading = false;
    }
  };

  $effect(() => {
    if (storyType === "event" || storyType === "card") return; // paginated pickers
    void fetchGroups(regionSelection.primary, storyType);
  });

  const normalizedQuery = $derived(query.trim().toLowerCase());

  /** Stories in the loaded catalog, for the line under the heading. */
  const catalogCount = $derived.by((): number => {
    switch (storyType) {
      case "unit":
        return sumBy(units, (unit) => sumBy(unit.groups, (group) => group.episodes.length));
      case "character":
        return characters.length;
      case "area-talk":
        return sumBy(areas, (area) => area.talks.length);
      default:
        return sumBy(groups, (group) => group.items.length);
    }
  });
  const catalogMeta = $derived(
    pickerMetaLine(
      labels.regionName(regionSelection.primary),
      loading || loadFailed ? null : labels.storyCount(catalogCount)
    )
  );

  const storyHref = (storyId: string, mode: StoryReaderMode): string =>
    `${MODE_BASES[mode]}/${regionSelection.primary}/${storyType}/${storyId}`;
  const textHref = (storyId: string): string => storyHref(storyId, "text");

  let modeDialog = $state<HTMLDialogElement | null>(null);
  let pendingStoryId = $state<string | null>(null);
  let rememberChoice = $state(false);

  /** Shared tail of story opening: remembered mode navigates directly,
   * otherwise the mode dialog asks. */
  const requestStory = (storyId: string): void => {
    const remembered = readRememberedStoryReaderMode();
    if (remembered) {
      void goto(storyHref(storyId, remembered));
      return;
    }
    pendingStoryId = storyId;
    rememberChoice = false;
    modeDialog?.showModal();
  };

  const openStory = (event: MouseEvent, storyId: string): void => {
    // Modified or middle clicks keep the browser's own link behavior.
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }
    if (!readRememberedStoryReaderMode() && !modeDialog) return;
    event.preventDefault();
    requestStory(storyId);
  };

  const chooseMode = (mode: StoryReaderMode): void => {
    if (rememberChoice) rememberStoryReaderMode(mode);
    modeDialog?.close();
    const storyId = pendingStoryId;
    pendingStoryId = null;
    if (storyId) void goto(storyHref(storyId, mode));
  };

  const modeChoices = $derived([
    {
      mode: "text" as const,
      icon: "mdi:script-text-outline",
      title: labels.textMode,
      description: labels.textModeDescription
    },
    {
      mode: "player" as const,
      icon: "mdi:drama-masks",
      title: labels.playerMode,
      description: labels.playerModeDescription
    }
  ]);
</script>

<section aria-label={labels.open} class="flex min-w-0 flex-col gap-4">
  {#if storyType === "event"}
    <EventStoryPicker {labels} bind:query storyHref={textHref} onOpenStory={openStory} />
  {:else if storyType === "card"}
    <CardStoryPicker {labels} bind:query storyHref={textHref} {requestStory} />
  {:else}
    <StoryPickerHead
      eyebrow={labels.storyReader}
      breadcrumbLabel={labels.breadcrumb}
      title={labels.open}
      meta={catalogMeta}
    >
      <PickerSearch bind:value={query} label={labels.search} class="w-full sm:w-72" />
    </StoryPickerHead>

    {#if loading}
      <PickerSkeleton {storyType} text={labels.loading} />
    {:else if loadFailed}
      <PickerStatus
        kind="error"
        text={labels.loadFailed}
        retryLabel={labels.retry}
        onretry={() => void fetchGroups(regionSelection.primary, storyType)}
      />
    {:else if storyType === "unit"}
      <UnitStoryPicker
        {labels}
        {units}
        query={normalizedQuery}
        storyHref={textHref}
        onOpenStory={openStory}
      />
    {:else if storyType === "character" && characters.length > 0}
      <CharacterStoryPicker
        {labels}
        {characters}
        {unitOptions}
        query={normalizedQuery}
        storyHref={textHref}
        onOpenStory={openStory}
      />
    {:else if storyType === "area-talk" && areas.length > 0}
      <AreaTalkStoryPicker
        {labels}
        {areas}
        query={normalizedQuery}
        storyHref={textHref}
        onOpenStory={openStory}
      />
    {:else}
      <StoryGroupRows
        {labels}
        {groups}
        query={normalizedQuery}
        linkSingles={storyType === "special"}
        storyHref={textHref}
        onOpenStory={openStory}
      />
    {/if}
  {/if}
</section>

<dialog
  bind:this={modeDialog}
  class="modal"
  aria-labelledby="story-mode-dialog-title"
  onclose={() => (pendingStoryId = null)}
>
  <div
    class="modal-box max-w-md rounded-2xl border border-(--archive-border-subtle) bg-(--archive-surface-overlay)"
  >
    <h3 id="story-mode-dialog-title" class="text-lg font-bold text-(--archive-text-strong)">
      {labels.modeDialogTitle}
    </h3>
    <div class="mt-4 grid gap-2.5 sm:grid-cols-2">
      {#each modeChoices as choice (choice.mode)}
        <button
          type="button"
          class={`flex min-h-11 flex-col items-start gap-1 rounded-2xl border border-(--archive-border-subtle) bg-(--archive-surface-default) p-3.5 text-start transition-colors duration-150 hover:border-primary/50 motion-reduce:transition-none ${focusRing}`}
          onclick={() => chooseMode(choice.mode)}
        >
          <span class="flex items-center gap-2 font-semibold text-(--archive-text-strong)">
            <Icon icon={choice.icon} class="size-5 text-primary" aria-hidden="true" />
            {choice.title}
          </span>
          <span class="text-xs/5 text-(--archive-text-muted)">{choice.description}</span>
        </button>
      {/each}
    </div>
    <div class="mt-4 flex flex-wrap items-center justify-between gap-3">
      <label
        class="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-(--archive-text-default)"
      >
        <input
          type="checkbox"
          class="checkbox checkbox-sm checkbox-primary"
          bind:checked={rememberChoice}
        />
        {labels.rememberChoice}
      </label>
      <form method="dialog">
        <button class={`btn btn-outline min-h-11 border-(--archive-border-subtle) ${focusRing}`}
          >{labels.cancel}</button
        >
      </form>
    </div>
  </div>
  <form method="dialog" class="modal-backdrop">
    <button aria-label={labels.cancel}></button>
  </form>
</dialog>

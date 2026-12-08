<script lang="ts">
  import { type ComponentProps, type Snippet } from "svelte";
  import { getTablistTargetIndex } from "#lib/a11y/tablist.js";
  import type { MissionFamily, MissionResourceBoxDetail } from "#lib/domain/mission.js";
  import type { SupportedRegion } from "#lib/domain/regions.js";
  import RewardItem from "#lib/components/shared/RewardItem.svelte";
  import ViewAllLink from "#lib/components/shared/ViewAllLink.svelte";
  import { missionFamilies } from "#lib/domain/mission.js";
  import { getRewardItemIcon } from "#lib/domain/reward-item.js";
  import CatalogueFrame from "./CatalogueFrame.svelte";
  import CharacterAvatar from "#lib/components/shared/CharacterAvatar.svelte";

  export type MissionCatalogueItem = {
    key: string;
    sentence: string;
    requirementLabel?: string | null;
    targetUnavailableLabel?: string | null;
    character?: { id: number; name: string; imageSrc: string | null } | null;
    rewards?: {
      detail: Pick<
        MissionResourceBoxDetail,
        "resourceType" | "resourceId" | "resourceAssetbundleName"
      >;
      label: string;
      quantityLabel: string | null;
    }[];
  };
  export type MissionCatalogueGroup = {
    family: MissionFamily;
    label: string;
    countLabel: string;
    /** Overview only: the header's "View all" control, and its accessible name. */
    browseLabel?: string;
    browseAriaLabel?: string;
    /** Overview groups load independently; omitted means ready. */
    status?: "loading" | "ready" | "error";
    statusLabel?: string;
    items: MissionCatalogueItem[];
  };
  let {
    groups,
    catalogueKey,
    countLabel = null,
    loadingGroupCount = 3,
    overview = false,
    rewardsLabel,
    region,
    familyLabel,
    selectedFamily = null,
    getFamilyLabel,
    onFamilyChange,
    hasNext = false,
    isLoadingMore = false,
    loadMoreLabel,
    loadingMoreLabel,
    loadMoreError = null,
    onLoadMore,
    onRetryLoadMore,
    filters,
    groupBody,
    content,
    ...frame
  }: Omit<
    ComponentProps<typeof CatalogueFrame>,
    "children" | "empty" | "loadingPlaceholder" | "controls" | "pageIdentity"
  > & {
    groups: MissionCatalogueGroup[];
    catalogueKey: string;
    /** Under the page title, such as the number of missions across every family. */
    countLabel?: string | null;
    loadingGroupCount?: number;
    overview?: boolean;
    rewardsLabel: string;
    region: SupportedRegion;
    familyLabel: string;
    selectedFamily?: MissionFamily | null;
    getFamilyLabel: (family: MissionFamily | null) => string;
    onFamilyChange: (family: MissionFamily | null) => void;
    hasNext?: boolean;
    isLoadingMore?: boolean;
    loadMoreLabel: string;
    loadingMoreLabel: string;
    loadMoreError?: string | null;
    onLoadMore?: () => void;
    onRetryLoadMore?: () => void;
    /** Extra controls under the family tabs, such as the Character Missions picker. */
    filters?: Snippet;
    /** Replaces the default item list inside a family's section. */
    groupBody?: Snippet<[MissionCatalogueGroup]>;
    /** Replaces the group list, for families rendered as a single custom view. */
    content?: Snippet;
  } = $props();

  let sentinel: HTMLDivElement | null = $state(null);
  const familyOptions: (MissionFamily | null)[] = [null, ...missionFamilies];
  // The results field is the tabpanel of the family tabs.
  const resultsId = "mission-results";
  const familyTabId = (family: MissionFamily | null): string =>
    `mission-family-tab-${family ?? "all"}`;
  // Arrow keys, Home, and End choose the neighbouring family at once; the navigation keeps
  // focus, so focus follows the chosen tab.
  const handleFamilyKeydown = (event: KeyboardEvent, index: number): void => {
    const nextIndex = getTablistTargetIndex(event.key, index, familyOptions.length);
    if (nextIndex === null) return;
    event.preventDefault();
    const next = familyOptions[nextIndex] ?? null;
    selectFamily(next);
  };
  // Choosing a family from a tab, a key, or a family's "View all" moves focus to its tab,
  // because the navigation keeps the page and the control that was used may leave it.
  const selectFamily = (family: MissionFamily | null): void => {
    onFamilyChange(family);
    document.getElementById(familyTabId(family))?.focus();
  };
  // A reward without an icon already shows its name in its chip.
  const hasRewardIcon = (
    detail: NonNullable<MissionCatalogueItem["rewards"]>[number]["detail"]
  ) => {
    try {
      return getRewardItemIcon({ resourceRarity: null, ...detail }, region) !== null;
    } catch {
      return false;
    }
  };

  $effect(() => {
    if (
      !sentinel ||
      !hasNext ||
      isLoadingMore ||
      loadMoreError ||
      !onLoadMore ||
      typeof IntersectionObserver === "undefined"
    ) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) onLoadMore?.();
      },
      { rootMargin: "240px" }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  });

  // Row and list classes shared by the loaded lists and their loading placeholders.
  const MEMBER_LIST_CLASS =
    "divide-y divide-(--archive-border-subtle) border-t border-(--archive-border-subtle) lg:grid lg:grid-cols-2 lg:gap-x-8 lg:divide-y-0";
  const MEMBER_ROW_CLASS =
    "grid min-w-0 gap-3 py-3 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] md:gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(12rem,1fr)] lg:border-b lg:border-(--archive-border-subtle) lg:py-4";
  const PREVIEW_LIST_CLASS =
    "divide-y divide-(--archive-border-subtle) border-t border-(--archive-border-subtle)";
  const PREVIEW_ROW_CLASS =
    "grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-2.5 text-sm";
</script>

{#snippet heading(group: MissionCatalogueGroup)}
  <div class="flex min-w-0 items-center justify-between gap-3">
    <h2
      class="flex min-w-0 flex-wrap items-baseline gap-x-2 text-base font-semibold text-(--archive-text-strong)"
    >
      <span class="wrap-anywhere">{group.label}</span>
      {#if overview && group.countLabel}
        <span class="text-xs font-normal text-(--archive-text-muted) tabular-nums"
          >{group.countLabel}</span
        >
      {/if}
    </h2>
    {#if overview && group.browseLabel}
      <!-- Stays usable while the family loads; it opens the family's tab. -->
      <ViewAllLink
        label={group.browseLabel}
        ariaLabel={group.browseAriaLabel ?? null}
        onclick={() => selectFamily(group.family)}
      />
    {:else if group.status === "loading"}
      <span class="skeleton h-4 w-20 shrink-0 rounded" aria-hidden="true"></span>
    {:else}
      <span class="shrink-0 text-sm wrap-anywhere text-(--archive-text-muted) tabular-nums">
        {group.countLabel}
      </span>
    {/if}
  </div>
{/snippet}

{#snippet members(group: MissionCatalogueGroup)}
  <ul class={MEMBER_LIST_CLASS}>
    {#each group.items as item (item.key)}
      <li class={MEMBER_ROW_CLASS}>
        <div class="min-w-0 space-y-2">
          <h3 class="text-base font-medium wrap-anywhere text-(--archive-text-strong)">
            {item.sentence}
          </h3>
          {#if item.character}
            <div class="flex min-w-0 items-center gap-2 text-sm">
              <CharacterAvatar
                src={item.character.imageSrc}
                characterId={item.character.id}
                label={item.character.name}
                variant="xs"
                decorative
              />
              <span class="min-w-0 wrap-anywhere">{item.character.name}</span>
            </div>
          {/if}
          {#if item.requirementLabel}<p
              class="text-sm wrap-anywhere text-(--archive-text-muted) tabular-nums"
            >
              {item.requirementLabel}
            </p>{/if}
          {#if item.targetUnavailableLabel}<p class="text-sm wrap-anywhere text-warning">
              {item.targetUnavailableLabel}
            </p>{/if}
        </div>
        {#if item.rewards?.length}
          <ul
            aria-label={rewardsLabel}
            class="min-w-0 space-y-1 text-sm wrap-anywhere text-(--archive-text-muted) tabular-nums"
          >
            {#each item.rewards as reward, index (index)}<li>
                <RewardItem
                  detail={reward.detail}
                  {region}
                  label={reward.label}
                  quantityLabel={reward.quantityLabel}
                />
              </li>{/each}
          </ul>
        {/if}
      </li>
    {/each}
  </ul>
{/snippet}

<!-- An overview row: the goal, the names of the rewards shown as icons under it, and the
     reward chips at the end. The icons carry each reward's name and quantity, so the names
     line is hidden from assistive technology; a reward without an icon shows its name in its
     chip, so the line leaves it out. -->
{#snippet previewRows(group: MissionCatalogueGroup)}
  <ul class={PREVIEW_LIST_CLASS}>
    {#each group.items as item (item.key)}
      {@const iconNames = (item.rewards ?? [])
        .filter((reward) => hasRewardIcon(reward.detail))
        .map((reward) => reward.label)}
      <li class={PREVIEW_ROW_CLASS}>
        <div class="min-w-0">
          <p class="wrap-anywhere text-(--archive-text-default)">{item.sentence}</p>
          {#if iconNames.length}
            <p class="mt-0.5 text-xs wrap-anywhere text-(--archive-text-muted)" aria-hidden="true">
              {iconNames.join(" · ")}
            </p>
          {/if}
        </div>
        {#if item.rewards?.length}
          <ul
            aria-label={rewardsLabel}
            class="flex max-w-40 flex-wrap justify-end gap-1 tabular-nums"
          >
            {#each item.rewards as reward, index (index)}<li>
                <RewardItem
                  detail={reward.detail}
                  {region}
                  label={reward.label}
                  quantityLabel={reward.quantityLabel}
                />
              </li>{/each}
          </ul>
        {/if}
      </li>
    {/each}
  </ul>
{/snippet}

{#snippet pageIdentity()}
  <div class="flex flex-col gap-1">
    <h1 class="text-2xl font-bold text-(--archive-text-strong)">{frame.labels.title}</h1>
    {#if countLabel}
      <p class="text-sm text-(--archive-text-muted) tabular-nums">{countLabel}</p>
    {/if}
  </div>
  <div
    role="tablist"
    aria-label={familyLabel}
    class="tabs tabs-border flex-nowrap overflow-x-auto border-b border-(--archive-border-subtle)"
    data-swipe-region-skip
  >
    {#each familyOptions as family, index (family ?? "all")}
      {@const active = selectedFamily === family}
      <button
        id={familyTabId(family)}
        type="button"
        role="tab"
        aria-selected={active}
        aria-controls={resultsId}
        tabindex={active ? 0 : -1}
        class={`tab min-h-11 shrink-0 px-4 font-semibold ${active ? "tab-active text-(--archive-text-strong)" : "text-(--archive-text-muted)"}`}
        onclick={() => onFamilyChange(family)}
        onkeydown={(event) => handleFamilyKeydown(event, index)}
      >
        {getFamilyLabel(family)}
      </button>
    {/each}
  </div>
{/snippet}

<CatalogueFrame
  {...frame}
  empty={!content && groups.length === 0}
  {pageIdentity}
  {filters}
  {resultsId}
  resultsLabelledBy={familyTabId(selectedFamily)}
>
  {#snippet loadingPlaceholder()}
    <div class="flex flex-col gap-4">
      {#each Array.from({ length: loadingGroupCount }) as _, index (index)}
        <!-- A family card: the heading row, then mission rows like the loaded list. -->
        <div class="content-card-shell min-w-0 rounded-2xl p-4">
          <div class="flex items-center justify-between gap-3 pb-4">
            <div class="skeleton h-5 w-40 max-w-1/2 rounded"></div>
            <div class="skeleton h-4 w-20 max-w-1/3 rounded"></div>
          </div>
          <div class={MEMBER_LIST_CLASS}>
            {#each ["w-4/5", "w-3/5", "w-2/3", "w-3/4"] as width (width)}
              <div class={MEMBER_ROW_CLASS}>
                <div class="space-y-2">
                  <div class="skeleton h-5 rounded {width}"></div>
                  <div class="skeleton h-4 w-1/3 rounded"></div>
                </div>
                <div class="skeleton h-5 w-28 rounded"></div>
              </div>
            {/each}
          </div>
        </div>
      {/each}
    </div>
  {/snippet}
  {#key catalogueKey}
    {#if content}
      {@render content()}
    {:else}
      <div class={overview ? "grid min-w-0 gap-4 lg:grid-cols-3" : "flex min-w-0 flex-col gap-4"}>
        {#each groups as group (group.family)}
          <!-- A group with its own body (the character missions tiles) sits straight in the
               results area; every other group keeps its card. -->
          <section
            class={!overview && groupBody
              ? "min-w-0"
              : "content-card-shell min-w-0 rounded-2xl p-4"}
            aria-busy={group.status === "loading" ? "true" : undefined}
          >
            <div class="pb-4">{@render heading(group)}</div>
            {#if overview}
              {#if group.status === "loading"}
                <p role="status" class="sr-only">{group.statusLabel}</p>
                <div class={PREVIEW_LIST_CLASS} aria-hidden="true">
                  {#each ["w-4/5", "w-3/5", "w-2/3", "w-3/4"] as width (width)}
                    <!-- One preview row: the goal beside its reward chips. -->
                    <div class={PREVIEW_ROW_CLASS}>
                      <div class="skeleton h-5 rounded {width}"></div>
                      <div class="skeleton h-7 w-16 rounded-lg"></div>
                    </div>
                  {/each}
                </div>
              {:else if group.status === "error"}
                <div
                  class="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-(--archive-border-subtle) py-3"
                >
                  <p role="alert" class="text-sm text-error">{group.statusLabel}</p>
                  {#if frame.onRetry}
                    <button
                      type="button"
                      class="btn btn-link min-h-11 px-0"
                      onclick={frame.onRetry}
                    >
                      {frame.labels.retry}
                    </button>
                  {/if}
                </div>
              {:else if group.items.length}
                {@render previewRows(group)}
              {/if}
            {:else if groupBody}
              {@render groupBody(group)}
            {:else}
              {@render members(group)}
            {/if}
          </section>
        {/each}

        {#if !overview}
          {#if loadMoreError}
            <div
              class="flex flex-col items-center justify-center gap-3 p-4 text-center"
              role="status"
            >
              <p class="text-sm text-error">{loadMoreError}</p>
              {#if onRetryLoadMore}
                <button type="button" class="btn min-h-11" onclick={onRetryLoadMore}>
                  {frame.labels.retry}
                </button>
              {/if}
            </div>
          {:else if hasNext}
            <div
              bind:this={sentinel}
              class="flex min-h-20 items-center justify-center gap-3 p-4 text-sm text-(--archive-text-muted)"
              role="status"
              aria-live="polite"
            >
              {#if isLoadingMore}
                <span class="loading loading-spinner loading-sm" aria-hidden="true"></span>
                <span>{loadingMoreLabel}</span>
              {:else if onLoadMore}
                <button type="button" class="btn min-h-11" onclick={onLoadMore}>
                  {loadMoreLabel}
                </button>
              {:else}
                <span>{loadMoreLabel}</span>
              {/if}
            </div>
          {/if}
        {/if}
      </div>
    {/if}
  {/key}
</CatalogueFrame>

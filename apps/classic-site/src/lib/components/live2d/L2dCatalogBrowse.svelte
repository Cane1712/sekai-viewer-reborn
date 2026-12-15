<!-- Character names load from `/live2d/api/characters` the first time the dialog opens. -->
<script lang="ts">
  import { resolve } from "$app/paths";
  import { Dialog, Tabs } from "@platform/ui-classic";
  import Icon from "@iconify/svelte";
  import type { Live2dCatalogSummaryModel } from "#media-lab/lib/live2d/catalog-route-data.js";
  import {
    applyLive2dCharacterOverrides,
    getLive2dCharacterTypeKey,
    type Live2dCharacterOverride,
    type Live2dCharacterType
  } from "#media-lab/lib/live2d/character-grouping.js";
  import { localCharacterAvatarUrl } from "#media-lab/lib/story/character-avatar.js";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import { groupLive2dModels, type Live2dBrowseGroup } from "#classic/live2d/l2d-browse-groups.js";
  import { withBase } from "#classic/paths.js";

  type CharacterOption = {
    id: number | null;
    characterType?: string | null;
    name: string | null;
  };
  type Payload = {
    characters: readonly CharacterOption[];
    overrides: readonly Live2dCharacterOverride[];
  };

  type Props = {
    open: boolean;
    models: readonly Live2dCatalogSummaryModel[];
    region: string;
    currentModelId: string | null;
  };

  let { open = $bindable(false), models, region, currentModelId }: Props = $props();

  const text = getClassicText();
  const translate = $derived(text.t);
  const tf = $derived(text.tf);

  let payload = $state<Payload | null>(null);
  let status = $state<"idle" | "loading" | "ready" | "error">("idle");
  let selectedType = $state<string>("game_character");
  let selectedGroupId = $state<string | null>(null);

  const load = async (): Promise<void> => {
    status = "loading";
    try {
      const response = await fetch(
        withBase(`/live2d/api/characters?region=${encodeURIComponent(region)}`)
      );
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      payload = (await response.json()) as Payload;
      status = "ready";
    } catch {
      status = "error";
    }
  };

  $effect(() => {
    if (open && status === "idle") void load();
  });

  const typeGroups = $derived(
    groupLive2dModels(
      applyLive2dCharacterOverrides(models, payload?.overrides),
      payload?.characters ?? []
    )
  );
  const activeType = $derived(
    typeGroups.find((group) => group.key === selectedType) ?? typeGroups[0]
  );
  // The model on screen opens its own character; otherwise the last choice or the first group.
  const activeGroup = $derived.by(() => {
    const groups = activeType?.groups ?? [];
    return (
      groups.find((group) => group.id === selectedGroupId) ??
      (selectedGroupId === null && currentModelId
        ? groups.find((group) => group.models.some((model) => model.id === currentModelId))
        : undefined) ??
      groups[0]
    );
  });
  const tabs = $derived(
    typeGroups.map((group) => ({
      value: group.key,
      label: translate(`live2d.modelSelector.characterType.${group.key}`)
    }))
  );

  const groupLabel = (group: Live2dBrowseGroup<Live2dCatalogSummaryModel>): string =>
    group.name ??
    (group.characterId
      ? `#${group.characterId}`
      : translate("live2d.modelSelector.characterGroupUncategorized"));

  // Local busts exist only for game characters 1-26; other groups show an icon.
  const avatarUrl = (group: Live2dBrowseGroup<Live2dCatalogSummaryModel>): string | null => {
    if (getLive2dCharacterTypeKey(group.characterType) !== "game_character") return null;
    const id = Number(group.characterId);
    return Number.isSafeInteger(id) ? localCharacterAvatarUrl(id) : null;
  };

  const typeKey = (value: string): Live2dCharacterType => value as Live2dCharacterType;
</script>

<Dialog bind:open title={translate("l2d.browse.title")} maxWidth="md" fullWidth dividers>
  {#if status === "error"}
    <div class="cv-alert cv-alert--error" role="alert">
      <span class="cv-alert__icon"><Icon icon="mdi:alert-circle-outline" aria-hidden="true" /></span
      >
      <div class="cv-alert__message">{translate("l2d.catalog.error")}</div>
      <span class="cv-alert__action">
        <button type="button" class="cv-button cv-button--small" onclick={() => void load()}
          >{translate("shared.action.tryAgain")}</button
        >
      </span>
    </div>
  {:else if status !== "ready"}
    <div class="flex flex-col gap-2" role="status" aria-live="polite">
      <span class="sr-only">{translate("live2d.modelSelector.title")}</span>
      <span class="cv-skeleton cv-skeleton--rectangular block h-12" aria-hidden="true"></span>
      <span class="cv-skeleton cv-skeleton--rectangular block h-40" aria-hidden="true"></span>
    </div>
  {:else if !activeType}
    <p class="cv-body2 cv-text-secondary" role="status">
      {translate("live2d.modelSelector.empty")}
    </p>
  {:else}
    <Tabs
      {tabs}
      value={activeType.key}
      onchange={(value) => {
        selectedType = typeKey(String(value));
        selectedGroupId = null;
      }}
      idPrefix="l2d-browse-type"
      variant="scrollable"
      ariaLabel={translate("live2d.modelSelector.characterNavigation")}
    />
    <div
      id={`l2d-browse-type-panel-${activeType.key}`}
      role="tabpanel"
      aria-labelledby={`l2d-browse-type-tab-${activeType.key}`}
      class="flex flex-col gap-3 pt-3"
    >
      <ul
        class="flex flex-wrap gap-2"
        aria-label={translate(`live2d.modelSelector.characterType.${activeType.key}`)}
      >
        {#each activeType.groups as group (group.id)}
          {@const src = avatarUrl(group)}
          <li>
            <button
              type="button"
              class="cv-chip cv-chip--clickable"
              aria-pressed={activeGroup?.id === group.id}
              onclick={() => (selectedGroupId = group.id)}
            >
              {#if src}
                <img class="cv-chip__avatar" {src} alt="" loading="lazy" />
              {:else}
                <span class="cv-chip__icon"
                  ><Icon icon="mdi:account-circle" aria-hidden="true" /></span
                >
              {/if}
              <span class="cv-chip__label"
                >{groupLabel(group)}
                <span class="cv-text-secondary" aria-hidden="true">{group.models.length}</span>
                <span class="sr-only"
                  >{tf("live2d.modelSelector.modelCount", { count: group.models.length })}</span
                ></span
              >
            </button>
          </li>
        {/each}
      </ul>
      {#if activeGroup}
        <h3 class="cv-subtitle1 cv-bold">
          {groupLabel(activeGroup)}
          <span class="cv-body2 cv-text-secondary"
            >{tf("live2d.modelSelector.modelCount", { count: activeGroup.models.length })}</span
          >
        </h3>
        <ul class="cv-list cv-list--dense grid md:grid-cols-2">
          {#each activeGroup.models as model (model.id)}
            <li>
              <a
                class="cv-list-item-button cv-list-item-button--dense cv-link-plain"
                href={resolve("/(classic)/live2d/[modelId]", { modelId: model.id })}
                aria-current={model.id === currentModelId ? "page" : undefined}
                onclick={() => (open = false)}
              >
                <span class="cv-list-item-text">
                  <span class="cv-list-item-text__primary break-all">{model.modelName}</span>
                  <span class="cv-list-item-text__secondary break-all">{model.modelBase}</span>
                </span>
              </a>
            </li>
          {/each}
        </ul>
      {/if}
    </div>
  {/if}
  {#snippet actions()}
    <button type="button" class="cv-button" onclick={() => (open = false)}
      >{translate("shared.action.close")}</button
    >
  {/snippet}
</Dialog>

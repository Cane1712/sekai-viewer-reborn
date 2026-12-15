<!-- Data, grouping and character names are Reborn's, from the same streamed load read without
     cookies. -->
<script lang="ts">
  import "#classic/icons/routes/live2d.js";
  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { page } from "$app/state";
  import Icon from "@iconify/svelte";
  import { Tabs, TextField } from "@platform/ui-classic";
  import { onMount } from "svelte";
  import type { Live2dCatalogSummary } from "#media-lab/lib/live2d/catalog-route-data.js";
  import {
    applyLive2dCharacterOverrides,
    getLive2dCharacterGroupKey,
    getLive2dCharacterTypeKey,
    type Live2dCharacterOverride,
    type Live2dCharacterType
  } from "#media-lab/lib/live2d/character-grouping.js";
  import { DEFAULT_PRIMARY_REGION } from "#media-lab/lib/region-selection.svelte.js";
  import { localCharacterAvatarUrl } from "#media-lab/lib/story/character-avatar.js";
  import CircularProgress from "#classic/components/classic/CircularProgress.svelte";
  import ClassicPage from "#classic/components/classic/ClassicPage.svelte";
  import ClassicSection from "#classic/components/classic/ClassicSection.svelte";
  import L2dViewer from "#classic/components/live2d/L2dViewer.svelte";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import { readSavedRegion } from "#classic/settings/classic-settings.svelte.js";
  import type { PageData } from "./$types";

  type CharacterOption = {
    id: number | string | null;
    characterType?: string | null;
    name?: string;
  };
  type CatalogModel = Extract<Live2dCatalogSummary, { status: "ready" }>["models"][number];
  type CharacterPayload = {
    characters: readonly CharacterOption[];
    overrides: readonly Live2dCharacterOverride[];
  };
  type Group = {
    id: string;
    characterId: string | null;
    characterType: string | null;
    name?: string;
    models: CatalogModel[];
  };

  let { data }: { data: PageData } = $props();

  const text = getClassicText();
  const t = $derived(text.t);
  const tf = $derived(text.tf);

  // The server names the characters in `?region=` or the default region.
  onMount(() => {
    const saved = readSavedRegion();
    if (page.url.searchParams.get("region") === null && saved !== DEFAULT_PRIMARY_REGION) {
      const url = new URL(page.url.href);
      url.searchParams.set("region", saved);
      void goto(url, { replace: true, reset: false });
    }
  });

  let catalog = $state<Live2dCatalogSummary | null>(null);
  let characterOptions = $state<readonly CharacterOption[]>([]);
  let models = $state<readonly CatalogModel[]>([]);

  $effect(() => {
    let cancelled = false;
    catalog = null;
    models = [];
    characterOptions = [];
    // Streamed: still promises during the first render, whatever the generated type says.
    void Promise.resolve(
      data.catalog as unknown as Live2dCatalogSummary | PromiseLike<Live2dCatalogSummary>
    ).then(
      (next) => {
        if (cancelled) return;
        catalog = next;
        if (next.status !== "ready") return;
        models = next.models;
        void Promise.resolve(
          data.characters as unknown as CharacterPayload | PromiseLike<CharacterPayload>
        ).then(
          (characters) => {
            if (cancelled) return;
            models = applyLive2dCharacterOverrides(next.models, characters?.overrides);
            characterOptions = characters?.characters ?? [];
          },
          () => undefined
        );
      },
      () => {
        if (!cancelled) catalog = { status: "error", reason: "request failed", models: [] };
      }
    );
    return () => {
      cancelled = true;
    };
  });

  const metadata = (model: CatalogModel, key: "characterId" | "characterType"): string | null => {
    const value = (model as CatalogModel & Record<string, unknown>)[key];
    return typeof value === "string" || typeof value === "number" ? String(value) : null;
  };

  let searchQuery = $state("");
  const query = $derived(searchQuery.trim().toLocaleLowerCase());
  const matchingModels = $derived(
    query ? models.filter((model) => model.modelName.toLocaleLowerCase().includes(query)) : models
  );

  const groups = $derived.by((): Group[] => {
    if (catalog?.status !== "ready") return [];
    const byId: Record<string, Group> = {};
    const order: string[] = [];
    const add = (group: Group): Group => {
      if (!byId[group.id]) order.push(group.id);
      byId[group.id] = group;
      return group;
    };
    for (const option of characterOptions) {
      if (option.id === null || option.id === undefined) continue;
      const characterId = String(option.id);
      const characterType = option.characterType ?? null;
      add({
        id: getLive2dCharacterGroupKey(characterId, characterType),
        characterId,
        characterType,
        name: option.name,
        models: []
      });
    }
    for (const model of matchingModels) {
      const characterId = metadata(model, "characterId");
      const characterType = metadata(model, "characterType");
      const id = getLive2dCharacterGroupKey(characterId, characterType);
      const group = byId[id] ?? add({ id, characterId, characterType, models: [] });
      group.models.push(model);
    }
    return order.map((id) => byId[id]!).filter((group) => group.models.length > 0);
  });

  const typeOrder: readonly Live2dCharacterType[] = ["game_character", "sub_game_character", "mob"];
  const typeGroups = $derived(
    typeOrder
      .map((key) => ({
        key,
        groups: groups.filter((group) => getLive2dCharacterTypeKey(group.characterType) === key)
      }))
      .filter((typeGroup) => typeGroup.groups.length > 0)
  );
  let requestedType = $state<Live2dCharacterType>("game_character");
  const selectedType = $derived(
    typeGroups.find((typeGroup) => typeGroup.key === requestedType) ?? typeGroups[0]
  );
  let requestedGroupId = $state("");
  const selectedGroup = $derived(
    selectedType?.groups.find((group) => group.id === requestedGroupId) ?? selectedType?.groups[0]
  );
  const matchCount = $derived(groups.reduce((total, group) => total + group.models.length, 0));

  const groupLabel = (group: Group): string =>
    group.name?.trim() ||
    (group.characterId
      ? `#${group.characterId}`
      : t("live2d.modelSelector.characterGroupUncategorized"));
  // Local busts exist only for the game characters.
  const groupAvatar = (group: Group): string | null => {
    if (getLive2dCharacterTypeKey(group.characterType) !== "game_character") return null;
    const id = Number(group.characterId);
    return Number.isSafeInteger(id) ? localCharacterAvatarUrl(id) : null;
  };
  const tabs = $derived(
    typeGroups.map((typeGroup) => ({
      value: typeGroup.key,
      label: t(`live2d.modelSelector.characterType.${typeGroup.key}`)
    }))
  );
</script>

<ClassicPage title={t("live2d.kicker")} documentTitle={t("live2d.title")}>
  <ClassicSection title={t("l2d.picker.title")}>
    <L2dViewer modelList={data.catalog} modelId={null} catalog={null} />
  </ClassicSection>
  <ClassicSection title={t("live2d.modelSelector.title")}>
    <div class="flex flex-col gap-4" aria-busy={catalog === null}>
      {#if catalog?.status === "ready" && catalog.models.length > 0}
        <div class="flex flex-wrap items-center gap-4">
          <TextField
            label={t("live2d.modelSelector.search")}
            type="search"
            size="small"
            bind:value={searchQuery}
            class="w-full sm:w-72"
          />
          <span class="cv-typography cv-body2 cv-text-secondary tabular-nums" aria-live="polite">
            {query
              ? tf("live2d.modelSelector.matchCount", { count: matchCount })
              : tf("live2d.modelSelector.summary", { count: catalog.models.length })}
          </span>
        </div>
      {/if}

      {#if catalog === null}
        <div class="flex items-center gap-3" role="status">
          <CircularProgress size={24} />
          <span class="cv-typography cv-body2">{t("live2d.modelSelector.title")}</span>
        </div>
      {:else if catalog.status === "ready" && selectedType}
        <Tabs
          {tabs}
          value={selectedType.key}
          onchange={(value) => (requestedType = value as Live2dCharacterType)}
          idPrefix="live2d-type"
          variant="scrollable"
          divider
          ariaLabel={t("live2d.modelSelector.characterNavigation")}
        />
        <div
          id={`live2d-type-panel-${selectedType.key}`}
          role="tabpanel"
          aria-labelledby={`live2d-type-tab-${selectedType.key}`}
          class="flex min-w-0 flex-col gap-4"
        >
          <div
            class="flex flex-wrap gap-2"
            role="group"
            aria-label={tabs.find((tab) => tab.value === selectedType.key)?.label}
          >
            {#each selectedType.groups as group (group.id)}
              {@const active = selectedGroup?.id === group.id}
              {@const avatar = groupAvatar(group)}
              <button
                type="button"
                class={["cv-chip cv-chip--clickable", active && "cv-chip--primary"]}
                aria-pressed={active}
                onclick={() => (requestedGroupId = group.id)}
              >
                {#if avatar}
                  <img
                    class="cv-avatar cv-avatar--small"
                    src={avatar}
                    alt=""
                    width="24"
                    height="24"
                    loading="lazy"
                  />
                {/if}
                <span class="px-2">{groupLabel(group)} ({group.models.length})</span>
              </button>
            {/each}
          </div>
          {#if selectedGroup}
            <ul class="grid gap-2 md:grid-cols-2 lg:grid-cols-3" role="list">
              {#each selectedGroup.models as model (model.id)}
                <li class="min-w-0">
                  <a
                    class="cv-card cv-card--outlined flex items-center gap-2 p-3 hover:bg-(--cv-action-hover)"
                    href={resolve("/(classic)/live2d/[modelId]", { modelId: model.id })}
                  >
                    <span class="flex min-w-0 flex-1 flex-col">
                      <span class="cv-typography cv-subtitle1 break-all">{model.modelName}</span>
                      <code class="cv-typography cv-caption cv-text-secondary break-all">
                        {model.modelBase}
                      </code>
                    </span>
                    <Icon
                      icon="mdi:chevron-right"
                      class="size-5 shrink-0 opacity-60"
                      aria-hidden="true"
                    />
                  </a>
                </li>
              {/each}
            </ul>
          {/if}
        </div>
      {:else if catalog.status === "ready"}
        <p class="cv-typography cv-body2 cv-text-secondary" role="status">
          {query ? t("live2d.modelSelector.noMatch") : t("live2d.modelSelector.empty")}
        </p>
      {:else}
        <div class="cv-alert cv-alert--error" role="alert">
          <div>
            <p class="cv-bold">{t("errorPage.title")}</p>
            <p>{t("errorPage.description")}</p>
            <a
              class="cv-button cv-button--small mt-2"
              href={resolve("/(classic)/live2d")}
              data-sveltekit-reload
            >
              {t("shared.action.tryAgain")}
            </a>
          </div>
        </div>
      {/if}
    </div>
  </ClassicSection>
</ClassicPage>

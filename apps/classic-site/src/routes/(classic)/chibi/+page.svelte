<!-- Data and filtering are Reborn's (the same streamed load). -->
<script lang="ts">
  import "#classic/icons/routes/chibi.js";
  import { resolve } from "$app/paths";
  import { page } from "$app/state";
  import Icon from "@iconify/svelte";
  import { Tabs, TextField } from "@platform/ui-classic";
  import {
    describeChibiModelName,
    filterChibiModels,
    getChibiModelTitle,
    type ChibiCatalog,
    type ChibiCatalogModel
  } from "#media-lab/lib/chibi/chibi-catalog.js";
  import { localCharacterAvatarUrl } from "#media-lab/lib/story/character-avatar.js";
  import CircularProgress from "#classic/components/classic/CircularProgress.svelte";
  import ClassicPage from "#classic/components/classic/ClassicPage.svelte";
  import ClassicSection from "#classic/components/classic/ClassicSection.svelte";
  import ChibiSceneView from "#classic/components/chibi/ChibiSceneView.svelte";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import type { PageData } from "./$types";

  type CatalogSection = "characters" | "others";

  let { data }: { data: PageData } = $props();

  const text = getClassicText();
  const t = $derived(text.t);
  const tf = $derived(text.tf);

  let catalog = $state<ChibiCatalog | null>(null);
  $effect(() => {
    let cancelled = false;
    catalog = null;
    // Streamed: still a promise during the first render, whatever the generated type says.
    void Promise.resolve(data.catalog as unknown as ChibiCatalog | PromiseLike<ChibiCatalog>).then(
      (next) => {
        if (!cancelled) catalog = next;
      },
      () => {
        if (!cancelled) catalog = { status: "error" };
      }
    );
    return () => {
      cancelled = true;
    };
  });

  const readyCatalog = $derived(catalog?.status === "ready" ? catalog : null);
  let searchQuery = $state("");
  const matchingModels = $derived(
    filterChibiModels(readyCatalog?.models ?? [], searchQuery, readyCatalog?.characters)
  );
  const characterGroups = $derived(
    (readyCatalog?.characters ?? [])
      .map((character) => ({
        ...character,
        models: matchingModels.filter((model) => model.characterId === character.id)
      }))
      .filter((group) => group.models.length > 0)
  );
  const otherModels = $derived(matchingModels.filter((model) => model.characterId === null));
  const sections = $derived<CatalogSection[]>([
    ...(characterGroups.length > 0 ? (["characters"] as const) : []),
    ...(otherModels.length > 0 ? (["others"] as const) : [])
  ]);

  let requestedSection = $state<CatalogSection>("characters");
  const selectedSection = $derived(
    sections.includes(requestedSection) ? requestedSection : sections[0]
  );
  let requestedCharacterId = $state<number | null>(null);
  const selectedCharacter = $derived(
    characterGroups.find((group) => group.id === requestedCharacterId) ?? characterGroups[0]
  );
  const visibleModels = $derived(
    selectedSection === "characters" ? (selectedCharacter?.models ?? []) : otherModels
  );

  const tabs = $derived(
    sections.map((section) => ({
      value: section,
      label: t(`chibi.catalog.section.${section}`)
    }))
  );
  // Read once: the scene owns its list after the page opens.
  const presetModels = page.url.searchParams.getAll("model");

  const modelLabel = (model: ChibiCatalogModel): string =>
    model.characterId === null
      ? getChibiModelTitle(model.modelName)
      : describeChibiModelName(model.modelName).variant;
</script>

<ClassicPage title={t("chibi.kicker")} documentTitle={t("chibi.title")}>
  <ClassicSection title={t("chibi.classic.sceneTitle")}>
    <ChibiSceneView
      catalog={data.catalog}
      assetBase={data.assetBase}
      initialModels={presetModels}
    />
  </ClassicSection>
  <ClassicSection title={t("chibi.classic.listTitle")}>
    <div class="flex flex-col gap-4" aria-busy={catalog === null}>
      {#if readyCatalog && readyCatalog.models.length > 0}
        <div class="flex flex-wrap items-center gap-4">
          <TextField
            label={t("chibi.catalog.search")}
            type="search"
            size="small"
            bind:value={searchQuery}
            class="w-full sm:w-72"
          />
          <span class="cv-typography cv-body2 cv-text-secondary tabular-nums" aria-live="polite">
            {searchQuery.trim()
              ? tf("chibi.catalog.matchCount", { count: matchingModels.length })
              : tf("chibi.catalog.modelCount", { count: readyCatalog.models.length })}
          </span>
        </div>
      {/if}

      {#if catalog === null}
        <div class="flex items-center gap-3" role="status">
          <CircularProgress size={24} />
          <span class="cv-typography cv-body2">{t("chibi.catalog.loading")}</span>
        </div>
      {:else if readyCatalog && selectedSection}
        <Tabs
          {tabs}
          value={selectedSection}
          onchange={(value) => (requestedSection = value as CatalogSection)}
          idPrefix="chibi-section"
          variant="scrollable"
          divider
          ariaLabel={t("chibi.catalog.sectionNavigation")}
        />
        <div
          id={`chibi-section-panel-${selectedSection}`}
          role="tabpanel"
          aria-labelledby={`chibi-section-tab-${selectedSection}`}
          class="flex min-w-0 flex-col gap-4"
        >
          {#if selectedSection === "characters" && selectedCharacter}
            <div
              class="flex flex-wrap gap-2"
              role="group"
              aria-label={t("chibi.catalog.section.characters")}
            >
              {#each characterGroups as group (group.id)}
                {@const active = selectedCharacter.id === group.id}
                <button
                  type="button"
                  class={["cv-chip cv-chip--clickable", active && "cv-chip--primary"]}
                  aria-pressed={active}
                  onclick={() => (requestedCharacterId = group.id)}
                >
                  <img
                    class="cv-avatar cv-avatar--small"
                    src={localCharacterAvatarUrl(group.id)}
                    alt=""
                    width="24"
                    height="24"
                    loading="lazy"
                  />
                  <span class="px-2">{group.name} ({group.models.length})</span>
                </button>
              {/each}
            </div>
          {/if}
          <ul class="grid gap-2 md:grid-cols-2 lg:grid-cols-3" role="list">
            {#each visibleModels as model (model.modelName)}
              <li class="min-w-0">
                <a
                  class="cv-card cv-card--outlined flex items-center gap-2 p-3 hover:bg-(--cv-action-hover)"
                  href={resolve("/(classic)/chibi/[modelName]", { modelName: model.modelName })}
                >
                  <span class="flex min-w-0 flex-1 flex-col">
                    <span class="cv-typography cv-subtitle1 wrap-break-word">
                      {modelLabel(model)}
                      {#if model.family === "v2"}
                        <span class="cv-chip cv-chip--small cv-chip--primary cv-chip--outlined ms-1"
                          ><span class="px-2">{t("chibi.catalog.updatedModel")}</span></span
                        >
                      {/if}
                    </span>
                    <code class="cv-typography cv-caption cv-text-secondary break-all">
                      {model.modelName}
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
        </div>
      {:else if readyCatalog && searchQuery.trim()}
        <p class="cv-typography cv-body2 cv-text-secondary" role="status">
          {t("chibi.catalog.noMatch")}
        </p>
      {:else}
        {@const isError = catalog.status !== "ready"}
        <div class={["cv-alert", isError ? "cv-alert--error" : "cv-alert--info"]} role="alert">
          <div>
            <p class="cv-bold">
              {isError ? t("chibi.catalog.error.title") : t("chibi.catalog.empty.title")}
            </p>
            <p>
              {isError
                ? t("chibi.catalog.error.description")
                : t("chibi.catalog.empty.description")}
            </p>
            <a
              class="cv-button cv-button--small mt-2"
              href={resolve("/(classic)/chibi")}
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

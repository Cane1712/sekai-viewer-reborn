<!-- `/live2d` shows the picker alone; `/live2d/<id>` adds the model, its toolbar and stage. -->
<script lang="ts">
  import { goto, invalidateAll } from "$app/navigation";
  import { resolve } from "$app/paths";
  import Icon from "@iconify/svelte";
  import { Autocomplete, Switch, Tooltip } from "@platform/ui-classic";
  import { onMount, untrack } from "svelte";
  import type {
    Live2dCatalogSummary,
    Live2dCatalogSummaryModel,
    Live2dRouteModelDescriptor
  } from "#media-lab/lib/live2d/catalog-route-data.js";
  import { createLive2dModelLoader } from "#media-lab/lib/live2d/live2d-model-loader.js";
  import { attachLive2dModelInteractions } from "#media-lab/lib/live2d/live2d-model-interactions.js";
  import {
    createLive2dModelViewer,
    type Live2dModelViewer,
    type Live2dModelViewerState
  } from "#media-lab/lib/live2d/model-viewer.js";
  import L2dCatalogBrowse from "./L2dCatalogBrowse.svelte";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import {
    L2dDownloadError,
    packL2dModel,
    saveAs,
    toL2dLoadStep,
    toL2dModelOptions,
    toL2dPlayerModel,
    toL2dScreenshotName,
    type L2dPackStep
  } from "#classic/live2d/l2d-view.js";
  import { createL2dRuntime, type L2dParameterInfo } from "#classic/live2d/l2d-runtime.js";
  import { withBase } from "#classic/paths.js";
  import { readSavedRegion } from "#classic/settings/classic-settings.svelte.js";
  import type { Live2dVersionListPayload } from "#classic/live2d/catalog-extras.js";

  type ModelCatalog =
    | { status: "ready"; model: Live2dCatalogSummaryModel; descriptor: Live2dRouteModelDescriptor }
    | { status: string };

  type Props = {
    /** The picker's newest-per-costume list (streamed: a promise during the first render). */
    modelList: unknown;
    /** The route's model id; null on `/live2d`. */
    modelId: string | null;
    /** The route's model with its descriptor; null on `/live2d`. */
    catalog: ModelCatalog | null;
  };

  let { modelList, modelId, catalog: routeCatalog }: Props = $props();

  const text = getClassicText();
  const translate = $derived(text.t);
  const tf = $derived(text.tf);

  let catalog = $state<Live2dCatalogSummary | null>(null);
  let catalogFailed = $state(false);
  $effect(() => {
    const pending = modelList as Live2dCatalogSummary | PromiseLike<Live2dCatalogSummary>;
    let current = true;
    void Promise.resolve(pending).then(
      (summary) => {
        if (!current) return;
        catalog = summary;
        catalogFailed = summary.status !== "ready";
      },
      () => {
        if (current) catalogFailed = true;
      }
    );
    return () => {
      current = false;
    };
  });
  // Older model versions are fetched the first time the picker or the browse dialog is used, so
  // the page carries only the newest model per costume.
  let versionModels = $state.raw<readonly Live2dCatalogSummaryModel[]>([]);
  let versionsRequested = false;
  const loadVersions = async (): Promise<void> => {
    if (versionsRequested) return;
    versionsRequested = true;
    try {
      const response = await fetch(withBase("/live2d/api/models"));
      const payload = (await response.json()) as Live2dVersionListPayload;
      if (!response.ok || payload.status !== "ready") throw new Error(`HTTP ${response.status}`);
      versionModels = payload.models;
    } catch (error) {
      // The newest versions stay available; a later use of the picker tries again.
      versionsRequested = false;
      console.warn("Live2D model version list failed to load", error);
    }
  };

  const readyRoute = $derived(
    routeCatalog?.status === "ready"
      ? (routeCatalog as Extract<ModelCatalog, { status: "ready" }>)
      : null
  );
  const allModels = $derived.by((): readonly Live2dCatalogSummaryModel[] => {
    const models = catalog?.status === "ready" ? [...catalog.models, ...versionModels] : [];
    // A model opened by its address shows in the picker before the version list loads.
    const current = readyRoute?.model ?? null;
    if (current && !models.some((model) => model.id === current.id)) {
      models.push({ id: current.id, modelName: current.modelName, modelBase: current.modelBase });
    }
    return models;
  });
  const modelOptions = $derived(toL2dModelOptions(allModels));

  let browseOpen = $state(false);
  let browseRequested = $state(false);
  let region = $state("jp");
  const openBrowse = (): void => {
    void loadVersions();
    region = readSavedRegion();
    browseRequested = true;
    browseOpen = true;
  };

  // Follows the route's model and can be changed in the picker before Show.
  let selectedModelId = $derived<string | null>(modelId);

  const routeModel = $derived(readyRoute?.descriptor ?? null);
  const player = $derived(routeModel ? toL2dPlayerModel(routeModel) : null);

  let wrap = $state<HTMLDivElement | null>(null);
  let stageHost = $state<HTMLDivElement | null>(null);
  let viewer = $state.raw<Live2dModelViewer | null>(null);
  let stage = $state.raw<ReturnType<typeof createL2dRuntime>["stage"] | null>(null);
  let viewerState = $state<Live2dModelViewerState>({ status: "idle" });
  let loadedModelId: string | null = null;

  let selectedMotion = $state<string | null>(null);
  let selectedExpression = $state<string | null>(null);
  let parameters = $state<L2dParameterInfo[]>([]);
  let selectedParameter = $state<string | null>(null);
  let parameterValues = $state<Record<string, number>>({});
  let idle = $state(true);
  let paused = $state(false);
  let isFullscreen = $state(false);
  let fullscreenEnabled = $state(false);

  let packProgress = $state<{ progress: number; words: string } | null>(null);
  let downloadWarning = $state("");

  const ready = $derived(viewerState.status === "ready");
  const loadingProgress = $derived(viewerState.status === "loading" ? viewerState.progress : null);
  const progressView = $derived.by(() => {
    if (packProgress) return packProgress;
    if (loadingProgress === null) return null;
    return {
      progress: Math.round(loadingProgress * 100),
      words: translate(`l2d.load_progress.${toL2dLoadStep(loadingProgress)}`)
    };
  });

  const parameterOptions = $derived(parameters.map(({ id }) => ({ value: id, label: id })));
  const activeParameter = $derived(parameters.find(({ id }) => id === selectedParameter) ?? null);

  const resetControls = (): void => {
    selectedMotion = null;
    selectedExpression = null;
    selectedParameter = null;
    parameterValues = {};
    parameters = [];
    idle = true;
    paused = false;
  };

  const handleShow = (): void => {
    if (!selectedModelId) return;
    if (selectedModelId === modelId) {
      resetControls();
      void viewer?.reload();
      return;
    }
    void goto(resolve("/(classic)/live2d/[modelId]", { modelId: selectedModelId }));
  };

  onMount(() => {
    fullscreenEnabled = document.fullscreenEnabled === true;
    const onFullscreenChange = (): void => {
      isFullscreen = document.fullscreenElement !== null && document.fullscreenElement === wrap;
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", onFullscreenChange);
  });

  // The stage exists only once a model is chosen; create the viewer with it.
  $effect(() => {
    const host = stageHost;
    if (!host) return;
    const created = untrack(() => {
      const access = createL2dRuntime();
      return {
        viewer: createLive2dModelViewer(createLive2dModelLoader(host, { runtime: access.runtime })),
        stage: access.stage
      };
    });
    const mountedViewer = created.viewer;
    const detachInteractions = attachLive2dModelInteractions(host, mountedViewer);
    let active = true;
    const resize = (): void => {
      if (!active) return;
      const { clientWidth, clientHeight } = host;
      if (clientWidth > 0 && clientHeight > 0) void mountedViewer.resize(clientWidth, clientHeight);
    };
    const unsubscribe = mountedViewer.subscribe((next) => {
      viewerState = next;
      if (next.status === "ready") {
        resize();
        parameters = created.stage.getParameters();
        void mountedViewer.setIdle(untrack(() => idle));
      }
    });
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(resize);
    observer?.observe(host);
    viewer = mountedViewer;
    stage = created.stage;
    loadedModelId = null;

    return () => {
      active = false;
      observer?.disconnect();
      detachInteractions();
      unsubscribe();
      viewer = null;
      stage = null;
      void mountedViewer.destroy();
    };
  });

  // SvelteKit reuses this page for another model; loading the new descriptor retires the old one.
  $effect(() => {
    const mountedViewer = viewer;
    const next = player;
    if (!mountedViewer) return;
    const nextId = next?.descriptor.modelId ?? null;
    if (loadedModelId === nextId) return;
    loadedModelId = nextId;
    untrack(() => {
      resetControls();
      downloadWarning = "";
      void mountedViewer.load(next?.descriptor ?? null);
    });
  });

  const toggleFullscreen = (): void => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void wrap?.requestFullscreen();
  };

  const handleScreenshot = async (): Promise<void> => {
    const image = await stage?.snapshot(2);
    if (image && routeModel) saveAs(image, toL2dScreenshotName(routeModel.modelName));
  };

  const handleReload = (): void => {
    selectedParameter = null;
    parameterValues = {};
    void viewer?.reload();
  };

  const togglePaused = async (): Promise<void> => {
    const next = !paused;
    if (await (next ? viewer?.pause() : viewer?.resume())) paused = next;
  };

  const zoomStage = (factor: number): void => {
    if (!stageHost) return;
    void viewer?.zoom(factor, stageHost.clientWidth / 2, stageHost.clientHeight / 2);
  };

  const handleIdleChange = (value: boolean): void => {
    idle = value;
    void viewer?.setIdle(value);
  };

  const handleParameterInput = (id: string, value: number): void => {
    if (stage?.setParameter(id, value)) parameterValues = { ...parameterValues, [id]: value };
  };

  const packWords = (step: L2dPackStep, done?: number, total?: number): string =>
    step === "download_motions"
      ? tf("l2d.pack_progress.download_motions", { done: done ?? 0, total: total ?? 0 })
      : translate(`l2d.pack_progress.${step}`);

  const handleDownload = async (): Promise<void> => {
    if (!routeModel || packProgress) return;
    downloadWarning = "";
    packProgress = { progress: 0, words: packWords("generate_metadata") };
    try {
      const { zip, skippedMotions } = await packL2dModel({
        source: routeModel,
        fetch: (url) => fetch(url),
        onProgress: (progress, step, done, total) => {
          packProgress = { progress, words: packWords(step, done, total) };
        }
      });
      saveAs(
        new Blob([zip as BlobPart], { type: "application/zip" }),
        `${routeModel.modelName}.zip`
      );
      if (skippedMotions > 0)
        downloadWarning = tf("l2d.download.skipped", { skipped: skippedMotions });
    } catch (error) {
      console.warn("Live2D model download failed", error);
      downloadWarning =
        error instanceof L2dDownloadError
          ? translate("l2d.download.modelFailed")
          : translate("l2d.download.failed");
    } finally {
      packProgress = null;
    }
  };
</script>

<div class="cv-alert cv-alert--warning my-2" role="status">
  <span class="cv-alert__icon"><Icon icon="mdi:alert-outline" aria-hidden="true" /></span>
  <div class="cv-alert__message">{translate("l2d.betaIndicator")}</div>
</div>
{#if downloadWarning}
  <div class="cv-alert cv-alert--warning my-2" role="alert">
    <span class="cv-alert__icon"><Icon icon="mdi:alert-outline" aria-hidden="true" /></span>
    <div class="cv-alert__message">{downloadWarning}</div>
  </div>
{/if}
{#if catalogFailed}
  <div class="cv-alert cv-alert--error my-2" role="alert">
    <span class="cv-alert__icon"><Icon icon="mdi:alert-circle-outline" aria-hidden="true" /></span>
    <div class="cv-alert__message">{translate("l2d.catalog.error")}</div>
    <span class="cv-alert__action">
      <button type="button" class="cv-button cv-button--small" onclick={() => void invalidateAll()}
        >{translate("shared.action.tryAgain")}</button
      >
    </span>
  </div>
{/if}

<div class="grid grid-cols-12 items-center gap-2" data-l2d-picker>
  <div
    class="col-span-8 sm:col-span-9 md:col-span-7 lg:col-span-5"
    onfocusin={() => void loadVersions()}
  >
    <Autocomplete
      bind:value={selectedModelId}
      options={modelOptions}
      label={translate("l2d.select.model")}
      size="small"
      fullWidth
      disabled={catalog === null && !catalogFailed}
      noOptionsText={translate("l2d.select.noOptions")}
      clearLabel={translate("shared.action.clear")}
      openLabel={translate("l2d.select.open")}
      closeLabel={translate("shared.action.close")}
    />
  </div>
  <div class="col-span-4 flex items-center gap-1 sm:col-span-3 md:col-span-2">
    <button
      type="button"
      class="cv-button cv-button--contained"
      disabled={!selectedModelId || progressView !== null}
      onclick={handleShow}>{translate("l2d.show")}</button
    >
    <!-- Loaded on first use. -->
    <Tooltip title={translate("l2d.browse.title")}>
      <button
        type="button"
        class="cv-icon-button"
        aria-label={translate("l2d.browse.title")}
        aria-haspopup="dialog"
        disabled={catalog?.status !== "ready"}
        onclick={openBrowse}
      >
        <Icon icon="mdi:account-group" aria-hidden="true" />
      </button>
    </Tooltip>
  </div>
</div>

{#if browseRequested && catalog?.status === "ready"}
  <L2dCatalogBrowse bind:open={browseOpen} models={allModels} {region} currentModelId={modelId} />
{/if}

{#if progressView}
  <div class="cv-container-content" data-l2d-progress>
    <p class="cv-body1">{progressView.words}</p>
    <div
      class="cv-linear-progress"
      role="progressbar"
      aria-label={progressView.words}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={progressView.progress}
    >
      <span
        class="cv-linear-progress__bar"
        style:transform={`translateX(-${100 - progressView.progress}%)`}
      ></span>
    </div>
  </div>
{/if}

{#if routeCatalog && routeCatalog.status !== "ready"}
  <div class="cv-alert cv-alert--error my-2" role="alert">
    <span class="cv-alert__icon"><Icon icon="mdi:alert-circle-outline" aria-hidden="true" /></span>
    <div class="cv-alert__message">{translate("l2d.model.unavailable")}</div>
  </div>
{:else if viewerState.status === "error" || viewerState.status === "unavailable"}
  <div class="cv-alert cv-alert--error my-2" role="alert">
    <span class="cv-alert__icon"><Icon icon="mdi:alert-circle-outline" aria-hidden="true" /></span>
    <div class="cv-alert__message">{translate("l2d.model.error")}</div>
    <div class="cv-alert__action">
      <button type="button" class="cv-button cv-button--small" onclick={handleReload}
        >{translate("shared.action.tryAgain")}</button
      >
    </div>
  </div>
{/if}

{#if routeModel}
  <div
    bind:this={wrap}
    class={[
      "l2d-wrap my-4 flex flex-col items-center gap-4",
      isFullscreen && "l2d-wrap--fullscreen"
    ]}
  >
    {#if ready && !packProgress}
      <div
        class="cv-paper cv-elevation-1 cv-toolbar w-full flex-wrap gap-2 py-2"
        role="toolbar"
        aria-label={translate("l2d.toolbar")}
        data-l2d-toolbar
      >
        <div class="flex flex-wrap items-center">
          <Tooltip title={translate("l2d.tooltip.download")}>
            <button
              type="button"
              class="cv-icon-button"
              aria-label={translate("l2d.tooltip.download")}
              onclick={handleDownload}
            >
              <Icon icon="mdi:cloud-download" aria-hidden="true" />
            </button>
          </Tooltip>
          <Tooltip title={translate("l2d.tooltip.fullscreen")}>
            <button
              type="button"
              class="cv-icon-button"
              aria-label={translate("l2d.tooltip.fullscreen")}
              aria-pressed={isFullscreen}
              disabled={!fullscreenEnabled}
              onclick={toggleFullscreen}
            >
              <Icon
                icon={isFullscreen ? "mdi:fullscreen-exit" : "mdi:fullscreen"}
                aria-hidden="true"
              />
            </button>
          </Tooltip>
          <Tooltip title={translate("l2d.tooltip.shot")}>
            <button
              type="button"
              class="cv-icon-button"
              aria-label={translate("l2d.tooltip.shot")}
              onclick={handleScreenshot}
            >
              <Icon icon="mdi:camera" aria-hidden="true" />
            </button>
          </Tooltip>
          <Tooltip title={translate("l2d.tooltip.reset")}>
            <button
              type="button"
              class="cv-icon-button"
              aria-label={translate("l2d.tooltip.reset")}
              onclick={handleReload}
            >
              <Icon icon="mdi:restart" aria-hidden="true" />
            </button>
          </Tooltip>
          <Tooltip title={translate(paused ? "l2d.tooltip.resume" : "shared.action.pause")}>
            <button
              type="button"
              class="cv-icon-button"
              aria-label={translate(paused ? "l2d.tooltip.resume" : "shared.action.pause")}
              aria-pressed={paused}
              onclick={() => void togglePaused()}
            >
              <Icon icon={paused ? "mdi:play" : "mdi:pause"} aria-hidden="true" />
            </button>
          </Tooltip>
          <Tooltip title={translate("live2d.modelViewer.stage.zoomIn")}>
            <button
              type="button"
              class="cv-icon-button"
              aria-label={translate("live2d.modelViewer.stage.zoomIn")}
              onclick={() => zoomStage(1.25)}
            >
              <Icon icon="mdi:magnify-plus" aria-hidden="true" />
            </button>
          </Tooltip>
          <Tooltip title={translate("live2d.modelViewer.stage.zoomOut")}>
            <button
              type="button"
              class="cv-icon-button"
              aria-label={translate("live2d.modelViewer.stage.zoomOut")}
              onclick={() => zoomStage(0.8)}
            >
              <Icon icon="mdi:magnify-minus" aria-hidden="true" />
            </button>
          </Tooltip>
          <Tooltip title={translate("live2d.modelViewer.stage.resetView")}>
            <button
              type="button"
              class="cv-icon-button"
              aria-label={translate("live2d.modelViewer.stage.resetView")}
              onclick={() => void viewer?.resetView()}
            >
              <Icon icon="mdi:fit-to-page-outline" aria-hidden="true" />
            </button>
          </Tooltip>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <Autocomplete
            bind:value={selectedMotion}
            options={player?.motions ?? []}
            label={translate("l2d.select.motions")}
            size="small"
            class="l2d-select-wide"
            noOptionsText={translate("l2d.select.noOptions")}
            clearLabel={translate("shared.action.clear")}
            openLabel={translate("l2d.select.open")}
            closeLabel={translate("shared.action.close")}
          />
          <button
            type="button"
            class="cv-button cv-button--contained"
            disabled={!selectedMotion}
            onclick={() => selectedMotion && void viewer?.playMotion(selectedMotion)}
            >{translate("l2d.apply")}</button
          >
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <Autocomplete
            bind:value={selectedExpression}
            options={player?.expressions ?? []}
            label={translate("l2d.select.expressions")}
            size="small"
            class="l2d-select"
            noOptionsText={translate("l2d.select.noOptions")}
            clearLabel={translate("shared.action.clear")}
            openLabel={translate("l2d.select.open")}
            closeLabel={translate("shared.action.close")}
          />
          <button
            type="button"
            class="cv-button cv-button--contained"
            disabled={!selectedExpression}
            onclick={() => selectedExpression && void viewer?.playExpression(selectedExpression)}
            >{translate("l2d.apply")}</button
          >
        </div>
        {#if parameters.length > 0}
          <div class="flex flex-col gap-1">
            <Autocomplete
              bind:value={selectedParameter}
              options={parameterOptions}
              label={translate("l2d.select.parameters")}
              size="small"
              class="l2d-select"
              noOptionsText={translate("l2d.select.noOptions")}
              clearLabel={translate("shared.action.clear")}
              openLabel={translate("l2d.select.open")}
              closeLabel={translate("shared.action.close")}
            />
            {#if activeParameter}
              <input
                class="cv-slider"
                type="range"
                min={activeParameter.min}
                max={activeParameter.max}
                step="0.1"
                value={parameterValues[activeParameter.id] ?? activeParameter.value}
                aria-label={activeParameter.id}
                oninput={(event) =>
                  handleParameterInput(activeParameter.id, Number(event.currentTarget.value))}
              />
            {/if}
          </div>
        {/if}
        <Switch
          checked={idle}
          label={translate("l2d.select.idle_animation")}
          onchange={handleIdleChange}
        />
      </div>
    {/if}
    <div class="l2d-stage-box w-full">
      <div
        bind:this={stageHost}
        class="l2d-stage"
        data-live2d-stage={routeModel.modelId}
        role="img"
        aria-label={tf("l2d.stage", { name: routeModel.modelName })}
        aria-busy={viewerState.status === "loading"}
      ></div>
    </div>
    {#if ready}
      <p class="cv-caption">{translate("live2d.modelViewer.stage.gestureHint")}</p>
    {/if}
  </div>
{/if}

<style>
  .l2d-stage-box {
    display: flex;
    justify-content: center;
  }

  /* 4:3 portrait, or 16:9 on wide screens. */
  .l2d-stage {
    position: relative;
    width: 100%;
    aspect-ratio: 3 / 4;
    max-height: calc(100dvh - 96px);
    overflow: hidden;
    touch-action: none;
  }

  @media (min-width: 1536px) {
    .l2d-stage {
      aspect-ratio: 16 / 9;
    }
  }

  .l2d-stage :global(canvas) {
    display: block;
    width: 100%;
    height: 100%;
  }

  .l2d-wrap--fullscreen {
    margin: 0;
    padding: 16px;
    height: 100%;
    background-color: var(--cv-bg-default);
  }

  .l2d-wrap--fullscreen .l2d-stage-box {
    flex: 1;
    min-height: 0;
  }

  .l2d-wrap--fullscreen .l2d-stage {
    height: 100%;
    max-height: none;
    aspect-ratio: auto;
  }

  :global(.l2d-select-wide) {
    min-width: min(350px, 100%);
  }

  :global(.l2d-select) {
    min-width: min(250px, 100%);
  }
</style>

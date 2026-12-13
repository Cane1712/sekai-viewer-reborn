<script lang="ts">
  import { navigating } from "$app/state";
  import Icon from "@iconify/svelte";
  import { onMount, untrack } from "svelte";
  import { createI18nTranslator } from "#lib/i18n/runtime.js";
  import Live2dModelStudio from "#lib/components/Live2dModelStudio.svelte";
  import StudioHeader from "#lib/components/StudioHeader.svelte";
  import { createLive2dModelLoader } from "#lib/live2d/live2d-model-loader.js";
  import {
    attachLive2dModelInteractions,
    zoomLive2dStageStep,
    type Live2dZoomStep
  } from "#lib/live2d/live2d-model-interactions.js";
  import {
    createLive2dModelViewer,
    type Live2dModelDescriptor,
    type Live2dModelViewer,
    type Live2dModelViewerState
  } from "#lib/live2d/model-viewer.js";
  import type { Live2dRouteModelDescriptor } from "#lib/live2d/catalog-route-data.js";
  import { createPageTitle } from "#lib/page-title.js";
  import {
    focusRing,
    getStudioStatusPillClass,
    studioStageOverlayClass,
    type StudioStatusTone
  } from "#lib/styles/model-browser.js";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();

  const translate = $derived(createI18nTranslator(data.uiLocale, data.i18nMessages));
  const catalog = $derived(data.catalog);
  const model = $derived(catalog?.status === "ready" ? catalog.model : null);
  const descriptor = $derived(catalog?.status === "ready" ? catalog.descriptor : null);

  const toPlayerDescriptor = (
    source: Live2dRouteModelDescriptor | null
  ): Live2dModelDescriptor | null => {
    if (!source) return null;

    return {
      modelId: source.modelId,
      region: source.region,
      modelUrl: source.modelUrl,
      displayName: source.modelName,
      motions: source.motionSets.flatMap((set, setIndex) =>
        set.bodyMotions.map(({ id, url }, index) => ({
          id: `body-${setIndex}-${index}-${id.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 80)}`,
          url
        }))
      ),
      // Facial motion3 files use the adapter's parallel facial slot, not
      // Cubism's native exp3 expression API.
      expressions: source.motionSets.flatMap((set, setIndex) =>
        set.facialMotions.map(({ id, url }, index) => ({
          id: `face-${setIndex}-${index}-${id.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 80)}`,
          url
        }))
      )
    };
  };

  // Catalog filenames include dots and can repeat across sets. Give each option
  // a unique, path-safe viewer ID without changing its resolved asset URL.
  const playerDescriptor = $derived(toPlayerDescriptor(descriptor));
  const isLoading = $derived(navigating.to?.url.pathname.startsWith("/live2d/") ?? false);

  // Catalog readiness is not player readiness: controls wait for the resource.
  let selectedMotion = $state("");
  let selectedExpression = $state("");
  let idleMotion = $state(true);
  let paused = $state(false);

  let stageHost: HTMLDivElement;
  let viewer = $state.raw<Live2dModelViewer | null>(null);
  let viewerState = $state<Live2dModelViewerState>({ status: "idle" });
  let loadedModelId = $state<string | null>(null);

  const playerAdapter = $derived({
    controlsEnabled: viewerState.status === "ready",
    motions:
      viewerState.status === "ready" ? viewerState.descriptor.motions.map(({ id }) => id) : [],
    expressions:
      viewerState.status === "ready" ? viewerState.descriptor.expressions.map(({ id }) => id) : [],
    applyMotion: () => void viewer?.playMotion(selectedMotion),
    applyExpression: () => void viewer?.playExpression(selectedExpression),
    pause: async () => {
      if (!(await viewer?.pause())) return;
      paused = true;
    },
    resume: async () => {
      if (!(await viewer?.resume())) return;
      paused = false;
    },
    reset: () => void viewer?.reset(),
    reload: () => void viewer?.reload(),
    // The buttons drive the same viewer zoom and pan as the stage gestures.
    zoom: (step: Live2dZoomStep) => {
      if (viewer) zoomLive2dStageStep(stageHost, viewer, step);
    },
    resetView: () => void viewer?.resetView()
  });

  const isUnavailable = $derived(!descriptor || viewerState.status === "unavailable");
  const statusTone = $derived.by((): StudioStatusTone => {
    if (isUnavailable) return "unavailable";
    if (viewerState.status === "ready" || viewerState.status === "error") {
      return viewerState.status;
    }
    return "loading";
  });
  const statusLabels = $derived<Record<StudioStatusTone, string>>({
    loading: translate("live2d.modelViewer.status.loading"),
    ready: translate("live2d.modelViewer.status.ready"),
    unavailable: translate("live2d.modelViewer.status.unavailable"),
    error: translate("errorPage.title")
  });
  const stageStatus = $derived(statusLabels[statusTone]);

  onMount(() => {
    const mountedViewer = createLive2dModelViewer(createLive2dModelLoader(stageHost));
    const detachInteractions = attachLive2dModelInteractions(stageHost, mountedViewer);
    let active = true;
    const resize = () => {
      if (!active) return;
      const { clientWidth, clientHeight } = stageHost;
      if (clientWidth > 0 && clientHeight > 0) {
        void mountedViewer.resize(clientWidth, clientHeight);
      }
    };
    const unsubscribe = mountedViewer.subscribe((nextState) => {
      viewerState = nextState;
      if (nextState.status !== "ready") paused = false;
      // Earlier observations may have arrived before the resource was ready.
      if (nextState.status === "ready") resize();
    });
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(resize);
    observer?.observe(stageHost);
    if (!observer) window.addEventListener("resize", resize);
    viewer = mountedViewer;

    return () => {
      active = false;
      observer?.disconnect();
      if (!observer) window.removeEventListener("resize", resize);
      detachInteractions();
      unsubscribe();
      viewer = null;
      void mountedViewer.destroy();
    };
  });

  // SvelteKit may reuse this page for another model. Loading the new descriptor
  // retires/aborts the old resource through the controller's generation guard.
  $effect(() => {
    const mountedViewer = viewer;
    const nextDescriptor = playerDescriptor;
    if (!mountedViewer) return;
    if (loadedModelId === (nextDescriptor?.modelId ?? null)) return;
    loadedModelId = nextDescriptor?.modelId ?? null;
    selectedMotion = "";
    selectedExpression = "";
    untrack(() => void mountedViewer.load(nextDescriptor));
  });

  // Idle preferences must also be reapplied after each load/reload becomes ready.
  $effect(() => {
    if (viewerState.status === "ready") void viewer?.setIdle(idleMotion);
  });

  const studioLabels = $derived({
    controlsTitle: translate("live2d.modelViewer.controls.title"),
    motion: translate("live2d.modelViewer.controls.motion"),
    motionEmpty: translate("live2d.modelViewer.controls.motionEmpty"),
    expression: translate("live2d.modelViewer.controls.expression"),
    expressionEmpty: translate("live2d.modelViewer.controls.expressionEmpty"),
    noneLoaded: translate("live2d.modelViewer.controls.noneLoaded"),
    apply: translate("live2d.modelViewer.controls.apply"),
    pause: translate("shared.action.pause"),
    resume: translate("live2d.modelViewer.controls.resume"),
    idleBreath: translate("live2d.modelViewer.controls.idleBreath"),
    reload: translate("live2d.modelViewer.controls.reload"),
    reset: translate("live2d.modelViewer.controls.reset"),
    controlsHint: translate("live2d.modelViewer.controls.hint"),
    zoomIn: translate("live2d.modelViewer.stage.zoomIn"),
    zoomOut: translate("live2d.modelViewer.stage.zoomOut"),
    resetView: translate("live2d.modelViewer.stage.resetView"),
    gestureHint: translate("live2d.modelViewer.stage.gestureHint")
  });
  const title = $derived(model?.modelName ?? translate("live2d.modelViewer.title"));
</script>

<svelte:head>
  <title>
    {createPageTitle(model?.modelName, translate("live2d.title"))}
  </title>
</svelte:head>

<section
  aria-labelledby="live2d-model-viewer-title"
  aria-busy={isLoading}
  class="flex min-w-0 flex-col gap-4"
>
  <StudioHeader
    data-model-context
    breadcrumbLabel={translate("breadcrumbLabel")}
    backHref="/live2d"
    backLabel={translate("live2d.kicker")}
    {title}
    titleIsUiText={!model?.modelName}
    titleId="live2d-model-viewer-title"
    modelCode={model?.modelBase}
  >
    {#snippet status()}
      <span
        class={getStudioStatusPillClass(statusTone)}
        role="status"
        aria-label={`${translate("live2d.modelViewer.status.label")}: ${stageStatus}`}
      >
        <span class="size-1.5 rounded-full bg-current" aria-hidden="true"></span>
        {stageStatus}
      </span>
    {/snippet}
  </StudioHeader>

  {#if isLoading}
    <p role="status" class="text-sm text-(--archive-text-muted)">
      {translate("live2d.modelViewer.title")}…
    </p>
  {/if}

  {#if catalog?.status === "error"}
    <div class="alert alert-error alert-soft" role="alert">
      <Icon icon="mdi:alert-circle-outline" class="size-5 shrink-0" aria-hidden="true" />
      <div>
        <h2 class="font-semibold">
          {translate("live2d.modelSelector.title")} — {translate("errorPage.title")}
        </h2>
        <p class="mt-1 text-sm/6">{translate("errorPage.description")}</p>
      </div>
      <a
        href={`/live2d/${encodeURIComponent(data.identity.modelId)}`}
        data-sveltekit-reload
        class={`btn btn-outline min-h-11 ${focusRing}`}>{translate("shared.action.tryAgain")}</a
      >
    </div>
  {/if}

  {#if isUnavailable}
    <div class="alert alert-warning alert-soft" role="status">
      <Icon icon="mdi:progress-wrench" class="size-5 shrink-0" aria-hidden="true" />
      <div>
        <p class="font-semibold">
          {translate("live2d.modelViewer.status.unavailableTitle")}
        </p>
        <p class="text-sm/6 opacity-80">
          {translate("live2d.modelViewer.status.unavailableDescription")}
        </p>
      </div>
    </div>
  {/if}

  <Live2dModelStudio
    labels={studioLabels}
    controlsEnabled={playerAdapter.controlsEnabled}
    motions={playerAdapter.motions}
    expressions={playerAdapter.expressions}
    stage={modelStage}
    onApplyMotion={playerAdapter.applyMotion}
    onApplyExpression={playerAdapter.applyExpression}
    onPause={playerAdapter.pause}
    onResume={playerAdapter.resume}
    {paused}
    onReset={playerAdapter.reset}
    onReload={playerAdapter.reload}
    onZoomIn={() => playerAdapter.zoom("in")}
    onZoomOut={() => playerAdapter.zoom("out")}
    onResetView={playerAdapter.resetView}
    bind:selectedMotion
    bind:selectedExpression
    bind:idleMotion
  />
</section>

{#snippet modelStage()}
  <div
    class="absolute inset-0 overflow-hidden [&_canvas]:block [&_canvas]:size-full"
    bind:this={stageHost}
    data-live2d-stage={data.identity.modelId}
    data-model-id={data.identity.modelId}
    role="img"
    aria-label={title}
    aria-busy={viewerState.status === "loading"}
  ></div>
  {#if viewerState.status !== "ready"}
    <div class={studioStageOverlayClass}>
      <div class="flex max-w-sm flex-col items-center gap-3 text-center">
        <p class="text-sm/6" aria-hidden="true">{stageStatus}</p>
        {#if viewerState.status === "loading"}
          <progress
            class="progress progress-primary w-40 max-w-full"
            value={viewerState.progress}
            max="1"
            aria-label={translate("live2d.modelViewer.status.loading")}
          ></progress>
        {:else if viewerState.status === "error"}
          <p class="text-sm/6" role="alert">{translate("errorPage.description")}</p>
          <button
            type="button"
            class={`btn btn-outline min-h-11 ${focusRing}`}
            onclick={playerAdapter.reload}>{translate("shared.action.tryAgain")}</button
          >
        {/if}
      </div>
    </div>
  {/if}
{/snippet}

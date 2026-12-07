<script lang="ts">
  import Icon from "@iconify/svelte";
  import ChibiAnimationPicker from "#lib/components/ChibiAnimationPicker.svelte";
  import StudioHeader from "#lib/components/StudioHeader.svelte";
  import { getChibiModelTitle, pickDefaultChibiAnimation } from "#lib/chibi/chibi-catalog.js";
  import {
    ChibiAssetLoadError,
    createChibiPlayer,
    type ChibiModelResource,
    type ChibiPlayer
  } from "#lib/chibi/chibi-player.js";
  import { createChibiRuntimeFacade } from "#lib/chibi/chibi-spine-runtime.js";
  import { createI18nFormatter } from "#lib/i18n/formatter.js";
  import { createI18nTranslator } from "#lib/i18n/runtime.js";
  import { createPageTitle } from "#lib/page-title.js";
  import {
    focusRing,
    getStudioStatusPillClass,
    studioGridClass,
    studioStageCaptionClass,
    studioStageClass,
    studioStageOverlayClass
  } from "#lib/styles/model-browser.js";
  import type { PageData } from "./$types";

  type ViewerStatus = "loading" | "ready" | "unavailable" | "error";

  let { data }: { data: PageData } = $props();

  const translate = $derived(createI18nTranslator(data.uiLocale, data.i18nMessages));
  const tf = $derived(createI18nFormatter(data.uiLocale, translate));
  const title = $derived(getChibiModelTitle(data.descriptor.modelName));

  let stageHost = $state<HTMLDivElement>();
  let viewerStatus = $state<ViewerStatus>("loading");
  let animations = $state<readonly string[]>([]);
  let selectedAnimation = $state("");
  let attempt = $state(0);

  let player: ChibiPlayer | undefined;
  let resource: ChibiModelResource | undefined;

  // SvelteKit may reuse this page for another model, so the load follows the
  // descriptor; `attempt` reruns it for Retry.
  $effect(() => {
    const host = stageHost;
    const descriptor = data.descriptor;
    void attempt;
    if (!host) return;

    const controller = new AbortController();
    let loaded: ChibiModelResource | undefined;
    viewerStatus = "loading";
    animations = [];
    selectedAnimation = "";
    player ??= createChibiPlayer(createChibiRuntimeFacade());
    player.load(descriptor, host, controller.signal).then(
      (next) => {
        if (controller.signal.aborted) {
          next.destroy();
          return;
        }
        loaded = next;
        resource = next;
        try {
          const defaultAnimation = pickDefaultChibiAnimation(next.animations);
          if (defaultAnimation) next.setAnimation(defaultAnimation);
          animations = next.animations;
          selectedAnimation = defaultAnimation;
          viewerStatus = "ready";
        } catch {
          viewerStatus = "error";
        }
      },
      (cause: unknown) => {
        if (controller.signal.aborted) return;
        // The asset host has no atlas for some catalog names. A missing family
        // skeleton is an outage instead, so it stays a retryable error.
        const hasNoAtlas =
          cause instanceof ChibiAssetLoadError && cause.asset === "atlas" && cause.status === 404;
        viewerStatus = hasNoAtlas ? "unavailable" : "error";
      }
    );

    return () => {
      controller.abort();
      loaded?.destroy();
      if (resource === loaded) resource = undefined;
    };
  });

  $effect(() => {
    const host = stageHost;
    if (!host) return;

    const resize = () => {
      const { clientWidth, clientHeight } = host;
      if (clientWidth > 0 && clientHeight > 0) resource?.resize(clientWidth, clientHeight);
    };
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(resize);
    observer?.observe(host);
    if (!observer) window.addEventListener("resize", resize);

    return () => {
      observer?.disconnect();
      if (!observer) window.removeEventListener("resize", resize);
    };
  });

  const selectAnimation = (animation: string) => {
    if (resource?.setAnimation(animation)) selectedAnimation = animation;
  };

  const statusLabels = $derived<Record<ViewerStatus, string>>({
    loading: translate("chibi.viewer.status.loading"),
    ready: translate("chibi.viewer.status.ready"),
    unavailable: translate("chibi.viewer.status.unavailable"),
    error: translate("chibi.viewer.status.error")
  });
  const pickerLabels = $derived({
    title: translate("chibi.viewer.animation.title"),
    filterLabel: translate("chibi.viewer.animation.filterLabel"),
    filterPlaceholder: translate("chibi.viewer.animation.filterPlaceholder"),
    noMatches: translate("chibi.viewer.animation.noMatches"),
    count: (count: number) => tf("chibi.viewer.animation.count", { count })
  });
</script>

<svelte:head>
  <title>{createPageTitle(title, translate("chibi.title"))}</title>
</svelte:head>

<section
  aria-labelledby="chibi-viewer-title"
  aria-busy={viewerStatus === "loading"}
  class="flex min-w-0 flex-col gap-4"
>
  <StudioHeader
    breadcrumbLabel={translate("breadcrumbLabel")}
    backHref="/chibi"
    backLabel={translate("chibi.kicker")}
    {title}
    titleId="chibi-viewer-title"
    modelCode={data.descriptor.modelName}
  >
    {#snippet status()}
      <span
        class={getStudioStatusPillClass(viewerStatus)}
        data-testid="chibi-viewer-status"
        data-status={viewerStatus}
      >
        <span class="size-1.5 rounded-full bg-current" aria-hidden="true"></span>
        {statusLabels[viewerStatus]}
      </span>
    {/snippet}
  </StudioHeader>

  <div class={studioGridClass}>
    <div class={studioStageClass}>
      <div
        class="absolute inset-0 overflow-hidden [&_canvas]:block [&_canvas]:size-full"
        bind:this={stageHost}
        role="img"
        aria-label={title}
      ></div>
      {#if viewerStatus === "ready" && selectedAnimation}
        <div class="pointer-events-none absolute inset-x-3 bottom-3 flex">
          <p class={`flex gap-1.5 ${studioStageCaptionClass}`}>
            <span>{pickerLabels.title}</span>
            <span class="font-mono break-all text-(--archive-text-strong)">{selectedAnimation}</span
            >
          </p>
        </div>
      {/if}
      {#if viewerStatus !== "ready"}
        <div class={studioStageOverlayClass}>
          <div class="flex max-w-sm flex-col items-center gap-3 text-center">
            {#if viewerStatus === "loading"}
              <span class="loading loading-md loading-spinner text-primary" aria-hidden="true"
              ></span>
              <p class="text-sm/6" role="status">{statusLabels.loading}</p>
            {:else if viewerStatus === "unavailable"}
              <Icon icon="mdi:progress-wrench" class="size-6" aria-hidden="true" />
              <div role="status">
                <p class="font-semibold">{translate("chibi.viewer.unavailable.title")}</p>
                <p class="mt-1 text-sm/6 text-(--archive-text-muted)">
                  {translate("chibi.viewer.unavailable.description")}
                </p>
              </div>
              <a href="/chibi" class={`btn min-h-11 btn-outline ${focusRing}`}
                >{translate("chibi.backToChibi")}</a
              >
            {:else}
              <Icon icon="mdi:alert-circle-outline" class="size-6" aria-hidden="true" />
              <div role="alert">
                <p class="font-semibold">{translate("chibi.viewer.error.title")}</p>
                <p class="mt-1 text-sm/6 text-(--archive-text-muted)">
                  {translate("chibi.viewer.error.description")}
                </p>
              </div>
              <button
                type="button"
                class={`btn min-h-11 btn-outline ${focusRing}`}
                onclick={() => (attempt += 1)}>{translate("shared.action.tryAgain")}</button
              >
            {/if}
          </div>
        </div>
      {/if}
    </div>

    <ChibiAnimationPicker
      {animations}
      selected={selectedAnimation}
      labels={pickerLabels}
      disabled={viewerStatus !== "ready"}
      onSelect={selectAnimation}
    />
  </div>
</section>

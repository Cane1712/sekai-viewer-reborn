<script lang="ts">
  import Icon from "@iconify/svelte";
  import { PlaceholderImage } from "@platform/ui-shell";
  import { onDestroy, untrack, type Snippet } from "svelte";
  import { ImageRetryController, STATIC_ASSET_RETRY_POLICY } from "@platform/ui-shell/image-retry";
  import { hydration } from "#lib/hydration.js";
  import {
    STAGE_BACKDROP_CLASS,
    STAGE_BACKDROP_FRAME_CLASS,
    STAGE_BOTTOM_SCRIM_CLASS,
    STAGE_CARD_CLASS,
    STAGE_CONTENT_ART_CLASS,
    STAGE_CONTENT_CLASS,
    STAGE_GALLERY_BUTTON_CLASS,
    STAGE_LOGO_CLASS,
    STAGE_SCRIM_CLASS
  } from "#lib/styles/stage-card.js";

  export type DetailHeroStageArt = {
    /** Large art drawn behind the text column. */
    backdrop: string;
    /** Tried when the backdrop fails. */
    backdropFallback?: string;
    /** Logo at the top of the text column (event and gacha). */
    logo?: string;
    /** The backdrop's intrinsic size, when known. */
    width?: number;
    height?: number;
    /** `object-position` utilities that keep the subject clear of the text. */
    positionClass?: string;
  };

  /**
   * The detail-page hero "stage", after the home page's current-event card: a rounded card
   * whose art fills it behind a start-side text column over a token scrim (flipped in RTL),
   * with the art as a block above the text on phones. Without art, or once the backdrop
   * has finally failed, it is the same card without a backdrop: `children` receives
   * whether the art is shown, and the caller lays out its fallback with `contentClass`.
   * A logo that fails is left out and the art stays.
   */
  let {
    titleId,
    testId,
    art = null,
    backdropAction = null,
    gallery = null,
    contentClass = STAGE_CONTENT_CLASS,
    artContentClass = `${STAGE_CONTENT_CLASS} ${STAGE_CONTENT_ART_CLASS}`,
    scrimClass = STAGE_SCRIM_CLASS,
    children
  }: {
    titleId: string;
    testId?: string;
    art?: DetailHeroStageArt | null;
    /** Makes the backdrop a button, e.g. to open the art in the image preview. */
    backdropAction?: { label: string; onclick: () => void } | null;
    /** The gallery button in the top inline-end corner. */
    gallery?: { label: string; onclick: () => void } | null;
    /** The content layout used when no art is shown. */
    contentClass?: string;
    /** The content layout used while the art is shown. */
    artContentClass?: string;
    /** The scrim over the art. */
    scrimClass?: string;
    /** Receives whether the art is shown. */
    children: Snippet<[boolean]>;
  } = $props();

  // Seeded once; the pre-effect keeps them on the current sources.
  const backdropRetry = untrack(
    () =>
      new ImageRetryController(
        art?.backdrop ?? "",
        art?.backdropFallback,
        STATIC_ASSET_RETRY_POLICY
      )
  );
  const logoRetry = untrack(
    () => new ImageRetryController(art?.logo ?? "", undefined, STATIC_ASSET_RETRY_POLICY)
  );

  $effect.pre(() => {
    backdropRetry.setSources(art?.backdrop ?? "", art?.backdropFallback, STATIC_ASSET_RETRY_POLICY);
    logoRetry.setSources(art?.logo ?? "", undefined, STATIC_ASSET_RETRY_POLICY);
  });

  const showArt = $derived(Boolean(art) && !backdropRetry.imageFailed);
  const showLogo = $derived(showArt && Boolean(art?.logo) && !logoRetry.imageFailed);

  onDestroy(() => {
    backdropRetry.dispose();
    logoRetry.dispose();
  });

  // A backdrop the server already painted stays visible over the placeholder, before and
  // through hydration; one created during a client navigation, or a retry, fades in over it.
  const paintedByServer = typeof window === "undefined" || hydration.active;
  const serverRequestKey = untrack(() => backdropRetry.requestKey);
  const backdropShown = $derived(
    backdropRetry.imageLoaded || (paintedByServer && backdropRetry.requestKey === serverRequestKey)
  );

  const fadeClass = (loaded: boolean): string =>
    `transition-opacity duration-280 ease-out motion-reduce:transition-none in-data-low-motion:transition-none ${loaded ? "opacity-100" : "opacity-0"}`;
</script>

{#snippet backdropLayers()}
  {#if !backdropRetry.imageLoaded}
    <div class="skeleton absolute inset-0 rounded-none" aria-hidden="true"></div>
  {/if}
  {#key backdropRetry.requestKey}
    {@const snapshot = backdropRetry.requestSnapshot}
    <img
      src={backdropRetry.requestUrl}
      alt=""
      width={art?.width}
      height={art?.height}
      decoding="async"
      fetchpriority="high"
      class={`size-full object-cover ${art?.positionClass ?? ""} ${fadeClass(backdropShown)}`}
      onload={() => snapshot && backdropRetry.handleImageLoad(snapshot)}
      onerror={() => snapshot && backdropRetry.handleImageError(snapshot)}
      {@attach (image) => {
        if (snapshot) backdropRetry.syncCompleteImage(image, snapshot);
      }}
    />
  {/key}
  <div class={scrimClass}></div>
  <div class={STAGE_BOTTOM_SCRIM_CLASS}></div>
{/snippet}

<section class={STAGE_CARD_CLASS} aria-labelledby={titleId} data-testid={testId}>
  {#if showArt}
    {#if backdropAction}
      <!-- The text column lets clicks through its empty space, so the art stays reachable. -->
      <button
        type="button"
        class={`${STAGE_BACKDROP_FRAME_CLASS} block cursor-zoom-in overflow-hidden rounded-t-3xl focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-(--archive-focus-ring) md:rounded-3xl`}
        aria-label={backdropAction.label}
        onclick={backdropAction.onclick}
        data-testid="detail-hero-backdrop"
      >
        {@render backdropLayers()}
      </button>
    {:else}
      <div class={STAGE_BACKDROP_CLASS} aria-hidden="true" data-testid="detail-hero-backdrop">
        {@render backdropLayers()}
      </div>
    {/if}
  {/if}

  {#if gallery && showArt}
    <button
      type="button"
      class={`${STAGE_GALLERY_BUTTON_CLASS} absolute inset-e-3 top-3 z-10`}
      onclick={gallery.onclick}
    >
      <Icon icon="mdi:view-grid-outline" class="size-4" aria-hidden="true" />
      {gallery.label}
    </button>
  {/if}

  <div
    class={showArt
      ? `${artContentClass} ${backdropAction ? "pointer-events-none *:pointer-events-auto" : ""}`
      : contentClass}
  >
    {#if showLogo}
      {#key logoRetry.requestKey}
        {@const snapshot = logoRetry.requestSnapshot}
        <PlaceholderImage
          src={logoRetry.requestUrl}
          alt=""
          width="600"
          height="300"
          decoding="async"
          class={STAGE_LOGO_CLASS}
          onload={() => snapshot && logoRetry.handleImageLoad(snapshot)}
          onerror={() => snapshot && logoRetry.handleImageError(snapshot)}
          {@attach (image: Element) => {
            if (snapshot && image instanceof HTMLImageElement) {
              logoRetry.syncCompleteImage(image, snapshot);
            }
          }}
          data-testid="detail-hero-logo"
        />
      {/key}
    {/if}
    {@render children(showArt)}
  </div>

  {#if gallery && !showArt}
    <div class="flex justify-end px-4 pb-4 md:px-8 md:pb-6">
      <button type="button" class={STAGE_GALLERY_BUTTON_CLASS} onclick={gallery.onclick}>
        <Icon icon="mdi:view-grid-outline" class="size-4" aria-hidden="true" />
        {gallery.label}
      </button>
    </div>
  {/if}
</section>

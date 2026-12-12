<script lang="ts">
  import Icon from "@iconify/svelte";
  import { onDestroy, tick, untrack } from "svelte";
  import AssetImage from "./asset-image.svelte";
  import type { GalleryDialogProps } from "./gallery-dialog.types";
  import {
    chevronLeftIcon,
    chevronRightIcon,
    closeIcon,
    downloadIcon,
    openInNewIcon
  } from "./icons";
  import { ImageRetryController, STATIC_ASSET_RETRY_POLICY } from "./image-retry/index";

  /**
   * A modal gallery of named images: a large view of the selected image with previous and
   * next buttons (and the arrow keys, in reading direction), a thumbnail strip to jump to
   * any image, and per-image download and open-in-new-window links. The body only renders
   * while the dialog is open, so a closed gallery fetches nothing.
   */
  let {
    open = $bindable(false),
    title,
    eyebrow,
    items,
    loading = false,
    formatOptions = [],
    labels,
    retryPolicy = STATIC_ASSET_RETRY_POLICY
  }: GalleryDialogProps = $props();

  const uid = $props.id();
  const titleId = `${uid}-title`;
  let dialog: HTMLDialogElement | null = $state(null);
  let strip: HTMLUListElement | null = $state(null);
  let downloadMenu: HTMLDetailsElement | null = $state(null);
  // Set when Escape closed the download menu, so the dialog's own cancel ignores that press.
  let escapeClosedMenu = false;
  let selectedIndex = $state(0);

  const count = $derived(items.length);
  const index = $derived(count === 0 ? 0 : Math.min(selectedIndex, count - 1));
  const selected = $derived(items[index] ?? null);

  // Seeded once; the pre-effect keeps it on the selected image.
  const imageRetry = untrack(
    () => new ImageRetryController(selected?.src ?? "", selected?.fallbackSrc, retryPolicy)
  );
  $effect.pre(() => {
    imageRetry.setSources(selected?.src ?? "", selected?.fallbackSrc, retryPolicy);
  });
  onDestroy(() => imageRetry.dispose());

  const normalizedFormats = $derived(
    Array.from(new Set(formatOptions.map((format) => format.trim().toLowerCase()).filter(Boolean)))
  );
  const replaceExtension = (value: string, extension: string): string =>
    value.replace(/(\.[a-z0-9]+)(?=([?#].*)?$)/i, `.${extension}`);
  const currentSrc = $derived(imageRetry.currentSrc);
  const imageReady = $derived(imageRetry.imageLoaded && !imageRetry.imageFailed);
  const imageFailed = $derived(imageRetry.imageFailed);

  // A failed image keeps its download and open controls in place, disabled, so focus stays.
  $effect(() => {
    if (imageFailed && downloadMenu) downloadMenu.open = false;
  });

  $effect(() => {
    if (!dialog) return;
    if (open) {
      if (!dialog.open) {
        selectedIndex = 0;
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  });

  const select = async (nextIndex: number): Promise<void> => {
    if (count === 0) return;
    selectedIndex = (nextIndex + count) % count;
    if (downloadMenu) downloadMenu.open = false;
    await tick();
    strip
      ?.querySelector<HTMLElement>('[aria-current="true"]')
      ?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  };

  const closeDownloadMenu = (): void => {
    if (!downloadMenu) return;
    downloadMenu.open = false;
    downloadMenu.querySelector("summary")?.focus();
  };

  const handleKeydown = (event: KeyboardEvent): void => {
    if (event.key === "Escape" && downloadMenu?.open) {
      // Escape closes only the download menu, not the dialog.
      event.preventDefault();
      escapeClosedMenu = true;
      closeDownloadMenu();
      return;
    }
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey)
      return;
    if (count < 2 || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) return;
    // Arrow keys inside the download menu keep their own meaning.
    if ((event.target as Element | null)?.closest?.("details")) return;
    const rtl = dialog ? getComputedStyle(dialog).direction === "rtl" : false;
    const forward = (event.key === "ArrowRight") !== rtl;
    event.preventDefault();
    void select(index + (forward ? 1 : -1));
  };

  const controlClass = "btn btn-square size-11 border-base-content/10 bg-base-100/90 shadow-sm";
  const disabledClass = "aria-disabled:cursor-not-allowed aria-disabled:opacity-50";
</script>

<dialog
  bind:this={dialog}
  class="modal"
  aria-labelledby={titleId}
  onclose={() => {
    open = false;
  }}
  oncancel={(event) => {
    if (escapeClosedMenu || downloadMenu?.open) {
      event.preventDefault();
      escapeClosedMenu = false;
      closeDownloadMenu();
    }
  }}
  onkeydown={handleKeydown}
>
  <div
    class="modal-box flex max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] max-w-5xl flex-col gap-0 overflow-hidden p-0 sm:max-h-[calc(100dvh-2rem)] sm:w-[calc(100%-2rem)]"
  >
    <header
      class="flex shrink-0 items-start justify-between gap-4 border-b border-base-content/10 p-4 sm:px-6"
    >
      <div class="min-w-0">
        {#if eyebrow}
          <p class="text-xs font-semibold tracking-[0.18em] text-primary uppercase">{eyebrow}</p>
        {/if}
        <h2 id={titleId} class="mt-1 truncate text-lg font-semibold sm:text-xl">{title}</h2>
      </div>
      <form method="dialog" class="shrink-0">
        <button type="submit" class={controlClass} aria-label={labels.close} title={labels.close}>
          <Icon icon={closeIcon} class="size-5" aria-hidden="true" />
        </button>
      </form>
    </header>

    {#if open}
      <div class="flex min-h-0 flex-col gap-3 overflow-y-auto p-3 sm:p-5">
        {#if loading || !selected}
          <div
            class="relative flex h-[min(56dvh,36rem)] flex-col items-center justify-center gap-3 overflow-hidden rounded-box bg-base-200/50 px-6 text-center text-sm text-base-content/65"
            role="status"
            data-testid="gallery-dialog-state"
          >
            {#if loading}
              <div class="skeleton absolute inset-0 rounded-[inherit]" aria-hidden="true"></div>
              <span class="relative font-medium">{labels.loading}</span>
            {:else}
              <Icon icon="mdi:file-remove-outline" class="size-10 opacity-75" aria-hidden="true" />
              <span class="font-medium">{labels.empty}</span>
            {/if}
          </div>
        {:else}
          <div
            class="relative flex h-[min(56dvh,36rem)] items-center justify-center overflow-hidden rounded-box bg-base-200/50"
            data-testid="gallery-dialog-stage"
          >
            {#if !imageRetry.imageLoaded && !imageRetry.imageFailed}
              <div class="skeleton absolute inset-0 rounded-[inherit]" aria-hidden="true"></div>
            {/if}
            {#if imageRetry.imageFailed}
              <div
                class="flex flex-col items-center justify-center gap-3 px-6 text-center text-sm text-base-content/65"
                data-testid="gallery-dialog-failed"
              >
                <Icon
                  icon="mdi:file-remove-outline"
                  class="size-10 opacity-75"
                  aria-hidden="true"
                />
                <span class="font-medium">{labels.unavailable}</span>
              </div>
            {/if}
            {#key imageRetry.requestKey}
              {@const snapshot = imageRetry.requestSnapshot}
              <img
                src={imageRetry.requestUrl}
                alt={selected.alt}
                decoding="async"
                class={`max-h-full max-w-full object-contain transition-opacity duration-280 ease-out motion-reduce:transition-none in-data-low-motion:transition-none ${imageReady ? "opacity-100" : "opacity-0"} ${imageRetry.imageFailed ? "pointer-events-none sr-only" : ""}`}
                onload={() => snapshot && imageRetry.handleImageLoad(snapshot)}
                onerror={() => snapshot && imageRetry.handleImageError(snapshot)}
                {@attach (image) => {
                  if (snapshot) imageRetry.syncCompleteImage(image, snapshot);
                }}
              />
            {/key}
            {#if count > 1}
              <button
                type="button"
                class={`${controlClass} absolute inset-s-2 top-1/2 -translate-y-1/2`}
                aria-label={labels.previous}
                title={labels.previous}
                onclick={() => void select(index - 1)}
              >
                <Icon icon={chevronLeftIcon} class="size-6 rtl:-scale-x-100" aria-hidden="true" />
              </button>
              <button
                type="button"
                class={`${controlClass} absolute inset-e-2 top-1/2 -translate-y-1/2`}
                aria-label={labels.next}
                title={labels.next}
                onclick={() => void select(index + 1)}
              >
                <Icon icon={chevronRightIcon} class="size-6 rtl:-scale-x-100" aria-hidden="true" />
              </button>
            {/if}
          </div>

          <div class="flex flex-wrap items-center justify-between gap-3">
            <p class="flex min-w-0 flex-wrap items-center gap-2 text-sm" aria-live="polite">
              <span class="font-semibold">{selected.label}</span>
              {#if selected.detail}
                <span class="badge badge-sm border-primary/25 bg-primary/10 text-primary"
                  >{selected.detail}</span
                >
              {/if}
              <span class="text-base-content/60 tabular-nums">{index + 1} / {count}</span>
            </p>
            <div class="flex items-center gap-2">
              {#if normalizedFormats.length > 0}
                <details bind:this={downloadMenu} class="dropdown dropdown-end dropdown-top">
                  <summary
                    class={`${controlClass} ${disabledClass}`}
                    aria-label={labels.download}
                    aria-disabled={imageFailed ? "true" : undefined}
                    title={labels.download}
                    onclick={(event) => {
                      if (imageFailed) event.preventDefault();
                    }}
                  >
                    <Icon icon={downloadIcon} class="size-5" aria-hidden="true" />
                  </summary>
                  <ul
                    class="menu dropdown-content z-20 mb-2 min-w-28 rounded-box border border-base-content/10 bg-base-100 p-1 text-sm shadow-md"
                  >
                    {#each normalizedFormats as format (format)}
                      <li>
                        <a
                          href={replaceExtension(currentSrc, format)}
                          download
                          class="min-h-11"
                          aria-label={`${labels.download} ${format.toUpperCase()}`}
                          >{format.toUpperCase()}</a
                        >
                      </li>
                    {/each}
                  </ul>
                </details>
              {:else}
                <a
                  href={imageFailed ? undefined : currentSrc}
                  download
                  role={imageFailed ? "link" : undefined}
                  tabindex={imageFailed ? 0 : undefined}
                  class={`${controlClass} ${disabledClass}`}
                  aria-label={labels.download}
                  aria-disabled={imageFailed ? "true" : undefined}
                  title={labels.download}
                >
                  <Icon icon={downloadIcon} class="size-5" aria-hidden="true" />
                </a>
              {/if}
              <a
                href={imageFailed ? undefined : currentSrc}
                target="_blank"
                rel="noreferrer"
                role={imageFailed ? "link" : undefined}
                tabindex={imageFailed ? 0 : undefined}
                class={`${controlClass} ${disabledClass}`}
                aria-label={labels.openInNewWindow}
                aria-disabled={imageFailed ? "true" : undefined}
                title={labels.openInNewWindow}
              >
                <Icon icon={openInNewIcon} class="size-5" aria-hidden="true" />
              </a>
            </div>
          </div>

          {#if count > 1}
            <ul
              bind:this={strip}
              class="flex gap-2 overflow-x-auto pb-1"
              aria-label={labels.thumbnails}
            >
              {#each items as item, itemIndex (item.key)}
                <li class="shrink-0">
                  <button
                    type="button"
                    class={`block h-16 w-24 overflow-hidden rounded-lg border-2 bg-base-200/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${itemIndex === index ? "border-primary" : "border-transparent"}`}
                    aria-label={item.detail ? `${item.label} (${item.detail})` : item.label}
                    aria-current={itemIndex === index ? "true" : undefined}
                    onclick={() => void select(itemIndex)}
                  >
                    <AssetImage
                      src={item.src}
                      fallbackSrc={item.fallbackSrc}
                      alt=""
                      loadMode="visible"
                      {retryPolicy}
                      buttonClass="block size-full"
                      imageClass="size-full object-contain"
                    />
                  </button>
                </li>
              {/each}
            </ul>
          {/if}
        {/if}
      </div>
    {/if}
  </div>

  <form method="dialog" class="modal-backdrop">
    <button type="submit">{labels.close}</button>
  </form>
</dialog>

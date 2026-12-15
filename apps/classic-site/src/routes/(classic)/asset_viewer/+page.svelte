<script lang="ts">
  import "#classic/icons/routes/asset_viewer.js";
  import Icon from "@iconify/svelte";
  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { InfiniteScroll, Select, classicIcon } from "@platform/ui-classic";
  import { onMount } from "svelte";
  import { getRemoteAssetEndpointURL, type AssetServer } from "#content/lib/assets/index.js";
  import { createPageTitle } from "#content/lib/page-title.js";
  import AssetPreviewDialog from "#classic/components/asset-viewer/AssetPreviewDialog.svelte";
  import {
    ASSET_BUCKETS,
    assetBaseName,
    assetFileIcon,
    assetPathCrumbs,
    assetViewerHref,
    formatAssetSize
  } from "#classic/asset-files.js";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import { getClassicSettings } from "#classic/settings/classic-settings.svelte.js";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();

  const text = getClassicText();
  const t = $derived(text.t);
  const tf = $derived(text.tf);
  const settings = getClassicSettings();

  type Listing = NonNullable<PageData["listing"]>;
  type ListingFile = Listing["files"][number];

  // The server render is JP for everyone; an address that names no bucket moves to the saved
  // region after load.
  onMount(() => {
    if (data.bucketGiven || data.invalid) return;
    const region = settings.preferredRegion;
    if (region === data.bucket) return;
    void goto(assetViewerHref(region, data.prefix), { replaceState: true });
  });

  // Pages loaded after the first one, and a failed page, belong to the first listing they
  // continue: every navigation, back to the same folder included, starts paging afresh. Raw
  // state keeps the listing comparable by identity.
  let more = $state.raw<{
    after: Listing;
    folders: string[];
    files: ListingFile[];
    nextToken: string | null;
  } | null>(null);
  let loadingMore = $state(false);
  let failedAfter = $state.raw<Listing | null>(null);

  const extra = $derived(more !== null && more.after === data.listing ? more : null);
  const loadMoreFailed = $derived(data.listing !== null && failedAfter === data.listing);
  const folders = $derived([...(data.listing?.folders ?? []), ...(extra?.folders ?? [])]);
  const files = $derived([...(data.listing?.files ?? []), ...(extra?.files ?? [])]);
  const nextToken = $derived(extra ? extra.nextToken : (data.listing?.nextToken ?? null));
  const hasMore = $derived(nextToken !== null && !loadMoreFailed);
  const crumbs = $derived(assetPathCrumbs(data.prefix));

  const bucketOptions = Object.entries(ASSET_BUCKETS).map(([value, label]) => ({ value, label }));
  let bucket = $derived<string>(data.bucket);

  const listHref = resolve("/(classic)/asset_viewer/list");

  const loadMore = async (): Promise<void> => {
    const token = nextToken;
    const listing = data.listing;
    if (!token || !listing || !hasMore || loadingMore) return;
    loadingMore = true;
    try {
      const query = new URLSearchParams({ bucket: data.bucket, path: data.prefix, token });
      const response = await fetch(`${listHref}?${query.toString()}`);
      if (!response.ok) throw new Error(String(response.status));
      const next = (await response.json()) as Listing;
      if (listing !== data.listing) return;
      const previous = more?.after === listing ? more : null;
      more = {
        after: listing,
        folders: [...(previous?.folders ?? []), ...next.folders],
        files: [...(previous?.files ?? []), ...next.files],
        nextToken: next.nextToken
      };
    } catch {
      failedAfter = listing;
    } finally {
      loadingMore = false;
    }
  };

  const retryLoadMore = (): void => {
    failedAfter = null;
    void loadMore();
  };

  let previewOpen = $state(false);
  let preview = $state<ListingFile | null>(null);
  const previewUrl = $derived(
    preview ? getRemoteAssetEndpointURL(preview.key, data.bucket as AssetServer) : ""
  );

  const openPreview = (file: ListingFile): void => {
    preview = file;
    previewOpen = true;
  };

  // The list pane takes the viewport's remaining height and scrolls inside.
  let paneHeight = $state("calc(100dvh - 264px)");
  const fillViewport = (node: HTMLElement) => {
    const update = (): void => {
      const top = node.getBoundingClientRect().top + window.scrollY;
      paneHeight = `${Math.max(320, Math.floor(window.innerHeight - top - 16))}px`;
    };
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  };

  const changeBucket = (value: string): void => {
    if (value !== data.bucket) void goto(assetViewerHref(value, ""));
  };
</script>

<svelte:head>
  <title>{createPageTitle(t("shared.nav.assetViewer"))}</title>
</svelte:head>

<h1 class="cv-page-header">{t("shared.nav.assetViewer")}</h1>
<div class="cv-alert cv-alert--warning my-2" role="status">
  <span class="cv-alert__icon"
    ><Icon icon={classicIcon("mdi:alert-outline")} aria-hidden="true" /></span
  >
  <div class="cv-alert__message">{t("assetViewer.betaIndicator")}</div>
</div>

<div class="my-4 flex flex-wrap items-center gap-4">
  <Select
    label={t("assetViewer.bucket")}
    size="small"
    bind:value={bucket}
    options={bucketOptions}
    onchange={(value) => changeBucket(String(value))}
  />
  <nav class="cv-breadcrumbs min-w-0 flex-1" aria-label={t("assetViewer.path")}>
    <ol>
      {#if crumbs.length > 0}
        <li>
          <a class="cv-link-plain hover:underline" href={assetViewerHref(data.bucket, "")}
            >{t("assetViewer.root")}</a
          >
        </li>
      {:else}
        <li aria-current="page">{t("assetViewer.root")}</li>
      {/if}
      {#each crumbs as crumb, index (crumb.prefix)}
        {#if index === crumbs.length - 1}
          <li aria-current="page" class="break-all">{crumb.name}</li>
        {:else}
          <li>
            <a
              class="cv-link-plain break-all hover:underline"
              href={assetViewerHref(data.bucket, crumb.prefix)}>{crumb.name}</a
            >
          </li>
        {/if}
      {/each}
    </ol>
  </nav>
</div>

<div
  class="cv-paper cv-paper--outlined overflow-y-auto"
  style:height={paneHeight}
  {@attach fillViewport}
>
  {#if data.invalid}
    <!-- An unknown bucket or a malformed path in the address: say which, and lead back. -->
    <div class="cv-alert cv-alert--error" role="alert" data-asset-viewer-invalid>
      <span class="cv-alert__icon"
        ><Icon icon={classicIcon("mdi:alert-circle-outline")} aria-hidden="true" /></span
      >
      <div class="cv-alert__message">
        {data.invalid.kind === "bucket"
          ? tf("assetViewer.unknownBucket", { bucket: data.invalid.bucket ?? "" })
          : t("assetViewer.invalidPath")}
        {t("assetViewer.chooseBucket")}
      </div>
      <span class="cv-alert__action">
        <a class="cv-button cv-button--small" href={assetViewerHref(data.bucket, "")}
          >{t("assetViewer.openRoot")}</a
        >
      </span>
    </div>
  {:else if data.listing === null}
    <div class="cv-alert cv-alert--error" role="alert">
      <div class="cv-alert__message">{t("assetViewer.loadFailed")}</div>
    </div>
  {:else if folders.length === 0 && files.length === 0}
    <p class="cv-body2 cv-text-secondary p-4">{t("assetViewer.empty")}</p>
  {:else}
    <ul class="cv-list">
      {#each folders as folder (folder)}
        <li>
          <a class="cv-list-item-button" href={assetViewerHref(data.bucket, folder)}>
            <span class="cv-list-item-avatar">
              <span class="cv-avatar"><Icon icon="mdi:folder" width="24" aria-hidden="true" /></span
              >
            </span>
            <span class="cv-list-item-text">
              <span class="cv-list-item-text__primary break-all">{assetBaseName(folder)}</span>
            </span>
          </a>
        </li>
      {/each}
      {#each files as file (file.key)}
        <li>
          <button type="button" class="cv-list-item-button" onclick={() => openPreview(file)}>
            <span class="cv-list-item-avatar">
              <Icon icon={assetFileIcon(file.key)} width="32" aria-hidden="true" />
            </span>
            <span class="cv-list-item-text">
              <span class="cv-list-item-text__primary break-all">{assetBaseName(file.key)}</span>
              {#if file.size !== null}
                <span class="cv-list-item-text__secondary">{formatAssetSize(file.size)}</span>
              {/if}
            </span>
          </button>
        </li>
      {/each}
    </ul>
    <InfiniteScroll onload={loadMore} {hasMore} loading={loadingMore}>
      {#snippet loader()}
        <div class="cv-list-item">
          <span class="cv-list-item-avatar">
            <span class="cv-avatar"
              ><Icon icon="mdi:dots-horizontal" width="24" aria-hidden="true" /></span
            >
          </span>
          <span class="cv-list-item-text">
            <span class="cv-list-item-text__primary">{t("assetViewer.loadingMore")}</span>
          </span>
        </div>
      {/snippet}
    </InfiniteScroll>
    {#if loadMoreFailed}
      <div class="cv-alert cv-alert--error" role="alert">
        <div class="cv-alert__message">{t("assetViewer.loadFailed")}</div>
        <span class="cv-alert__action">
          <button type="button" class="cv-button cv-button--small" onclick={retryLoadMore}
            >{t("shared.action.retry")}</button
          >
        </span>
      </div>
    {/if}
  {/if}
</div>

{#if preview}
  <AssetPreviewDialog
    bind:open={previewOpen}
    url={previewUrl}
    path={preview.key}
    size={preview.size}
    labels={{
      openInNewTab: t("assetViewer.openInNewTab"),
      download: t("assetViewer.download"),
      loading: t("assetViewer.loading"),
      noPreview: t("assetViewer.noPreview"),
      previewTooLarge: t("assetViewer.previewTooLarge"),
      previewFailed: t("assetViewer.previewFailed"),
      player: {
        play: t("audioPlayLabel"),
        pause: t("audioPauseLabel"),
        mute: t("assetViewer.player.mute"),
        unmute: t("assetViewer.player.unmute"),
        download: t("audioDownloadLabel"),
        seek: t("audioSeekLabel"),
        volume: t("audioVolumeLabel"),
        loadFailed: t("assetViewer.player.loadFailed")
      }
    }}
  />
{/if}

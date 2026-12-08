<script lang="ts">
  import { PlaceholderImage } from "@platform/ui-shell";
  import { goto, refreshAll } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { page } from "$app/state";
  import CatalogueFrame from "#lib/components/mission/CatalogueFrame.svelte";
  import { getMysekaiPhotoFrameURL } from "#lib/assets/index.js";
  import type { MysekaiPhotoFrame } from "#lib/domain/mysekai.js";
  import { regionLabels, supportedRegions } from "#lib/domain/regions.js";
  import { createStreamedTranslator } from "#lib/i18n/streamed-translator.svelte.js";
  import { createPageTitle } from "#lib/page-title.js";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
  const i18n = createStreamedTranslator(() => data, ["common", "mysekai"]);
  const t = $derived(i18n.t);
  const tf = $derived(i18n.tf);

  let frames = $state<MysekaiPhotoFrame[] | null>(null);
  let status = $state<"loading" | "error" | "ready">("loading");
  $effect(() => {
    let active = true;
    frames = null;
    status = "loading";
    void data.frames.then((value) => {
      if (!active) return;
      frames = value;
      status = value ? "ready" : "error";
    });
    return () => {
      active = false;
    };
  });

  const name = $derived(page.url.searchParams.get("name")?.trim() ?? "");
  const visibleFrames = $derived(
    (frames ?? []).filter(
      (frame) =>
        name === "" ||
        `${frame.name ?? ""} ${frame.description ?? ""}`.toLowerCase().includes(name.toLowerCase())
    )
  );

  const listHref = (region: string, query: string): string =>
    `${resolve("/mysekai/photo-frames/[region]", { region })}${
      query ? `?name=${encodeURIComponent(query)}` : ""
    }`;
  const regions = $derived(
    supportedRegions.map((region) => ({
      key: region,
      label: regionLabels[region],
      active: region === data.region,
      href: listHref(region, name)
    }))
  );

  const title = $derived(t("navigation.mysekaiPhotoFrames"));
  const labels = $derived({
    title,
    home: t("shared.shell.home"),
    search: t("mysekai.photoFrame.search"),
    searchAction: t("mysekai.searchAction"),
    loading: t("mysekai.loading"),
    empty: t("mysekai.empty"),
    error: t("mysekai.error"),
    retry: t("shared.action.tryAgain"),
    previous: "",
    next: ""
  });
  const countLabel = $derived(
    status === "ready" ? tf("mysekai.photoFrame.count", { count: visibleFrames.length }) : null
  );

  // Grid and tile frame shared by the loaded list and its loading placeholder.
  const FRAME_GRID_CLASS = "grid grid-cols-2 items-stretch gap-3 md:grid-cols-3 lg:grid-cols-4";
  const FRAME_TILE_CLASS =
    "content-card-shell flex h-full min-w-0 flex-col gap-2 rounded-2xl p-2 sm:p-2.5";
</script>

<svelte:head><title>{createPageTitle(`${title} ${regionLabels[data.region]}`)}</title></svelte:head>

{#snippet pageIdentity()}
  <div class="flex flex-col gap-1">
    <h1 class="text-2xl font-bold text-(--archive-text-strong)">{title}</h1>
    {#if countLabel}
      <p class="text-sm text-(--archive-text-muted) tabular-nums">{countLabel}</p>
    {/if}
  </div>
{/snippet}

<CatalogueFrame
  {labels}
  homeHref={resolve("/")}
  {regions}
  {status}
  empty={status === "ready" && visibleFrames.length === 0}
  query={name}
  resetKey={data.region}
  {pageIdentity}
  resultsLabel={t("mysekai.results")}
  onSearch={(query) => void goto(listHref(data.region, query), { reset: false })}
  onRetry={() => void refreshAll()}
>
  {#snippet loadingPlaceholder()}
    <!-- Same tiles as the loaded list: the frame preview above its name and description. -->
    <div class={FRAME_GRID_CLASS}>
      {#each Array.from({ length: 12 }) as _, index (index)}
        <div class={FRAME_TILE_CLASS}>
          <div class="skeleton aspect-988/950 w-full rounded-xl"></div>
          <div class="space-y-1.5 px-0.5">
            <div class="skeleton h-5 w-3/4 rounded"></div>
            <div class="skeleton h-3 w-full rounded"></div>
          </div>
        </div>
      {/each}
    </div>
  {/snippet}
  <ul class={FRAME_GRID_CLASS}>
    {#each visibleFrames as frame (frame.id)}
      {@const previewSrc = getMysekaiPhotoFrameURL(frame.assetbundleName)}
      <li class="min-w-0">
        <figure class={FRAME_TILE_CLASS}>
          <span
            class="relative flex aspect-988/950 w-full items-center justify-center overflow-hidden rounded-xl bg-(--archive-surface-sunken)"
          >
            {#if previewSrc}
              <PlaceholderImage
                placeholder="parent"
                src={previewSrc}
                alt=""
                class="size-full object-contain"
                loading="lazy"
                decoding="async"
                onerror={(event) => ((event.currentTarget as HTMLImageElement).hidden = true)}
              />
            {/if}
          </span>
          <figcaption class="min-w-0 px-0.5">
            <span
              class="block truncate text-sm font-semibold text-(--archive-text-strong)"
              title={frame.name}>{frame.name}</span
            >
            {#if frame.description && frame.description !== frame.name}
              <span
                class="mt-0.5 line-clamp-2 text-xs text-(--archive-text-muted)"
                title={frame.description}>{frame.description}</span
              >
            {/if}
          </figcaption>
        </figure>
      </li>
    {/each}
  </ul>
</CatalogueFrame>

<script lang="ts">
  import "#classic/icons/routes/mysekai.js";
  import { goto, refreshAll } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { page } from "$app/state";
  import { ImageViewer } from "@platform/ui-classic";
  import { getMysekaiPhotoFrameURL } from "#content/lib/assets/index.js";
  import CardPlaceholder from "#classic/components/classic/CardPlaceholder.svelte";
  import ClassicListGrid from "#classic/components/classic/ClassicListGrid.svelte";
  import ClassicPage from "#classic/components/classic/ClassicPage.svelte";
  import FilterActions from "#classic/components/classic/FilterActions.svelte";
  import FilterPanel from "#classic/components/classic/FilterPanel.svelte";
  import FilterRow from "#classic/components/classic/FilterRow.svelte";
  import FilterToggleButton from "#classic/components/classic/FilterToggleButton.svelte";
  import ListToolbar from "#classic/components/classic/ListToolbar.svelte";
  import { ListSearch } from "#classic/components/classic/list-search.svelte.js";
  import MediaCard from "#classic/components/classic/MediaCard.svelte";
  import SearchField from "#classic/components/classic/SearchField.svelte";
  import { createClassicLabels } from "#classic/components/classic/labels.js";
  import { ClassicLocalList } from "#classic/components/classic/list-controller.svelte.js";
  import MysekaiTabs from "#classic/components/mysekai/MysekaiTabs.svelte";
  import type { MysekaiPhotoFrame } from "#content/lib/domain/mysekai.js";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
  const text = getClassicText();
  const t = $derived(text.t);
  const tf = $derived(text.tf);
  const labels = $derived(createClassicLabels(t, tf));

  const name = $derived(page.url.searchParams.get("name")?.trim() ?? "");
  const list = new ClassicLocalList<MysekaiPhotoFrame>({
    source: () => data.frames,
    view: (all) =>
      all.filter(
        (frame) =>
          name === "" ||
          `${frame.name ?? ""} ${frame.description ?? ""}`
            .toLowerCase()
            .includes(name.toLowerCase())
      ),
    pageSize: 24,
    resetKey: () => name
  });

  const navigate = (query: string): void => {
    const base = resolve("/(classic)/mysekai/photo-frames/[region]", { region: data.region });
    void goto(query ? `${base}?name=${encodeURIComponent(query)}` : base, { reset: false });
  };

  let filterOpen = $state(false);
  const filterId = "mysekai-photo-frame-filter";

  let viewerOpen = $state(false);
  let viewerIndex = $state(0);
  const viewerImages = $derived(
    list.filtered.flatMap((frame) => {
      const src = getMysekaiPhotoFrameURL(frame.assetbundleName);
      return src ? [{ src, alt: frame.name ?? "", caption: frame.name ?? undefined }] : [];
    })
  );
  const openFrame = (frame: MysekaiPhotoFrame): void => {
    const src = getMysekaiPhotoFrameURL(frame.assetbundleName);
    const index = viewerImages.findIndex((image) => image.src === src);
    if (index < 0) return;
    viewerIndex = index;
    viewerOpen = true;
  };

  // The search text, shared by the toolbar field (lg and up) and the filter panel's.
  const nameSearch = new ListSearch(() => name, navigate);
</script>

<ClassicPage title={t("mysekai.title")} documentTitle={t("mysekai.photoFrame.documentTitle")}>
  <MysekaiTabs current="photoFrames" region={data.region} />
  <ListToolbar
    search={nameSearch}
    searchLabel={t("mysekai.photoFrame.search")}
    clearLabel={labels.clearSearch}
  >
    {#snippet start()}
      {#if list.total !== null}
        <span class="cv-body2 cv-text-secondary tabular-nums"
          >{tf("mysekai.photoFrame.count", { count: list.total })}</span
        >
      {/if}
    {/snippet}
    {#snippet end()}
      <FilterToggleButton
        open={filterOpen}
        onclick={() => (filterOpen = !filterOpen)}
        activeCount={name ? 1 : 0}
        controls={filterId}
        label={labels.filter}
      />
    {/snippet}
  </ListToolbar>
  <FilterPanel open={filterOpen} id={filterId} ariaLabel={labels.filter}>
    <!-- From lg up the search is in the toolbar row. -->
    <div class="lg:hidden">
      <FilterRow label={labels.search}>
        <SearchField
          search={nameSearch}
          label={t("mysekai.photoFrame.search")}
          minWidth="200px"
          clearLabel={labels.clearSearch}
        />
      </FilterRow>
    </div>
    <FilterActions
      active={name !== ""}
      onapply={() => (filterOpen = false)}
      onreset={() => navigate("")}
      {labels}
    />
  </FilterPanel>
  <ClassicListGrid
    {...list.gridProps}
    bind:root={list.root}
    key={(frame) => frame.id ?? frame.assetbundleName ?? ""}
    columns={{ xs: 6, md: 4, lg: 3 }}
    onretry={() => void refreshAll()}
    {labels}
    ariaLabel={t("mysekai.results")}
  >
    {#snippet item(frame)}
      <MediaCard
        src={getMysekaiPhotoFrameURL(frame.assetbundleName)}
        alt={frame.name ?? ""}
        ratio="96.15%"
        fit="contain"
        anchorKey={`photo-frame-${frame.id}`}
        ariaHaspopup="dialog"
        onclick={() => openFrame(frame)}
      >
        <span class="flex flex-col gap-1">
          <span class="cv-subtitle1 block truncate" title={frame.name}>{frame.name}</span>
          {#if frame.description && frame.description !== frame.name}
            <span class="cv-body2 cv-text-secondary line-clamp-2 block" title={frame.description}
              >{frame.description}</span
            >
          {/if}
        </span>
      </MediaCard>
    {/snippet}
    {#snippet placeholder()}
      <CardPlaceholder ratio="96.15%" lines={["80%", "60%"]} />
    {/snippet}
  </ClassicListGrid>
</ClassicPage>
<ImageViewer
  bind:open={viewerOpen}
  bind:index={viewerIndex}
  images={viewerImages}
  labels={labels.viewer}
/>

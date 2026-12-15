<script lang="ts">
  import "#classic/icons/routes/music_meta.js";
  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";
  import Icon from "@iconify/svelte";
  import { Pagination, Select, TextField } from "@platform/ui-classic";
  import { onMount } from "svelte";
  import { createPageTitle } from "#content/lib/page-title.js";
  import ContentTrans from "#classic/components/classic/ContentTrans.svelte";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import { getClassicSettings } from "#classic/settings/classic-settings.svelte.js";
  import type { PageData } from "./$types";

  const PAGE_SIZES = [10, 20, 50, 100];

  let { data }: { data: PageData } = $props();

  const text = getClassicText();
  const t = $derived(text.t);
  const tf = $derived(text.tf);
  const settings = getClassicSettings();

  type Query = PageData["query"];
  type SortField = Query["sort"];

  const pagePath = $derived(resolve("/(classic)/music_meta"));
  const hrefFor = (patch: Partial<Query>, region: string = data.region): string => {
    const next = { ...data.query, ...patch };
    // eslint-disable-next-line svelte/prefer-svelte-reactivity -- a one-off href, not state
    const params = new URLSearchParams();
    if (region !== "jp") params.set("region", region);
    if (next.q) params.set("q", next.q);
    if (next.sort !== "music_id" || next.order !== "asc") {
      params.set("sort", next.sort);
      params.set("order", next.order);
    }
    if (next.pageSize !== 20) params.set("pageSize", String(next.pageSize));
    if (next.page > 1) params.set("page", String(next.page));
    const search = params.toString();
    return search ? `${pagePath}?${search}` : pagePath;
  };

  // The address carries the region chosen in Settings, so the page moves there once the browser
  // knows the setting, and again when it changes.
  let mounted = $state(false);
  onMount(() => {
    mounted = true;
  });
  $effect(() => {
    if (!mounted) return;
    const wanted = settings.preferredRegion;
    if (wanted && wanted !== data.region) {
      void goto(hrefFor({ page: 1 }, wanted), { replace: true, reset: false });
    }
  });

  // A column cycles through ascending, descending and unsorted.
  const sortHref = (field: SortField): string => {
    const active = data.query.sort === field;
    if (!active) return hrefFor({ sort: field, order: "asc", page: 1 });
    if (data.query.order === "asc") return hrefFor({ sort: field, order: "desc", page: 1 });
    return hrefFor({ sort: "music_id", order: "asc", page: 1 });
  };

  // Column widths in px.
  const columns = $derived<
    { field: SortField | null; label: string; align: "left" | "center"; width: number }[]
  >([
    { field: "music_id", label: t("musicMeta.id"), align: "left", width: 100 },
    { field: null, label: t("musicMeta.musicName"), align: "left", width: 300 },
    { field: "level", label: t("musicMeta.difficulty"), align: "left", width: 100 },
    {
      field: "music_time",
      label: t("musicMeta.actualPlaybackTime"),
      align: "center",
      width: 150
    },
    { field: "note_count", label: t("musicMeta.noteCount"), align: "center", width: 110 },
    { field: "base_score", label: t("musicMeta.baseScore"), align: "center", width: 120 },
    { field: "fever_score", label: t("musicMeta.feverScore"), align: "center", width: 120 },
    { field: "event_rate", label: t("musicMeta.eventRate"), align: "center", width: 120 }
  ]);

  // svelte-ignore state_referenced_locally
  let searchTitle = $state(data.query.q);
  // svelte-ignore state_referenced_locally
  let pageSize = $state(String(data.query.pageSize));
  $effect.pre(() => {
    searchTitle = data.query.q;
    pageSize = String(data.query.pageSize);
  });

  const search = (event: SubmitEvent): void => {
    event.preventDefault();
    void goto(hrefFor({ q: searchTitle.trim(), page: 1 }), { reset: false });
  };

  const from = $derived(data.total === 0 ? 0 : (data.page - 1) * data.query.pageSize + 1);
  const to = $derived(Math.min(data.total, data.page * data.query.pageSize));
  const displayedRows = $derived(tf("musicMeta.displayedRows", { from, to, count: data.total }));

  const songHref = (musicId: number): string =>
    resolve("/(classic)/music/[region]/[id]", { region: data.region, id: String(musicId) });
</script>

<svelte:head>
  <title>{createPageTitle(t("shared.nav.musicMeta"))}</title>
</svelte:head>

<h1 class="cv-page-header">{t("shared.nav.musicMeta")}</h1>
<div class="cv-container-content flex flex-col gap-2">
  <form method="get" action={pagePath} role="search" onsubmit={search}>
    <TextField
      variant="standard"
      id="music-meta-search-input"
      name="q"
      type="text"
      label={t("musicMeta.songName")}
      bind:value={searchTitle}
      maxlength={100}
    >
      {#snippet endAdornment()}
        <button type="submit" class="cv-icon-button" aria-label={t("musicMeta.search")}>
          <Icon icon="mdi:magnify" width="24" aria-hidden="true" />
        </button>
      {/snippet}
    </TextField>
    {#if data.region !== "jp"}
      <input type="hidden" name="region" value={data.region} />
    {/if}
    {#if data.query.sort !== "music_id" || data.query.order !== "asc"}
      <input type="hidden" name="sort" value={data.query.sort} />
      <input type="hidden" name="order" value={data.query.order} />
    {/if}
    {#if data.query.pageSize !== 20}
      <input type="hidden" name="pageSize" value={data.query.pageSize} />
    {/if}
  </form>

  {#if data.loadFailed}
    <div class="cv-alert cv-alert--error" role="alert">
      <div class="cv-alert__message">{t("musicMeta.loadFailed")}</div>
    </div>
  {:else if !data.noteCountsReady}
    <div class="cv-alert cv-alert--info" role="status">
      <div class="cv-alert__message">{t("musicMeta.noteCountsPending")}</div>
    </div>
  {/if}

  <div class="cv-paper cv-paper--outlined">
    <div class="cv-table-container">
      <table class="cv-table cv-table--hover">
        <thead>
          <tr>
            {#each columns as column (column.label)}
              {@const active = column.field !== null && data.query.sort === column.field}
              <th
                scope="col"
                class={["whitespace-nowrap", column.align === "center" && "cv-cell--center"]}
                style:min-width={`${column.width}px`}
                aria-sort={active
                  ? data.query.order === "asc"
                    ? "ascending"
                    : "descending"
                  : undefined}
              >
                {#if column.field}
                  <a
                    class={["cv-table-sort-label", active && "cv-table-sort-label--active"]}
                    href={sortHref(column.field)}
                    data-sveltekit-noscroll
                  >
                    {column.label}
                    <Icon
                      icon="mdi:arrow-up"
                      class={active && data.query.order === "desc"
                        ? "cv-table-sort-label__icon cv-table-sort-label__icon--desc"
                        : "cv-table-sort-label__icon"}
                      aria-hidden="true"
                    />
                    {#if active}
                      <span class="sr-only"
                        >({data.query.order === "asc"
                          ? t("musicMeta.sortedAscending")
                          : t("musicMeta.sortedDescending")})</span
                      >
                    {/if}
                  </a>
                {:else}
                  {column.label}
                {/if}
              </th>
            {/each}
          </tr>
        </thead>
        <tbody>
          {#each data.rows as row (`${row.musicId}:${row.difficulty}`)}
            <tr>
              <td class="py-0">
                <a
                  class="cv-link-plain inline-flex items-center"
                  href={songHref(row.musicId)}
                  target="_blank"
                  rel="noopener"
                >
                  {row.musicId}
                  <span
                    class="cv-icon-button cv-icon-button--large cv-icon-button--primary"
                    title={t("musicMeta.openSong")}
                  >
                    <Icon icon="mdi:open-in-new" width="24" aria-hidden="true" />
                  </span>
                </a>
              </td>
              <td class="min-w-60">
                <a class="cv-link-plain" href={songHref(row.musicId)}>
                  <ContentTrans original={row.title} contentKey={`music_titles:${row.musicId}`} />
                </a>
              </td>
              <td>
                <span
                  class={`cv-chip cv-chip--small cv-chip-difficulty cv-chip-difficulty--${row.difficulty}`}
                >
                  <span class="cv-chip__label">{row.level ?? "?"}</span>
                </span>
              </td>
              <td class="cv-cell--center">{row.musicTime}</td>
              <td class="cv-cell--center">{row.noteCount ?? "-"}</td>
              <td class="cv-cell--center">{row.baseScore.toFixed(3)}</td>
              <td class="cv-cell--center">{row.feverScore.toFixed(3)}</td>
              <td class="cv-cell--center">{row.eventRate}</td>
            </tr>
          {:else}
            <tr>
              <td colspan={columns.length} class="cv-cell--center cv-text-secondary"
                >{t("musicMeta.noRows")}</td
              >
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
    <div class="cv-table-pagination">
      <div class="flex items-center gap-2">
        <Select
          label={t("musicMeta.rowsPerPage")}
          size="small"
          bind:value={pageSize}
          options={PAGE_SIZES.map((size) => ({ value: String(size), label: String(size) }))}
          onchange={(value) =>
            void goto(hrefFor({ pageSize: Number(value), page: 1 }), { reset: false })}
        />
      </div>
      <p class="cv-table-pagination__label">{displayedRows}</p>
      <Pagination
        count={data.pageCount}
        page={data.page}
        hrefFor={(page) => hrefFor({ page })}
        size="small"
      />
    </div>
  </div>
</div>

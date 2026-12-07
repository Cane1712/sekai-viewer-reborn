<script lang="ts">
  import { PUBLIC_SUPPORT_PAGE_URL } from "$app/env/public";
  import { RegionSwitcher, ViewerShell, type SidebarItem } from "@platform/ui-shell";
  import {
    homeCopy,
    regionCodes,
    siteName,
    supportedRegions,
    type SupportedRegion
  } from "#lib/copy.js";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();
  const supportPageUrl = PUBLIC_SUPPORT_PAGE_URL?.trim();

  let primaryRegion = $state<SupportedRegion>(supportedRegions[0]);
  let secondaryRegion = $state<SupportedRegion>(supportedRegions[1] ?? supportedRegions[0]);

  const regionOptions = supportedRegions.map((region) => ({
    value: region,
    label: regionCodes[region]
  }));

  const sidebarItems: SidebarItem[] = [
    { label: homeCopy.navHome, href: "/", active: true },
    ...(supportPageUrl ? [{ label: homeCopy.navSupport, href: supportPageUrl }] : []),
    ...supportedRegions.map((region) => ({
      label: homeCopy.regionAccounts(region),
      href: `#region-${region}`
    }))
  ];
</script>

<svelte:head>
  <title>{siteName}</title>
</svelte:head>

<ViewerShell
  drawerId="account-site-drawer"
  navTitle={siteName}
  siteVersion={data.siteVersion}
  {sidebarItems}
  showTitle={false}
>
  <div class="flex min-w-0 flex-col gap-4">
    <header class="flex flex-wrap items-end justify-between gap-4">
      <div class="min-w-0">
        <h1 class="text-3xl font-bold tracking-tight text-(--archive-text-strong)">
          {siteName}
        </h1>
        <p class="mt-1 text-sm text-(--archive-text-muted)">{homeCopy.description}</p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        {#if supportPageUrl}
          <a class="btn btn-ghost min-h-11" href={supportPageUrl}>{homeCopy.supportProject}</a>
        {/if}
        <RegionSwitcher
          options={regionOptions}
          primaryValue={primaryRegion}
          secondaryValue={secondaryRegion}
          primaryTitle={homeCopy.primaryTitle}
          secondaryTitle={homeCopy.secondaryTitle}
          onSelectPrimary={(region: string) => {
            primaryRegion = region as SupportedRegion;
          }}
          onSelectSecondary={(region: string) => {
            secondaryRegion = region as SupportedRegion;
          }}
        />
      </div>
    </header>

    <p
      class="flex flex-col gap-2 rounded-2xl border border-(--archive-border-subtle) bg-(--archive-surface-default) px-5 py-4 text-sm text-(--archive-text-muted) sm:flex-row sm:items-center sm:gap-3"
    >
      <span class="badge badge-ghost shrink-0 self-start sm:self-auto">
        {homeCopy.noticeBadge}
      </span>
      <span>{homeCopy.noticeText}</span>
    </p>

    <div class="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
      {#each supportedRegions as region (region)}
        <article
          id={`region-${region}`}
          aria-labelledby={`region-${region}-title`}
          class="flex min-w-0 scroll-mt-24 flex-col gap-4 rounded-2xl border border-(--archive-border-subtle) bg-(--archive-surface-default) p-5"
        >
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <h2
                id={`region-${region}-title`}
                class="text-xl font-semibold text-(--archive-text-strong)"
              >
                {regionCodes[region]}
              </h2>
              <p class="text-sm text-(--archive-text-muted)">{homeCopy.regionNames[region]}</p>
            </div>
            {#if primaryRegion === region || secondaryRegion === region}
              <div class="flex shrink-0 flex-wrap justify-end gap-1">
                {#if primaryRegion === region}
                  <span class="badge badge-primary">{homeCopy.primaryRegion}</span>
                {/if}
                {#if secondaryRegion === region}
                  <span class="badge badge-soft badge-primary">{homeCopy.secondaryRegion}</span>
                {/if}
              </div>
            {/if}
          </div>
          <p
            class="rounded-box border border-dashed border-(--archive-border-default) px-4 py-5 text-center text-sm text-(--archive-text-muted)"
          >
            {homeCopy.regionPlaceholder(region)}
          </p>
        </article>
      {/each}
    </div>
  </div>
</ViewerShell>

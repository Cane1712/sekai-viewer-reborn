<!-- Filters are links that change the query string, so the server sends only the page shown. -->
<script lang="ts">
  import { Tooltip } from "@platform/ui-classic";
  import type { MysekaiTalkSelectorView } from "#classic/story/mysekai-talk.js";

  interface Props {
    view: MysekaiTalkSelectorView;
    labels: {
      character: string;
      clear: string;
      selectAll: string;
      supportingUnit: string;
      fixtureFilter: string;
      fixtureAll: string;
      withFixture: string;
      withoutFixture: string;
      pagination: string;
      unavailable: string;
    };
  }

  let { view, labels }: Props = $props();

  const fixtureLabel = (value: string): string =>
    value === "fixture"
      ? labels.withFixture
      : value === "non-fixture"
        ? labels.withoutFixture
        : labels.fixtureAll;
</script>

{#snippet pagination()}
  {#if view.pages.length > 0}
    <nav
      class="cv-pagination cv-pagination--primary my-2 flex justify-center"
      aria-label={labels.pagination}
    >
      <ul>
        {#each view.pages as item, index (index)}
          <li>
            {#if item.href && item.page !== null}
              <a
                class="cv-pagination-item cv-link-plain"
                href={item.href}
                aria-current={item.page === view.page ? "page" : undefined}
              >
                {item.page}
              </a>
            {:else}
              <span class="cv-pagination-item cv-pagination-item--ellipsis">…</span>
            {/if}
          </li>
        {/each}
      </ul>
    </nav>
  {/if}
{/snippet}

<div class="flex flex-col gap-2" data-mysekai-talk-selector>
  <div class="cv-paper-container" data-character-filter>
    <p class="cv-subtitle2">{labels.character}</p>
    <div class="flex flex-wrap gap-2 py-2">
      {#each view.characters as character (character.id)}
        <Tooltip title={character.name} placement="top">
          <a
            class={[
              "cv-icon-button cv-icon-button--small",
              character.selected ? "cv-icon-selected" : "cv-icon-not-selected"
            ]}
            href={character.href}
            aria-label={character.name}
            aria-current={character.selected ? "true" : undefined}
            data-sveltekit-noscroll
          >
            {#if character.avatarUrl}
              <img class="cv-avatar size-8" src={character.avatarUrl} alt="" loading="lazy" />
            {:else}
              <span class="cv-avatar size-8" aria-hidden="true">{character.name.slice(0, 1)}</span>
            {/if}
          </a>
        </Tooltip>
      {/each}
    </div>
    <div class="flex">
      <a class="cv-button" href={view.clearHref} data-sveltekit-noscroll>
        {labels.clear}
      </a>
    </div>

    {#if view.showUnitFilter}
      <div class="mt-2 rounded border border-(--cv-divider) p-2" data-unit-filter>
        <p class="cv-subtitle2 mb-1">{labels.supportingUnit}</p>
        <div class="flex flex-wrap gap-2">
          {#each view.units as unit (unit.unit)}
            <Tooltip title={unit.name} placement="top">
              <a
                class={[
                  "cv-icon-button cv-icon-button--small",
                  unit.selected ? "cv-icon-selected" : "cv-icon-not-selected"
                ]}
                href={unit.href}
                aria-label={unit.name}
                aria-current={unit.selected ? "true" : undefined}
                data-sveltekit-noscroll
              >
                {#if unit.logoUrl}
                  <img class="size-8 object-contain" src={unit.logoUrl} alt="" loading="lazy" />
                {:else}
                  <span class="cv-avatar size-8" aria-hidden="true">{unit.name.slice(0, 1)}</span>
                {/if}
              </a>
            </Tooltip>
          {/each}
        </div>
        <div class="mt-1 flex">
          <a class="cv-button" href={view.unitSelectAllHref} data-sveltekit-noscroll>
            {labels.selectAll}
          </a>
          <a class="cv-button" href={view.unitClearHref} data-sveltekit-noscroll>
            {labels.clear}
          </a>
        </div>
      </div>
    {/if}
  </div>

  <div class="cv-paper-container" data-fixture-filter>
    <p class="cv-subtitle2">{labels.fixtureFilter}</p>
    <div class="cv-toggle-button-group mt-1">
      {#each view.fixtureFilters as filter (filter.value)}
        <a
          class={[
            "cv-toggle-button cv-toggle-button--small cv-link-plain",
            filter.selected && "cv-toggle-button--selected"
          ]}
          href={filter.href}
          aria-current={filter.selected ? "true" : undefined}
          data-sveltekit-noscroll
        >
          {fixtureLabel(filter.value)}
        </a>
      {/each}
    </div>
  </div>

  {#if !view.available}
    <div class="cv-alert cv-alert--info" role="alert">
      <div class="cv-alert__message">{labels.unavailable}</div>
    </div>
  {:else}
    {@render pagination()}
    <ul
      class="grid list-none grid-cols-1 gap-2 p-0 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4"
      data-selector-tiles
    >
      {#each view.talks as talk (talk.id)}
        <li class="cv-card h-full" data-talk-id={talk.id}>
          <div class="cv-card-content flex gap-3 p-4">
            {#if talk.fixture}
              <Tooltip title={talk.fixture.name}>
                {#if talk.fixture.href}
                  <a class="shrink-0" href={talk.fixture.href}>
                    <img
                      class="size-[50px] rounded-md object-cover hover:opacity-80"
                      src={talk.fixture.thumbnailUrl}
                      alt={talk.fixture.name}
                      loading="lazy"
                    />
                  </a>
                {:else}
                  <img
                    class="size-[50px] shrink-0 rounded-md object-cover"
                    src={talk.fixture.thumbnailUrl}
                    alt={talk.fixture.name}
                    loading="lazy"
                  />
                {/if}
              </Tooltip>
            {/if}
            <div class="min-w-0 flex-1">
              <a class="cv-link-plain block" href={talk.href} aria-label={`#${talk.id}`}>
                <span class="mb-2 flex flex-wrap gap-1">
                  {#each talk.chibis as chibi (chibi.unitId)}
                    <Tooltip title={chibi.name}>
                      <span class="relative block size-8 overflow-hidden rounded-full">
                        {#if chibi.url}
                          <img
                            class="absolute top-0 left-0 size-[170%] max-w-none object-cover"
                            style:object-position="center 25%"
                            style:transform="translate(-20%, -12.5%)"
                            src={chibi.url}
                            alt=""
                            loading="lazy"
                          />
                        {/if}
                      </span>
                    </Tooltip>
                  {/each}
                </span>
                {#if talk.firstText}
                  <span class="cv-caption cv-text-secondary block truncate leading-tight italic">
                    &quot;{talk.firstText}&quot;
                  </span>
                {/if}
              </a>
              {#if talk.fixture}
                {#if talk.fixture.href}
                  <a
                    class="cv-caption cv-link-plain mt-1 block truncate text-[0.7rem] font-medium hover:underline"
                    href={talk.fixture.href}
                  >
                    {talk.fixture.name}
                  </a>
                {:else}
                  <span class="cv-caption mt-1 block truncate text-[0.7rem] font-medium">
                    {talk.fixture.name}
                  </span>
                {/if}
              {/if}
            </div>
          </div>
        </li>
      {/each}
    </ul>
    {@render pagination()}
  {/if}
</div>

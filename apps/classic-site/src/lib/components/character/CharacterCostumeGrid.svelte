<script lang="ts">
  import { resolve } from "$app/paths";
  import { page } from "$app/state";
  import { Dialog, Tooltip } from "@platform/ui-classic";
  import type { SupportedRegion } from "#content/lib/domain/regions.js";
  import { readSpoilerQuery } from "#content/lib/spoiler-query.js";
  import {
    costumePartThumbnailURL,
    type CharacterCostumePart
  } from "#classic/character-classic.js";

  type Props = {
    region: SupportedRegion;
    characterId: number;
    parts: CharacterCostumePart[];
    labels: { loading: string; loadError: string; retry: string };
    emptyText: string;
  };

  let { region, characterId, parts, labels, emptyText }: Props = $props();

  let open = $state(false);
  let selected = $state.raw<CharacterCostumePart | null>(null);
  let colors = $state<{ status: "loading" | "ready" | "error"; items: CharacterCostumePart[] }>({
    status: "loading",
    items: []
  });

  const loadColors = async (part: CharacterCostumePart): Promise<void> => {
    colors = { status: "loading", items: [] };
    try {
      const params = new URLSearchParams({
        group: String(part.groupId),
        part: part.partType,
        ...(readSpoilerQuery(page.url.searchParams) ? { spoiler: "true" } : {})
      });
      const response = await fetch(
        `${resolve("/(classic)/character/[region]/[id]/costumes", { region, id: String(characterId) })}?${params}`
      );
      if (!response.ok) throw new Error("Costume request failed.");
      const items = ((await response.json()) as { items: CharacterCostumePart[] }).items;
      if (selected?.id === part.id)
        colors = { status: "ready", items: items.length ? items : [part] };
    } catch {
      if (selected?.id === part.id) colors = { status: "error", items: [] };
    }
  };

  const show = (part: CharacterCostumePart): void => {
    selected = part;
    open = true;
    void loadColors(part);
  };
</script>

{#if parts.length === 0}
  <p class="cv-body2 cv-text-secondary">{emptyText}</p>
{:else}
  <ul class="grid grid-cols-4 gap-4 md:grid-cols-6 lg:grid-cols-12">
    {#each parts as part (part.id)}
      <li class="min-w-0">
        <Tooltip title={part.name} placement="top" block>
          <button
            type="button"
            class="block w-full cursor-pointer border-0 bg-transparent p-0"
            aria-label={part.name}
            aria-haspopup="dialog"
            onclick={() => show(part)}
          >
            <img
              src={costumePartThumbnailURL(region, part.assetbundleName)}
              alt=""
              class="block aspect-square w-full object-contain"
              loading="lazy"
              decoding="async"
            />
          </button>
        </Tooltip>
      </li>
    {/each}
  </ul>
{/if}

<Dialog bind:open title={selected?.name ?? ""} maxWidth="sm" fullWidth>
  {#if colors.status === "loading"}
    <div class="flex justify-center p-4" role="status" aria-label={labels.loading}>
      <span class="cv-circular-progress" aria-hidden="true">
        <svg viewBox="22 22 44 44"
          ><circle cx="44" cy="44" r="20.2" fill="none" stroke-width="3.6"></circle></svg
        >
      </span>
    </div>
  {:else if colors.status === "error"}
    <div class="cv-alert cv-alert--error" role="alert">
      <span class="cv-alert__message">{labels.loadError}</span>
      <span class="cv-alert__action">
        <button
          type="button"
          class="cv-button cv-button--small"
          onclick={() => selected && void loadColors(selected)}>{labels.retry}</button
        >
      </span>
    </div>
  {:else}
    <ul class="grid grid-cols-4 gap-4 md:grid-cols-6">
      {#each colors.items as color (color.id)}
        <li class="min-w-0">
          <img
            src={costumePartThumbnailURL(region, color.assetbundleName)}
            alt={color.name}
            class="block aspect-square w-full object-contain"
            decoding="async"
          />
        </li>
      {/each}
    </ul>
  {/if}
</Dialog>

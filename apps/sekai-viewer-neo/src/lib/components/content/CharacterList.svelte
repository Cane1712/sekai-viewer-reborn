<script lang="ts">
  // Several characters on one line: avatars with full names when the whole line fits, with
  // given names when that line fits, otherwise the avatars alone, each still named in full for
  // screen readers and in a tooltip (DESIGN.md › Game content › Characters). Both lines are
  // measured on invisible copies, so the choice follows the room as it changes.
  import { characterName, characterShortName } from "#lib/content-labels.js";
  import { useText } from "#lib/i18n/context.js";
  import CharAvatar from "./CharAvatar.svelte";

  let {
    ids,
    size = 24,
    label,
    link = false,
    class: className = "",
    nameClass = "text-sm font-bold"
  }: {
    ids: readonly number[];
    /** The avatars' size in px. */
    size?: number;
    /** The list's name for screen readers. */
    label?: string;
    /** Each character opens their page. */
    link?: boolean;
    class?: string;
    nameClass?: string;
  } = $props();

  const text = useText();
  const gapPx = 8;

  let room = $state(0);
  let neededFull = $state(0);
  let neededShort = $state(0);
  // Until measured (and on the server), the avatars alone: they fit anywhere.
  const names = $derived<"full" | "short" | null>(
    room <= 0
      ? null
      : neededFull > 0 && neededFull <= room
        ? "full"
        : neededShort > 0 && neededShort <= room
          ? "short"
          : null
  );
  const nameOf = (id: number, kind: "full" | "short"): string =>
    kind === "full" ? characterName(text(), id) : characterShortName(text(), id);

  const itemClass = $derived(["inline-flex shrink-0 items-center gap-1.5", nameClass]);
</script>

{#snippet item(id: number)}
  <CharAvatar {id} {size} alt={names === "full" ? "" : characterName(text(), id)} />
  {#if names}<span class="whitespace-nowrap" aria-hidden={names === "short" ? "true" : undefined}
      >{nameOf(id, names)}</span
    >{/if}
{/snippet}

{#snippet measure(kind: "full" | "short")}
  {#each ids as id (id)}
    <span class={itemClass}
      ><span class="shrink-0" style:width="{size}px" style:height="{size}px"></span><span
        class="whitespace-nowrap">{nameOf(id, kind)}</span
      ></span
    >
  {/each}
{/snippet}

<!-- Spans with list roles: the list may sit inside a button or a link. -->
<span class={["relative block min-w-0", className]} bind:clientWidth={room}>
  <span
    role="list"
    class={["flex items-center", names ? "flex-nowrap" : "flex-wrap"]}
    style:gap="{gapPx}px"
    aria-label={label}
  >
    {#each ids as id (id)}
      <span
        role="listitem"
        class="flex shrink-0"
        title={names === "full" ? undefined : characterName(text(), id)}
      >
        {#if link}
          <a href={`/characters?c=${id}`} class={[itemClass, "hover:text-hi"]}>{@render item(id)}</a
          >
        {:else}
          <span class={itemClass}>{@render item(id)}</span>
        {/if}
      </span>
    {/each}
  </span>
  <!-- The line as it would be with full names, and with given names, to measure them. The
       clip keeps the wider line from widening the page. -->
  <span class="pointer-events-none invisible absolute inset-0 overflow-hidden" aria-hidden="true">
    <span
      class="absolute top-0 left-0 flex w-max flex-nowrap"
      style:gap="{gapPx}px"
      bind:clientWidth={neededFull}
    >
      {@render measure("full")}
    </span>
    <span
      class="absolute top-0 left-0 flex w-max flex-nowrap"
      style:gap="{gapPx}px"
      bind:clientWidth={neededShort}
    >
      {@render measure("short")}
    </span>
  </span>
</span>

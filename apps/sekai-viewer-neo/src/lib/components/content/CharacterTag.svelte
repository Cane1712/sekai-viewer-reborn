<script lang="ts">
  // One character: their avatar with their name beside it; where the full name does not fit, the
  // given name; where that does not fit either, the avatar alone (DESIGN.md › Game content ›
  // Characters). A name that does not fit wraps to a second line, which the tag clips; the tag
  // tries the full name again whenever its surroundings resize. Screen readers always read the
  // full name. `whole` keeps the full name on the line (table cells, whose column grows to it).
  // With `nameFrom`, the name shows only from that breakpoint. `stack` puts the name under the
  // avatar, the given name when the full one would be cut, truncated past that.
  import { tick } from "svelte";
  import { characterName, characterShortName } from "#lib/content-labels.js";
  import { useText } from "#lib/i18n/context.js";
  import CharAvatar from "./CharAvatar.svelte";

  let {
    id,
    size = 20,
    stack = false,
    whole = false,
    nameFrom,
    selected = false,
    class: className = "",
    nameClass = "",
    avatarClass = ""
  }: {
    id: number;
    /** The avatar's size in px. */
    size?: number;
    /** The name under the avatar instead of beside it. */
    stack?: boolean;
    /** The full name always shows, on the avatar's line (a table cell grows to it). */
    whole?: boolean;
    /** The breakpoint from which the name shows; below it, the avatar alone. */
    nameFrom?: "sm" | "lg";
    selected?: boolean;
    class?: string;
    nameClass?: string;
    avatarClass?: string;
  } = $props();

  const text = useText();
  const name = $derived(characterName(text(), id));
  const shortName = $derived(characterShortName(text(), id));
  const hiddenName = $derived(
    nameFrom === "sm" ? "max-sm:sr-only" : nameFrom === "lg" ? "max-lg:sr-only" : ""
  );

  // Whether the given name stands in for the full one.
  let short = $state(false);
  let tag = $state<HTMLElement>();
  let label = $state<HTMLElement>();

  /** Whether the full name, as laid out now, does not fit. */
  const cut = (): boolean => {
    if (!tag || !label) return false;
    if (stack) return label.scrollWidth > label.clientWidth;
    return label.getBoundingClientRect().top >= tag.getBoundingClientRect().bottom - 1;
  };
  // Lays the full name out, then keeps it or takes the given name; both before the next paint.
  // `decidedAt` is the surroundings' width with the full name laid out.
  let run = 0;
  let decidedAt = 0;
  const fit = async (): Promise<void> => {
    if (whole) return;
    const mine = (run += 1);
    short = false;
    await tick();
    if (mine !== run) return;
    decidedAt = tag?.parentElement?.clientWidth ?? 0;
    short = shortName !== name && cut();
  };

  $effect(() => {
    void name;
    void shortName;
    void fit();
    const around = tag?.parentElement;
    if (!around || typeof ResizeObserver === "undefined") return;
    // Only more room can bring the full name back, and only less can take it away: a parent
    // that shrinks to the given name must not set off another try.
    const observer = new ResizeObserver(() => {
      const width = around.clientWidth;
      if (short ? width <= decidedAt : width >= decidedAt) return;
      void fit();
    });
    observer.observe(around);
    return () => observer.disconnect();
  });
</script>

{#snippet shown()}
  {#if short}<span aria-hidden="true">{shortName}</span><span class="sr-only">{name}</span
    >{:else}{name}{/if}
{/snippet}

{#if stack}
  <span
    bind:this={tag}
    class={["inline-flex min-w-0 flex-col items-center gap-1 text-center", className]}
    title={short ? name : undefined}
  >
    <CharAvatar {id} {size} {selected} class={avatarClass} />
    <span bind:this={label} class={["w-full min-w-0 truncate", nameClass]}>{@render shown()}</span>
  </span>
{:else}
  <span
    bind:this={tag}
    class={[
      "inline-flex items-center gap-x-1.5",
      whole ? "flex-nowrap" : "max-w-full min-w-0 flex-wrap overflow-hidden",
      className
    ]}
    style:height={whole ? undefined : `max(${size}px, 1lh)`}
    title={name}
  >
    <CharAvatar {id} {size} {selected} class={avatarClass} />
    <span bind:this={label} class={["whitespace-nowrap", hiddenName, nameClass]}
      >{@render shown()}</span
    >
  </span>
{/if}

<script lang="ts">
  // The 26 characters grouped by unit, each group behind its unit color tick (DESIGN.md: unit
  // colors only as ticks). Buttons toggle (`aria-pressed`, find) or links lead to a character
  // (`aria-current`, characters page). In link mode, `busy` names the character whose page is
  // loading: a ring runs around their avatar until it is in. `oshi` puts a ★ on the visitor's
  // oshi (characters page).
  import { unitCodes, unitColorByCode, unitMembers } from "@platform/sekai-domain";
  import checkIcon from "@iconify-icons/mdi/check";
  import CharAvatar from "#lib/components/content/CharAvatar.svelte";
  import Icon from "#lib/components/Icon.svelte";
  import { characterName, unitName } from "#lib/content-labels.js";
  import { useText } from "#lib/i18n/context.js";
  import { hit } from "#lib/motion/hit.js";
  import { motionOn } from "#lib/motion/motion-on.js";

  let {
    selected,
    ontoggle,
    hrefFor,
    layout = "rows",
    size = 44,
    label,
    busy = null,
    oshi = [],
    tick = false
  }: {
    selected: readonly number[];
    /** Toggle mode: called with the character tapped. */
    ontoggle?: (id: number) => void;
    /** Link mode: where each character leads. */
    hrefFor?: (id: number) => string;
    /** One row per unit, one scrolling strip, or wrapping unit groups. */
    layout?: "rows" | "strip" | "wrap";
    size?: number;
    label: string;
    /** Link mode: the character whose page is loading. */
    busy?: number | null;
    /** The visitor's oshi, each marked with a ★. */
    oshi?: readonly number[];
    /** Toggle mode: a tick on each chosen avatar too (the welcome sheet's oshi step). */
    tick?: boolean;
  } = $props();
  const text = useText();

  let strip = $state<HTMLElement>();
  // The strip centres the one chosen character: at once on arrival, then gliding with each
  // choice.
  let stripPlaced = false;
  $effect(() => {
    if (layout !== "strip" || !strip) return;
    if (selected.length !== 1) return;
    const current = strip.querySelector<HTMLElement>(`[data-character="${selected[0]}"]`);
    if (!current) return;
    const box = strip.getBoundingClientRect();
    const item = current.getBoundingClientRect();
    const left = strip.scrollLeft + item.left - box.left - (box.width - item.width) / 2;
    strip.scrollTo({ left, behavior: stripPlaced && motionOn() ? "smooth" : "instant" });
    stripPlaced = true;
  });
</script>

<nav
  bind:this={strip}
  aria-label={label}
  class={[
    layout === "rows" && "flex flex-col gap-2",
    layout === "strip" && "no-scrollbar -mx-4 flex gap-4 overflow-x-auto px-4 py-1",
    layout === "wrap" && "flex flex-wrap gap-x-6 gap-y-3"
  ]}
>
  {#each unitCodes as unit (unit)}
    <div class="flex shrink-0 items-center gap-2" role="group" aria-label={unitName(text(), unit)}>
      <span class="w-1.5 self-stretch" style:background={unitColorByCode[unit]} aria-hidden="true"
      ></span>
      <div class={["flex gap-1.5", layout === "rows" && "flex-wrap"]}>
        {#each unitMembers[unit] as id (id)}
          {@const on = selected.includes(id)}
          {@const name = oshi.includes(id)
            ? `${characterName(text(), id)} (${text().t("me.oshi.title")})`
            : characterName(text(), id)}
          {#if hrefFor}
            <a
              href={hrefFor(id)}
              class="press relative flex rounded-full p-0.5"
              data-character={id}
              aria-current={on ? "page" : undefined}
              aria-label={name}
              title={name}
              data-sveltekit-reset="false"
            >
              <CharAvatar {id} {size} selected={on} />
              {#if oshi.includes(id)}
                <span
                  class="pointer-events-none absolute -right-0.5 -bottom-0.5 flex size-4 items-center justify-center bg-hi text-[10px] leading-none text-bg"
                  aria-hidden="true">★</span
                >
              {/if}
              {#if busy === id}
                <span
                  class="char-busy pointer-events-none absolute -inset-0.5 rounded-full border-2 border-transparent border-t-brand border-r-brand"
                  aria-hidden="true"
                ></span>
              {/if}
            </a>
          {:else}
            <button
              type="button"
              class="press relative flex rounded-full p-0.5"
              data-character={id}
              aria-pressed={on}
              aria-label={characterName(text(), id)}
              title={characterName(text(), id)}
              use:hit
              onclick={() => ontoggle?.(id)}
            >
              <CharAvatar {id} {size} selected={on} />
              {#if tick && on}
                <span
                  class="pointer-events-none absolute -right-0.5 -bottom-0.5 flex size-4 items-center justify-center bg-hi text-bg"
                  aria-hidden="true"><Icon icon={checkIcon} size={12} /></span
                >
              {/if}
            </button>
          {/if}
        {/each}
      </div>
    </div>
  {/each}
</nav>

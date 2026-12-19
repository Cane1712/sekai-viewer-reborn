<script lang="ts">
  import { pageUrl } from "#lib/layers/controller.js";
  import { useText } from "#lib/i18n/context.js";
  import { hit } from "#lib/motion/hit.js";
  import { findNavEntry, navEntries } from "#lib/nav.js";

  const text = useText();
  const current = $derived(findNavEntry(pageUrl().pathname));
</script>

<nav
  aria-label={text().t("nav.label")}
  class="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg [view-transition-name:dock] px-3 pt-2 pb-[max(env(safe-area-inset-bottom),12px)] lg:hidden"
>
  <ul class="grid grid-cols-4 gap-1">
    {#each navEntries as entry (entry.id)}
      {@const active = current?.id === entry.id}
      <li>
        <a
          href={entry.href}
          aria-current={active ? "page" : undefined}
          use:hit
          class={[
            "chamfer press relative flex min-h-11 items-center justify-center px-0.5 text-xs font-black",
            active ? "text-brand-fg" : "bg-surf text-fg"
          ]}
        >
          {#if active}
            <span
              class="chamfer absolute inset-0 bg-brand [view-transition-name:dock-pill]"
              aria-hidden="true"
            ></span>
          {/if}
          <span
            class={["relative", active && "pop-in"]}
            style:view-transition-name={active ? `dock-label-${entry.id}` : undefined}
            >{text().t(entry.labelKey)}</span
          >
        </a>
      </li>
    {/each}
  </ul>
</nav>

<script lang="ts">
  import { pageUrl } from "#lib/layers/controller.js";
  import Kbd from "./Kbd.svelte";
  import { prefs } from "#lib/prefs/prefs.svelte.js";
  import { useText } from "#lib/i18n/context.js";
  import { hit } from "#lib/motion/hit.js";
  import { findNavEntry, navEntries } from "#lib/nav.js";

  const text = useText();
  const current = $derived(findNavEntry(pageUrl().pathname));
</script>

<nav
  aria-label={text().t("nav.label")}
  class="hidden w-(--shell-left) shrink-0 border-r border-line px-4 py-6 lg:block"
>
  <ul class="sticky top-[calc(var(--shell-top)+24px)] flex flex-col gap-1">
    {#each navEntries as entry, index (entry.id)}
      {@const active = current?.id === entry.id}
      <li>
        <a
          href={entry.href}
          aria-current={active ? "page" : undefined}
          use:hit
          class={[
            "group chamfer press relative flex min-h-11 items-center px-4 font-bold",
            active ? "text-brand-fg" : "text-fg hover:bg-(--lane) hover:text-hi"
          ]}
        >
          {#if active}
            <span
              class="chamfer absolute inset-0 bg-brand [view-transition-name:nav-pill]"
              aria-hidden="true"
            ></span>
          {/if}
          <span
            class={["relative", active && "pop-in font-black"]}
            style:view-transition-name={active ? `nav-label-${entry.id}` : undefined}
            >{text().t(entry.labelKey)}</span
          >
          {#if prefs.current.shortcuts}
            <span
              class="relative ml-auto opacity-0 transition-opacity duration-(--dur-quick) group-hover:opacity-100 group-focus-visible:opacity-100 touch:hidden!"
            >
              <Kbd keys={[String(index + 1)]} tone="soft" />
            </span>
          {/if}
        </a>
      </li>
    {/each}
  </ul>
</nav>

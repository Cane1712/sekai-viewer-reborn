<script lang="ts">
  // Special thanks (DESIGN.md › Support): the top tier's names, on Now and in Settings' Support
  // card. Nothing shows until they load, or when the tier is empty.
  import heart from "@iconify-icons/mdi/heart";
  import { onMount } from "svelte";
  import Icon from "#lib/components/Icon.svelte";
  import { useText } from "#lib/i18n/context.js";
  import { topSupportersStore } from "./top-supporters.svelte.js";

  let { class: className = "" }: { class?: string } = $props();
  const text = useText();
  onMount(() => topSupportersStore.load());
  const names = $derived(topSupportersStore.current?.names ?? []);
</script>

{#if names.length > 0}
  <p class={["flex items-start gap-2 text-xs", className]}>
    <Icon icon={heart} size={14} class="mt-0.5 shrink-0" />
    <span
      ><span class="font-black">{text().t("support.thanks")}</span>
      <span class="sr-only">:</span>
      {names.join(" · ")}</span
    >
  </p>
{/if}

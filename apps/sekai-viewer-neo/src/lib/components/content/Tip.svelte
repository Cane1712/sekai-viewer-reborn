<script lang="ts">
  // A one-time tip under the thing it explains (DESIGN.md › Onboarding). Shown only in the
  // browser, after mount, until dismissed.
  import { onMount, type Snippet } from "svelte";
  import { useText } from "#lib/i18n/context.js";
  import { hit } from "#lib/motion/hit.js";
  import { tips, type TipId } from "#lib/tips/tips.svelte.js";

  let { id, children }: { id: TipId; children: Snippet } = $props();
  const text = useText();
  let mounted = $state(false);
  onMount(() => {
    mounted = true;
  });
</script>

{#if mounted && tips.shows(id)}
  <div
    role="note"
    class="flex items-center gap-3 border border-line2 border-l-2 border-l-hi bg-surf py-2 pr-2 pl-3 text-sm"
  >
    <p class="min-w-0 flex-1">{@render children()}</p>
    <button
      type="button"
      class="press min-h-9 shrink-0 px-3 text-sm font-bold text-hi hover:underline"
      use:hit
      onclick={() => tips.dismiss(id)}>{text().t("tips.gotIt")}</button
    >
  </div>
{/if}

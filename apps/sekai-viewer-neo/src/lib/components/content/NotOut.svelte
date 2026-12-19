<script lang="ts">
  // "Not out yet": content the game has not released on the chosen server, listed because the
  // visitor chose to see it (settings › Spoilers). A dashed, muted badge beside its name.
  import { useText } from "#lib/i18n/context.js";

  let { class: className = "" }: { class?: string } = $props();
  const text = useText();
</script>

<span
  class={[
    "inline-flex shrink-0 items-center border border-dashed border-line2 bg-surf px-1.5 py-0.5 font-mono text-[11px] font-bold whitespace-nowrap text-muted",
    className
  ]}>{text().t("spoilers.notOut")}</span
>

<script lang="ts">
  let { keys, tone = "plain" }: { keys: readonly string[]; tone?: "plain" | "soft" } = $props();
</script>

<span class="inline-flex items-center gap-1" aria-hidden="true">
  {#each keys as key, index (index)}
    <kbd
      class={[
        "inline-flex min-w-6 items-center justify-center border px-1.5 py-0.5 font-mono text-xs",
        tone === "soft" ? "border-line2 text-muted" : "border-line2 bg-bg text-fg"
      ]}>{key}</kbd
    >
  {/each}
</span>

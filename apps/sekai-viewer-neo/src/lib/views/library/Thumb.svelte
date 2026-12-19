<script lang="ts">
  // An image of a list row or grid tile; a plain tile while it loads or when it is missing.
  let {
    src,
    alt = "",
    fit = "cover",
    class: className = ""
  }: { src: string | null; alt?: string; fit?: "cover" | "contain"; class?: string } = $props();

  let failed = $state(false);
  $effect(() => {
    void src;
    failed = false;
  });
</script>

<span class={["relative block shrink-0 overflow-hidden bg-line", className]}>
  {#if src && !failed}
    <img
      {src}
      {alt}
      loading="lazy"
      decoding="async"
      class={["absolute inset-0 size-full", fit === "cover" ? "object-cover" : "object-contain"]}
      onerror={() => (failed = true)}
    />
  {/if}
</span>

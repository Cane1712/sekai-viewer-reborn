<script lang="ts">
  let { size = "md" }: { size?: "md" | "lg" } = $props();
  const first = [..."SEKAI"];
  const second = [..."VIEWER"];
</script>

<span
  class={[
    "inline-flex items-baseline gap-[0.25em] font-display font-black tracking-[0.02em] whitespace-nowrap font-stretch-62%",
    size === "lg" ? "text-[28px]" : "text-[22px]"
  ]}
  aria-label="SEKAI VIEWER"
  ><span aria-hidden="true"
    >{#each first as letter, i (i)}<span class="wordmark-letter" style:--i={i}>{letter}</span
      >{/each}</span
  >
  <span class="wordmark-glint inline-block text-brand-tint" aria-hidden="true"
    >{#each second as letter, i (i)}<span class="wordmark-letter" style:--i={i + 6}>{letter}</span
      >{/each}</span
  ></span
>

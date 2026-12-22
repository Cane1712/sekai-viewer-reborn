<script lang="ts">
  // "Happening now": the accent badge with a live dot; `urgent` (under 6 h left) blinks it faster.
  // `signal` (the Now hero) sends waves from the dot and adds level bars, like a broadcast.
  let {
    label = "ON AIR",
    urgent = false,
    signal = false
  }: { label?: string; urgent?: boolean; signal?: boolean } = $props();
</script>

<span
  class="chamfer inline-flex items-center gap-1.5 bg-now px-2 py-0.5 font-mono text-[11px] font-bold text-white"
>
  <span
    class={[
      "size-1.5 rounded-full bg-white",
      signal ? "live-dot relative" : "animate-pulse motion-reduce:animate-none",
      urgent && (signal ? "[--live-ping:0.7s]" : "[animation-duration:0.6s]")
    ]}
  ></span>
  {label}
  {#if signal}
    <span class="flex h-2.5 items-end gap-px" aria-hidden="true">
      {#each [0.62, 0.48, 0.74] as beat, index (index)}
        <span
          class="live-level h-full w-0.5 bg-white"
          style:--beat="{beat}s"
          style:--level={[0.5, 0.9, 0.65][index]}
        ></span>
      {/each}
    </span>
  {/if}
</span>

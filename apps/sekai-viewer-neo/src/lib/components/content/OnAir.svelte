<script lang="ts">
  // "Happening now": the accent badge with a live dot; `urgent` (under 6 h left) blinks it faster.
  let { label = "ON AIR", urgent = false }: { label?: string; urgent?: boolean } = $props();
</script>

<span
  class="chamfer inline-flex items-center gap-1.5 bg-now px-2 py-0.5 font-mono text-[11px] font-bold text-white"
>
  <span
    class={[
      "size-1.5 animate-pulse rounded-full bg-white motion-reduce:animate-none",
      urgent && "[animation-duration:0.6s]"
    ]}
  ></span>
  {label}
</span>

<script lang="ts">
  // A read-only figure: square, never chamfered. The value wraps rather than being cut off:
  // a narrow tile on a phone shows it in full on two lines.
  // `icon`: the game's mark for the figure (the total power mic, a skill type), before the value.
  let {
    label,
    value,
    mono = true,
    icon
  }: { label: string; value: string; mono?: boolean; icon?: string | null } = $props();
</script>

<div class="flex min-w-0 flex-col gap-0.5 border border-line bg-surf px-3 py-2">
  <span class="truncate text-xs text-muted">{label}</span>
  <span
    class={[
      "flex items-center gap-1.5 text-base/tight font-black text-pretty wrap-anywhere",
      mono && "font-mono"
    ]}
  >
    {#if icon}<img src={icon} alt="" class="size-5 shrink-0 object-contain" />{/if}{value}</span
  >
</div>

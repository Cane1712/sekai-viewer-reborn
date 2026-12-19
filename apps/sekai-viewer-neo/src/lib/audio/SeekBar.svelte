<script lang="ts">
  // The player's position: a bar with the time played and the length. A native range input
  // over it does the work (pointer, touch, arrow keys, screen readers); the bar draws it.
  import { useText } from "#lib/i18n/context.js";
  import { playTime } from "./play-time.js";

  let {
    time,
    total,
    onseek,
    disabled = false,
    thick = false
  }: {
    /** Seconds played. */
    time: number;
    /** The length in seconds; 0 while unknown. */
    total: number;
    onseek: (seconds: number) => void;
    disabled?: boolean;
    /** A heavier bar and a square handle (the song layer's player). */
    thick?: boolean;
  } = $props();
  const text = useText();

  /** The position under the finger while it drags, shown before the audio gets there. */
  let dragging = $state<number | null>(null);
  const shown = $derived(dragging ?? time);
  const ratio = $derived(total > 0 ? Math.min(1, Math.max(0, shown / total)) : 0);

  const value = (event: Event): number => Number((event.currentTarget as HTMLInputElement).value);
</script>

<div class="flex min-w-0 flex-1 flex-col gap-1">
  <div class="relative h-11">
    <div
      class={[
        "absolute inset-x-0 top-1/2 -translate-y-1/2 overflow-hidden bg-line",
        thick ? "h-2" : "h-1"
      ]}
    >
      <div
        class="h-full origin-left bg-hi"
        style:transform={`scaleX(${ratio})`}
        aria-hidden="true"
      ></div>
    </div>
    <div
      class="pointer-events-none absolute inset-x-0 top-1/2 h-0"
      style:transform={`translateX(${ratio * 100}%)`}
      aria-hidden="true"
    >
      <span class={["block -translate-1/2 bg-hi", thick ? "size-4" : "h-3.5 w-1.5"]}></span>
    </div>
    <input
      type="range"
      class="absolute inset-0 size-full cursor-pointer opacity-0 disabled:cursor-default"
      min="0"
      max={total > 0 ? total : 1}
      step="1"
      value={Math.floor(shown)}
      {disabled}
      aria-label={text().t("player.position")}
      aria-valuetext={text().f("player.positionOf", {
        time: playTime(shown),
        total: playTime(total)
      })}
      oninput={(event) => (dragging = value(event))}
      onchange={(event) => {
        dragging = null;
        onseek(value(event));
      }}
    />
  </div>
  <div class="flex justify-between font-mono text-xs text-muted" aria-hidden="true">
    <span>{playTime(shown)}</span>
    <span>{total > 0 ? playTime(total) : "—"}</span>
  </div>
</div>

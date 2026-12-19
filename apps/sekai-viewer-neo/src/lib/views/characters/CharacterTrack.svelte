<script lang="ts">
  // A character's track (spec II.3, desktop): the last year as two lanes, new cards as short
  // notes and the events on their banner as long notes, with the judgment line at now.
  import type { CardListItem } from "#lib/server/loaders/cards.js";
  import type { EventRow } from "#lib/server/loaders/events-list.js";
  import { useText } from "#lib/i18n/context.js";

  let {
    cards,
    events,
    color,
    now,
    label
  }: {
    cards: readonly CardListItem[];
    events: readonly EventRow[];
    color: string;
    now: number;
    label: string;
  } = $props();
  const text = useText();

  const DAY = 86_400_000;
  const from = $derived(now - 365 * DAY);
  const to = $derived(now + 30 * DAY);
  const x = (time: number): number => ((time - from) / (to - from)) * 100;
  const inRange = (time: number | null): time is number =>
    time !== null && time >= from && time <= to;

  const cardNotes = $derived(cards.filter((card) => inRange(card.releaseAt)));
  const eventNotes = $derived(
    events.filter(
      (event) =>
        event.startAt !== null &&
        event.aggregateAt !== null &&
        event.aggregateAt >= from &&
        event.startAt <= to
    )
  );
  const years = $derived(
    [new Date(from).getFullYear() + 1, new Date(to).getFullYear()]
      .filter((year, index, all) => all.indexOf(year) === index)
      .map((year) => ({ year, at: new Date(year, 0, 1).getTime() }))
      .filter((item) => inRange(item.at))
  );
  // Year labels give way to the NOW label.
  const yearLabels = $derived(years.filter((item) => Math.abs(x(item.at) - x(now)) > 8));
</script>

<figure class="flex flex-col gap-1.5">
  <svg
    viewBox="0 0 100 40"
    preserveAspectRatio="none"
    class="lanes h-28 w-full border border-line bg-surf"
    role="img"
    aria-label={label}
  >
    {#each years as item (item.year)}
      <line
        x1={x(item.at)}
        x2={x(item.at)}
        y1="0"
        y2="40"
        class="stroke-line2"
        stroke-width="0.3"
      />
    {/each}
    {#each eventNotes as event (event.id)}
      <rect
        x={Math.max(0, x(event.startAt ?? from))}
        y="22"
        width={Math.max(1, x(event.aggregateAt ?? to) - Math.max(0, x(event.startAt ?? from)))}
        height="9"
        fill={color}
      />
    {/each}
    {#each cardNotes as card (card.id)}
      <rect x={x(card.releaseAt ?? from) - 0.6} y="8" width="1.2" height="9" class="fill-hi" />
    {/each}
    <line x1={x(now)} x2={x(now)} y1="0" y2="40" class="stroke-now" stroke-width="0.6" />
  </svg>
  <div class="relative h-4 font-mono text-[10px] text-muted" aria-hidden="true">
    {#each yearLabels as item (item.year)}
      <span class="absolute -translate-x-1/2" style:left="{x(item.at)}%">{item.year}</span>
    {/each}
    <span class="absolute -translate-x-1/2 font-bold text-now" style:left="{x(now)}%"
      >{text().t("characters.track.now")}</span
    >
  </div>
  <figcaption class="text-xs text-muted">{text().t("characters.track.hint")}</figcaption>
</figure>

<script lang="ts">
  // A character's track (spec II.3, desktop): the last year as two lanes, new cards as short notes and
  // the events on their banner as long notes, with the judgment line at now. Each note opens its
  // card or event as a layer; hover or focus shows what it is (`track-notes.ts`).
  import type { Region } from "@platform/sekai-domain";
  import { rarityName } from "#lib/content-labels.js";
  import { formatDate } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import type { CardListItem } from "#lib/server/loaders/cards.js";
  import type { EventRow } from "#lib/server/loaders/events-list.js";
  import LayerLink from "../LayerLink.svelte";
  import { cardNotes, eventNotes, tipSide, trackRange, trackX } from "./track-notes.js";

  let {
    cards,
    events,
    color,
    now,
    region,
    label
  }: {
    cards: readonly CardListItem[];
    events: readonly EventRow[];
    color: string;
    now: number;
    region: Region;
    label: string;
  } = $props();
  const text = useText();

  const range = $derived(trackRange(now));
  const x = (time: number): number => trackX(time, range);
  const cardsOn = $derived(cardNotes(cards, range));
  const eventsOn = $derived(eventNotes(events, range));
  const years = $derived(
    [new Date(range.from).getFullYear() + 1, new Date(range.to).getFullYear()]
      .filter((year, index, all) => all.indexOf(year) === index)
      .map((year) => ({ year, at: new Date(year, 0, 1).getTime() }))
      .filter((item) => item.at >= range.from && item.at <= range.to)
  );
  // Year labels give way to the NOW label.
  const yearLabels = $derived(years.filter((item) => Math.abs(x(item.at) - x(now)) > 8));

  const date = (time: number | null): string => formatDate(time, text().locale);
  const cardLine = (card: CardListItem): string =>
    `${rarityName(text(), card.rarity)} ${card.prefix ?? ""}`.trim();
  const eventLine = (event: EventRow): string =>
    `${event.name} · ${date(event.startAt)} – ${date(event.aggregateAt)}`;

  const tipClass = (side: "start" | "center" | "end"): string => {
    if (side === "start") return "left-0";
    if (side === "end") return "right-0";
    return "left-1/2 -translate-x-1/2";
  };
  const noteClass =
    "group absolute flex justify-center outline-none focus-visible:outline-2 focus-visible:outline-hi";
  const tipBase =
    "pointer-events-none absolute bottom-full z-10 mb-1 hidden w-max max-w-64 flex-col gap-0.5 border border-line bg-surf px-2 py-1 text-left text-xs font-bold text-fg group-hover:flex group-focus-visible:flex";
</script>

<figure class="flex flex-col gap-1.5">
  <div
    class="lanes relative h-28 w-full border border-line bg-surf"
    role="group"
    aria-label={label}
  >
    <svg
      viewBox="0 0 100 40"
      preserveAspectRatio="none"
      class="absolute inset-0 size-full"
      aria-hidden="true"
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
      <line x1={x(now)} x2={x(now)} y1="0" y2="40" class="stroke-now" stroke-width="0.6" />
    </svg>
    {#each eventsOn as note (note.event.id)}
      <LayerLink
        href={`/event/${region}/${note.event.id}`}
        class={[noteClass, "top-[55%] h-[22.5%]"]}
        style="left: {note.x}%; width: {note.width}%"
        aria-label={eventLine(note.event)}
      >
        <span class="size-full opacity-90 group-hover:opacity-100" style:background={color}></span>
        <span class={[tipBase, tipClass(tipSide(note.x))]} aria-hidden="true">
          <span>{note.event.name}</span>
          <span class="font-mono font-normal text-muted"
            >{date(note.event.startAt)} – {date(note.event.aggregateAt)}</span
          >
        </span>
      </LayerLink>
    {/each}
    {#each cardsOn as note (note.at)}
      {@const first = note.cards[0]}
      {#if first}
        <LayerLink
          href={`/card/${region}/${first.id}`}
          class={[noteClass, "top-[20%] h-[22.5%] w-4 -translate-x-1/2"]}
          style="left: {note.x}%"
          aria-label={`${note.cards.map(cardLine).join(", ")} · ${date(note.at)}`}
        >
          <span class="h-full w-[3px] bg-hi group-hover:w-1"></span>
          <span class={[tipBase, tipClass(tipSide(note.x))]} aria-hidden="true">
            {#each note.cards as card (card.id)}
              <span>{cardLine(card)}</span>
            {/each}
            <span class="font-mono font-normal text-muted">{date(note.at)}</span>
          </span>
        </LayerLink>
      {/if}
    {/each}
  </div>
  <div class="relative h-4 font-mono text-[10px] text-muted" aria-hidden="true">
    {#each yearLabels as item (item.year)}
      <span class="absolute -translate-x-1/2" style:left="{x(item.at)}%">{item.year}</span>
    {/each}
    <span class="absolute -translate-x-1/2 font-bold text-now" style:left="{x(now)}%"
      >{text().t("characters.track.now")}</span
    >
  </div>
</figure>

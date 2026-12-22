<script lang="ts">
  // The event hero of Now (spec II.1): the current event with ON AIR, its day, a countdown and
  // its progress; without one, the latest event. Behind it on the right, the event's logo; without
  // one, the playfield: perspective lanes, the judgment line and falling notes, one in the accent
  // (spec V). While it is on air, faint notes fall down the lanes, ON AIR sends its signal and the
  // progress bar runs (DESIGN.md › Motion › Live effects).
  import {
    eventPhase,
    eventProgress,
    type EventSummary,
    type Region
  } from "@platform/sekai-domain";
  import OnAir from "#lib/components/content/OnAir.svelte";
  import UnitIcon from "#lib/components/content/UnitIcon.svelte";
  import { eventTypeName, unitName } from "#lib/content-labels.js";
  import { assets } from "#lib/data/assets.js";
  import { formatDate, remaining } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import LayerLink from "../LayerLink.svelte";
  import Countdown from "#lib/components/content/Countdown.svelte";
  import LiveBar from "#lib/components/content/LiveBar.svelte";
  import { pauseOffscreen } from "#lib/motion/pause-offscreen.js";
  import UrgencyStripes from "#lib/components/content/UrgencyStripes.svelte";
  import { urgencyLevel } from "#lib/components/content/countdown.js";

  let { event, region, now }: { event: EventSummary; region: Region; now: number } = $props();
  const text = useText();

  const phase = $derived(eventPhase(event, now));
  const live = $derived(phase === "ongoing");
  const end = $derived(event.aggregateAt ?? event.closedAt);
  const left = $derived(end === null ? null : remaining(end, now));
  const progress = $derived(
    event.startAt !== null && end !== null ? eventProgress(event.startAt, end, now) : null
  );
  const href = $derived(`/event/${region}/${event.id}`);
  const urgency = $derived(live && end !== null ? urgencyLevel(end - now) : 0);

  const logo = $derived(assets.eventLogo(event.assetBundleName, region));
  let logoFailed = $state(false);
  $effect(() => {
    void logo;
    logoFailed = false;
  });
  // Fixed, so the server and the browser render the same notes. The lanes are 48 px wide; from lg
  // the notes fall between the text and the logo.
  const notes = [
    { lane: 1, wide: 11, fall: 3.6, delay: -0.4 },
    { lane: 5, wide: 14, fall: 4.4, delay: -3.1 },
    { lane: 3, wide: 12, fall: 4, delay: -2 },
    { lane: 6, wide: 16, fall: 3.8, delay: -1.2 }
  ];
  let height = $state(210);
  const showLogo = $derived(Boolean(logo) && !logoFailed);
</script>

<section
  use:pauseOffscreen
  bind:clientHeight={height}
  class="lanes relative overflow-hidden bg-hero text-brand-fg"
  aria-label={text().t(live ? "now.hero.current" : "now.hero.latest")}
>
  <!-- On narrow screens the text spans the whole hero, so neither the playfield nor the logo is
       drawn: nothing may stand out under the text. -->
  <svg
    class={[
      "pointer-events-none absolute inset-y-0 right-0 hidden h-full w-3/5 opacity-50",
      !showLogo && "md:block"
    ]}
    viewBox="0 0 300 200"
    preserveAspectRatio="xMaxYMid slice"
    aria-hidden="true"
  >
    {#each [-2, -1, 0, 1, 2] as lane (lane)}
      <line
        x1={150 + lane * 14}
        y1="0"
        x2={150 + lane * 70}
        y2="200"
        stroke="currentColor"
        stroke-opacity="0.35"
      />
    {/each}
    <line
      x1="0"
      y1="168"
      x2="300"
      y2="168"
      stroke="currentColor"
      stroke-width="2"
      stroke-opacity="0.8"
    />
    <rect x="96" y="120" width="40" height="7" fill="currentColor" fill-opacity="0.85" />
    <rect x="178" y="70" width="28" height="5" fill="currentColor" fill-opacity="0.7" />
    <rect x="150" y="140" width="46" height="8" fill="var(--now)" />
  </svg>

  {#if logo && !logoFailed}
    <!-- The logo is the background on the right (decoration: the name is the heading); from md,
         where it can run under the text, it steps back. -->
    <img
      src={logo}
      alt=""
      class="pointer-events-none absolute inset-y-0 right-3 m-auto max-h-[78%] w-[55%] object-contain object-right hidden opacity-60 md:block lg:right-8 lg:w-2/5 lg:opacity-100"
      onerror={() => (logoFailed = true)}
    />
  {/if}

  {#if live && end !== null}
    <UrgencyStripes {end} {now} class="inset-0" />
  {/if}
  {#if live && urgency < 2}
    <div
      class="pointer-events-none absolute inset-0 opacity-25"
      style:--lane-h="{height + 24}px"
      aria-hidden="true"
    >
      {#each notes as note (note.lane)}
        <span
          class="note left-[calc(var(--lane)*48px+6px)] bg-brand-fg lg:left-[calc(var(--wide)*48px+6px)]"
          style:--lane={note.lane}
          style:--wide={note.wide}
          style:--fall="{note.fall}s"
          style:--delay="{note.delay}s"
        ></span>
      {/each}
    </div>
  {/if}

  <div class="relative flex flex-col gap-2 p-5 lg:p-6">
    <div class="flex flex-wrap items-center gap-2 text-xs">
      {#if live}
        <OnAir
          signal
          urgent={urgency > 0}
          label={progress
            ? text().f("now.hero.onAirDay", { day: progress.day })
            : text().t("content.onAir")}
        />
      {:else}
        <span class="border border-brand-fg/50 px-2 py-0.5 font-mono font-bold"
          >{text().t(phase === "aggregating" ? "now.hero.tallying" : "now.hero.latestBadge")}</span
        >
      {/if}
      <span class="inline-flex items-center gap-1 text-brand-fg/80"
        >{#if event.unit && event.unit !== "none"}<UnitIcon
            unit={event.unit}
            size={16}
            decorative
          />{unitName(text(), event.unit)} ·{/if}
        {eventTypeName(text(), event.eventType)}</span
      >
    </div>
    <h2 class="max-w-[36ch] text-2xl/tight font-black lg:text-3xl/tight">
      <!-- Stretched over the whole hero: a tap anywhere opens the event. -->
      <LayerLink
        {href}
        class="after:absolute after:inset-0 after:z-10 after:content-[''] hover:underline"
        >{event.name}</LayerLink
      >
    </h2>
    {#if live && left && end !== null}
      <p class="flex items-baseline gap-2">
        <Countdown
          {end}
          {now}
          bar
          class="font-display text-4xl font-black italic lg:text-5xl"
          message={(days, clock) => text().f("now.hero.countdown", { days, clock })}
        />
        <span class="text-sm text-brand-fg/80">{text().t("now.hero.untilEnd")}</span>
      </p>
      <!-- In the last hour the countdown's own bar takes the progress bar's place. -->
      {#if progress && urgency < 2}
        <LiveBar
          fraction={progress.fraction}
          label={text().t("now.hero.progress")}
          class="h-1.5 max-w-md bg-brand-fg/25"
        />
      {/if}
    {:else}
      <p class="font-mono text-sm text-brand-fg/80">
        {text().f("now.hero.ended", { date: formatDate(end, text().locale) })}
      </p>
    {/if}
  </div>
</section>

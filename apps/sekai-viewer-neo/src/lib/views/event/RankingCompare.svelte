<script lang="ts">
  // Event › Ranking › Compare: one rank's cutoff in this event and up to four others on a shared
  // axis (time since the start, or time left), with each event's score at this event's point
  // (while it runs) or its final, and how far it is from this event's. "+ Event" suggests events
  // like this one (`/api/ranking/<region>/events?like=`) and searches by name. The events, rank
  // and axis live in the view's URL (`?compare=`, `?crank=`, `?cmode=`).
  import { untrack } from "svelte";
  import type { RankingPoint, Region } from "@platform/sekai-domain";
  import closeIcon from "@iconify-icons/mdi/close";
  import plusIcon from "@iconify-icons/mdi/plus";
  import magnify from "@iconify-icons/mdi/magnify";
  import Icon from "#lib/components/Icon.svelte";
  import Segmented from "#lib/components/Segmented.svelte";
  import Button from "#lib/components/content/Button.svelte";
  import { centerCurrent } from "#lib/components/content/center-current.js";
  import Chip from "#lib/components/content/Chip.svelte";
  import Empty from "#lib/components/content/Empty.svelte";
  import Section from "#lib/components/content/Section.svelte";
  import UnitIcon from "#lib/components/content/UnitIcon.svelte";
  import { eventTypeName } from "#lib/content-labels.js";
  import { formatDate, formatNumber, formatPercent } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import { hit } from "#lib/motion/hit.js";
  import type { CompareEvent } from "#lib/server/loaders/ranking-compare.js";
  import { useView, withParam } from "../view-context.js";
  import CompareChart, { type CompareLine } from "./CompareChart.svelte";
  import {
    alignPoints,
    compareDomain,
    compareParam,
    COMPARE_DASHES,
    COMPARE_LETTERS,
    MAX_COMPARE_EVENTS,
    parseCompareIds,
    parseCompareMode,
    parseCompareRank,
    scoreAt,
    shareOf,
    type CompareMode
  } from "./compare-data.js";
  import { loadRankingGraph } from "./ranking-data.js";

  let {
    region,
    event,
    ranks,
    now,
    live
  }: {
    region: Region;
    /** This event. */
    event: CompareEvent;
    /** The ranks offered (the ranking chart's). */
    ranks: readonly number[];
    now: number;
    live: boolean;
  } = $props();
  const text = useText();
  const view = useView();

  const ids = $derived(parseCompareIds(view.url().searchParams.get("compare"), event.id));
  const rank = $derived(parseCompareRank(view.url().searchParams.get("crank"), ranks));
  const mode = $derived(parseCompareMode(view.url().searchParams.get("cmode")));
  const setIds = (next: readonly number[]): void =>
    view.setUrl(withParam(view.url(), "compare", compareParam(next)));
  const setRank = (value: number): void =>
    view.setUrl(withParam(view.url(), "crank", String(value)));
  const setMode = (value: CompareMode): void =>
    view.setUrl(withParam(view.url(), "cmode", value === "left" ? "left" : null));

  const getEvents = async (query: string): Promise<CompareEvent[]> => {
    const response = await fetch(`/api/ranking/${region}/events?${query}`, {
      headers: { accept: "application/json" }
    });
    if (!response.ok) throw new Error(`${response.status}`);
    return ((await response.json()) as { events?: CompareEvent[] }).events ?? [];
  };

  // The compared events' names and periods, fetched once each.
  const known = $state<Record<number, CompareEvent | null>>({});
  $effect(() => {
    const missing = ids.filter((id) => untrack(() => !(id in known)));
    if (missing.length === 0) return;
    for (const id of missing) known[id] = null;
    getEvents(`ids=${missing.join(",")}`).then(
      (events) => {
        for (const found of events) known[found.id] = found;
      },
      () => {
        for (const id of missing) delete known[id];
      }
    );
  });
  const compared = $derived(
    ids.flatMap((id, index) => {
      const found = known[id];
      return found ? [{ event: found, index }] : [];
    })
  );

  // Each event's line for the rank: missing while it loads, null when it failed.
  const graphs = $state<Record<string, RankingPoint[] | null>>({});
  const graphKey = (id: number): string => `${id}/${rank}`;
  $effect(() => {
    if (rank === null) return;
    for (const id of [event.id, ...ids]) {
      const key = graphKey(id);
      if (untrack(() => key in graphs)) continue;
      loadRankingGraph(region, id, rank).then(
        (points) => {
          graphs[key] = points;
        },
        () => {
          graphs[key] = null;
        }
      );
    }
  });
  const loading = $derived(
    rank !== null && [event.id, ...ids].some((id) => !(graphKey(id) in graphs))
  );

  const aligned = (target: CompareEvent): RankingPoint[] | null => {
    const points = graphs[graphKey(target.id)];
    return points ? alignPoints(points, target, mode) : null;
  };
  const baseLine = $derived(aligned(event));
  const nowAt = $derived.by(() => {
    if (!live) return null;
    return now - (mode === "start" ? event.startAt : event.endAt);
  });
  /** Where this event's latest score is on the axis while it runs; null once it has ended. */
  const pointAt = $derived(live ? (baseLine?.at(-1)?.at ?? null) : null);
  /** Each event's score at this event's latest point while it runs, else its final. */
  const valueOf = (line: RankingPoint[] | null): number | null => {
    if (!line || line.length === 0) return null;
    if (!live) return line.at(-1)?.score ?? null;
    return pointAt === null ? null : scoreAt(line, pointAt);
  };
  const baseValue = $derived(valueOf(baseLine));
  const rows = $derived(
    compared.map(({ event: other, index }) => {
      const line = aligned(other);
      const value = valueOf(line);
      return {
        event: other,
        letter: COMPARE_LETTERS[index],
        dash: COMPARE_DASHES[index],
        line,
        value,
        share: value === null ? null : shareOf(value, baseValue)
      };
    })
  );
  const lines = $derived<CompareLine[]>([
    { id: event.id, letter: null, dash: null, points: baseLine ?? [] },
    ...rows.map((row) => ({
      id: row.event.id,
      letter: row.letter,
      dash: row.dash,
      points: row.line ?? []
    }))
  ]);
  const domain = $derived(compareDomain([event, ...compared.map((row) => row.event)], mode));

  const shareSign = (share: number): string => {
    if (share > 0) return "+";
    if (share < 0) return "−";
    return "±";
  };
  const shareLabel = (share: number): string =>
    `${shareSign(share)}${formatPercent(Math.abs(share), text().locale)}`;

  // "+ Event": events like this one, or the ones whose name has the typed text.
  let picking = $state(false);
  let typed = $state("");
  let found = $state<CompareEvent[] | null>(null);
  let searchFailed = $state(false);
  let similar: CompareEvent[] | null = null;
  const loadChoices = async (query: string): Promise<CompareEvent[]> => {
    if (query.length > 0) return getEvents(`q=${encodeURIComponent(query)}`);
    similar ??= await getEvents(`like=${event.id}`);
    return similar;
  };
  $effect(() => {
    if (!picking) return;
    const query = typed.trim();
    found = null;
    searchFailed = false;
    const timer = setTimeout(
      () => {
        loadChoices(query).then(
          (events) => {
            if (typed.trim() === query) found = events;
          },
          () => {
            if (typed.trim() === query) searchFailed = true;
          }
        );
      },
      query.length > 0 ? 300 : 0
    );
    return () => clearTimeout(timer);
  });
  const choices = $derived(
    (found ?? []).filter((item) => item.id !== event.id && !ids.includes(item.id))
  );
  const add = (id: number): void => {
    const next = [...ids, id];
    setIds(next);
    if (next.length >= MAX_COMPARE_EVENTS) picking = false;
  };
  const remove = (id: number): void => setIds(ids.filter((other) => other !== id));
</script>

{#snippet swatch(dash: string | null)}
  <svg class="h-2 w-6 shrink-0" viewBox="0 0 24 8" aria-hidden="true">
    <line
      x1="0"
      x2="24"
      y1="4"
      y2="4"
      stroke={dash ? "var(--fg)" : "var(--hi)"}
      stroke-opacity={dash ? 0.6 : 1}
      stroke-width={dash ? 1.5 : 2.5}
      stroke-dasharray={dash ?? undefined}
    />
  </svg>
{/snippet}

{#snippet figure(value: number | null, share: number | null)}
  <span class="flex shrink-0 flex-col items-end">
    <span class="font-mono text-sm font-bold"
      >{value === null ? "—" : formatNumber(value, text().locale)}</span
    >
    {#if share !== null}
      <span class={["font-mono text-xs", share > 0 ? "text-hi" : "text-muted"]}
        >{shareLabel(share)}</span
      >
    {/if}
  </span>
{/snippet}

{#if rank !== null}
  <Section
    title={text().t("event.compare.title")}
    meta={text().t(live ? "event.compare.atPoint" : "event.compare.final")}
  >
    <div class="relative border border-line bg-surf p-2" aria-busy={loading}>
      {#if loading}
        <span class="nav-progress absolute inset-x-0 top-0 h-0.75" aria-hidden="true"></span>
      {/if}
      {#if baseLine && baseLine.length > 0}
        <CompareChart {lines} from={domain.from} to={domain.to} {mode} {nowAt} />
      {:else if loading}
        <div class="lanes h-48"></div>
      {:else}
        <p class="lanes p-5 text-sm text-muted">{text().t("event.rank.chartFailed")}</p>
      {/if}
    </div>
    <Segmented
      label={text().t("event.compare.axis")}
      options={[
        { value: "start", label: text().t("event.compare.sinceStart") },
        { value: "left", label: text().t("event.compare.timeLeft") }
      ]}
      value={mode}
      onchange={setMode}
    />
    <div
      use:centerCurrent={rank}
      class="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 lg:-mx-5 lg:px-5"
      role="group"
      aria-label={text().t("event.compare.rank")}
    >
      {#each ranks as value (value)}
        <Chip pressed={rank === value} onclick={() => setRank(value)} class="font-mono"
          >T{value}</Chip
        >
      {/each}
    </div>
    <ul class="flex flex-col gap-px border border-line bg-line">
      <li class="flex min-h-14 items-center gap-3 bg-surf px-3 py-2">
        {@render swatch(null)}
        <span class="flex min-w-0 flex-1 flex-col">
          <span class="truncate font-bold">{event.name}</span>
          <span class="text-xs text-muted">{text().t("event.compare.thisEvent")}</span>
        </span>
        {@render figure(baseValue, null)}
        <span class="size-11 shrink-0" aria-hidden="true"></span>
      </li>
      {#each rows as row (row.event.id)}
        <li class="flex min-h-14 items-center gap-3 bg-surf px-3 py-2">
          {@render swatch(row.dash)}
          <span class="w-3 shrink-0 font-mono text-sm font-bold">{row.letter}</span>
          <a
            href={`/event/${region}/${row.event.id}?tab=rank`}
            class="min-w-0 flex-1 truncate font-bold hover:text-hi">{row.event.name}</a
          >
          {@render figure(row.value, row.share)}
          <button
            type="button"
            class="press flex size-11 shrink-0 items-center justify-center text-muted hover:text-hi"
            aria-label={text().f("event.compare.remove", { name: row.event.name })}
            use:hit
            onclick={() => remove(row.event.id)}
          >
            <Icon icon={closeIcon} size={18} />
          </button>
        </li>
      {/each}
    </ul>
    {#if ids.length < MAX_COMPARE_EVENTS}
      {#if picking}
        <div class="flex flex-col gap-2 border border-line bg-surf p-2">
          <div class="flex items-center gap-2">
            <label
              class="flex min-h-11 flex-1 items-center gap-2 border border-line2 bg-surf px-3 focus-within:border-hi"
            >
              <Icon icon={magnify} size={18} class="shrink-0 text-hi" />
              <span class="sr-only">{text().t("event.compare.search")}</span>
              <!-- svelte-ignore a11y_autofocus -->
              <input
                bind:value={typed}
                type="search"
                autocomplete="off"
                enterkeyhint="search"
                autofocus
                class="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted"
                placeholder={text().t("event.compare.search")}
              />
            </label>
            <button
              type="button"
              class="press flex size-11 shrink-0 items-center justify-center text-muted hover:text-hi"
              aria-label={text().t("layer.close")}
              use:hit
              onclick={() => (picking = false)}
            >
              <Icon icon={closeIcon} size={18} />
            </button>
          </div>
          {#if found === null && !searchFailed}
            <div class="lanes h-28" aria-busy="true"></div>
          {:else if searchFailed}
            <Empty>{text().t("layer.failed")}</Empty>
          {:else if choices.length === 0}
            <Empty>{text().t("content.empty")}</Empty>
          {:else}
            <ul class="flex flex-col gap-px border border-line bg-line">
              {#each choices as choice (choice.id)}
                <li>
                  <button
                    type="button"
                    class="flex min-h-14 w-full items-center gap-3 bg-surf px-3 py-2 text-left hover:text-hi"
                    use:hit
                    onclick={() => add(choice.id)}
                  >
                    {#if choice.unit && choice.unit !== "none"}
                      <UnitIcon unit={choice.unit} size={20} decorative />
                    {/if}
                    <span class="flex min-w-0 flex-1 flex-col">
                      <span class="truncate font-bold">{choice.name}</span>
                      <span class="text-xs text-muted"
                        >{eventTypeName(text(), choice.eventType)} · {formatDate(
                          choice.startAt,
                          text().locale
                        )}</span
                      >
                    </span>
                    <Icon icon={plusIcon} size={18} class="shrink-0 text-hi" />
                  </button>
                </li>
              {/each}
            </ul>
          {/if}
        </div>
      {:else}
        <Button size="sm" class="self-start" onclick={() => (picking = true)}>
          <Icon icon={plusIcon} size={16} />
          {text().t("event.compare.add")}
        </Button>
      {/if}
    {/if}
  </Section>
{/if}

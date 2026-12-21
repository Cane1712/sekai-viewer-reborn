<script lang="ts">
  import RowList from "#lib/components/content/RowList.svelte";
  import { rowClass } from "#lib/components/content/row.js";
  // A virtual live (spec III.6): its next show with a countdown and a reminder, every show by day
  // in the visitor's time or the server's, the setlist, the cheer items and the rewards.
  import Button from "#lib/components/content/Button.svelte";
  import CharacterList from "#lib/components/content/CharacterList.svelte";
  import {
    dayKey,
    expandWeeklyShows,
    gachaStatus,
    isPermanentEnd,
    nextShow,
    showsByDay,
    type VirtualLiveShow
  } from "@platform/sekai-domain";
  import Segmented from "#lib/components/Segmented.svelte";
  import Switch from "#lib/components/Switch.svelte";
  import CharAvatar from "#lib/components/content/CharAvatar.svelte";
  import Hero from "#lib/components/content/Hero.svelte";
  import OnAir from "#lib/components/content/OnAir.svelte";
  import Section from "#lib/components/content/Section.svelte";
  import Tabs from "#lib/components/content/Tabs.svelte";
  import { characterName } from "#lib/content-labels.js";
  import { assets } from "#lib/data/assets.js";
  import { formatDate, formatNumber } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import { toggle } from "#lib/local/local-data.js";
  import { local } from "#lib/local/local-store.svelte.js";
  import NotifyGate from "#lib/reminders/NotifyGate.svelte";
  import { notificationAccess } from "#lib/reminders/permission.svelte.js";
  import { hit } from "#lib/motion/hit.js";
  import type { VirtualLiveData } from "#lib/server/loaders/virtual-lives.js";
  import LayerLink from "../LayerLink.svelte";
  import { useView, withParam } from "../view-context.js";
  import {
    formatClock,
    formatDay,
    liveTypeKey,
    localTimeZone,
    rewardItemKeys,
    timeLeft,
    utcLabel
  } from "./live-labels.js";
  import { useNow } from "./now.svelte.js";

  let { data }: { data: VirtualLiveData } = $props();
  const text = useText();
  const view = useView();
  const now = useNow(15_000);

  const region = $derived(data.region);
  const live = $derived(data.live);
  const status = $derived(
    now.current === null ? null : gachaStatus(live.startAt, live.endAt, now.current)
  );

  let bannerFailed = $state(false);
  const banner = $derived(assets.virtualLiveBanner(live.assetBundleName, region));
  $effect(() => {
    void banner;
    bannerFailed = false;
  });

  $effect(() => {
    local.viewed({ kind: "virtualLive", href: `/live/${region}/${live.id}`, title: live.name });
  });

  // Times show in the visitor's zone, or the server's (`?tz=server`).
  const serverZone = $derived(view.url().searchParams.get("tz") === "server");
  const zone = $derived(
    serverZone
      ? data.timeZone
      : now.current === null
        ? data.timeZone
        : (localTimeZone() ?? data.timeZone)
  );
  const zoneLabel = $derived(
    now.current === null
      ? ""
      : text().f(serverZone ? "live.zone.server" : "live.zone.local", {
          offset: utcLabel(now.current, zone)
        })
  );

  // A welcome live repeats every week: its shows are the next seven days of the schedule.
  const shows = $derived.by((): readonly VirtualLiveShow[] => {
    if (data.weeklyShows.length === 0) return data.shows;
    if (now.current === null) return [];
    return expandWeeklyShows(data.weeklyShows, now.current, 7, data.timeZone);
  });
  const next = $derived(now.current === null ? null : nextShow(shows, now.current));
  const onStage = $derived(next !== null && now.current !== null && next.startAt <= now.current);
  const showLength = $derived.by(() => {
    const lengths = shows.map((show) => show.endAt - show.startAt).sort((a, b) => a - b);
    const middle = lengths[Math.floor(lengths.length / 2)];
    return middle === undefined ? null : Math.round(middle / 60_000);
  });

  const reminderKey = (show: VirtualLiveShow): string => `${live.id}@${show.startAt}`;
  // Shown off while notifications are not allowed; the saved reminder comes back then.
  const reminded = (show: VirtualLiveShow): boolean =>
    notificationAccess.allowed && local.data.reminders.includes(reminderKey(show));
  const toggleReminder = (show: VirtualLiveShow): void =>
    local.set("reminders", toggle(local.data.reminders, reminderKey(show)));

  // Shows by day; the chosen day lives in the URL (`?day=`), else the next show's day.
  const days = $derived(now.current === null ? [] : showsByDay(shows, zone));
  const dayParam = $derived(view.url().searchParams.get("day"));
  const day = $derived(
    days.find((item) => item.day === dayParam)?.day ??
      (next ? dayKey(next.startAt, zone) : null) ??
      days[0]?.day ??
      ""
  );
  const dayShows = $derived(days.find((item) => item.day === day)?.shows ?? []);
  const dayLabel = (key: string, first: number): string => {
    if (now.current === null) return key;
    const today = dayKey(now.current, zone);
    const tomorrow = dayKey(now.current + 86_400_000, zone);
    const date = formatDay(first, text().locale, zone);
    if (key === today) return text().f("live.day.today", { date });
    if (key === tomorrow) return text().f("live.day.tomorrow", { date });
    return date;
  };

  type SlotState = "ended" | "live" | "next" | "reminded" | "open";
  const slotState = (show: VirtualLiveShow): SlotState => {
    const at = now.current ?? 0;
    if (show.endAt <= at) return "ended";
    if (show.startAt <= at) return "live";
    if (next && show.startAt === next.startAt) return "next";
    return reminded(show) ? "reminded" : "open";
  };

  const countdown = (end: number): string => {
    const left = timeLeft(end, now.current ?? end);
    return text().f("live.in", left);
  };

  const songs = $derived(data.setlist.filter((entry) => entry.kind === "song").length);
  const talks = $derived(data.setlist.length - songs);

  let allItems = $state(false);
  const generalItems = $derived(data.cheerItems.filter((item) => !item.special));
  const shownItems = $derived(allItems ? data.cheerItems : generalItems.slice(0, 8));

  const rewardTitle = (type: string): string =>
    type === "archive"
      ? text().t("live.reward.archive")
      : type === live.type
        ? text().t("live.reward.participation")
        : text().t(liveTypeKey(type));
  const rewardItemName = (item: VirtualLiveData["rewards"][number]["items"][number]): string =>
    item.name ??
    (rewardItemKeys[item.type]
      ? text().t(rewardItemKeys[item.type].labelKey)
      : text().t("live.reward.item"));
</script>

<svelte:head>
  {#if view.mode === "page"}<title>{text().f("page.title", { page: live.name })}</title>{/if}
</svelte:head>

<article class="flex flex-col gap-5 p-4 lg:p-5">
  <Hero class="-mx-4 -mt-4 border-x-0 border-t-0 lg:-mx-5 lg:-mt-5">
    <div class="flex flex-col gap-2 p-4 pb-10 lg:p-5 lg:pb-10">
      {#if banner && !bannerFailed}
        <img
          src={banner}
          alt=""
          class="aspect-792/240 w-full max-w-md object-contain object-left"
          onerror={() => (bannerFailed = true)}
        />
      {/if}
      <div class="flex flex-wrap items-center gap-1.5">
        {#if onStage}
          <OnAir label={text().t("live.onStage")} />
        {:else if next && now.current !== null}
          <span class="border border-now px-1.5 py-0.5 font-mono text-xs font-bold text-now"
            >{text().f("live.opensAt", {
              day: dayLabel(dayKey(next.startAt, zone), next.startAt),
              time: formatClock(next.startAt, text().locale, zone)
            })}</span
          >
        {:else if status === "ended"}
          <span class="border border-line2 px-1.5 py-0.5 font-mono text-xs font-bold text-muted"
            >{text().t("content.ended")}</span
          >
        {/if}
      </div>
      <h2 class="text-xl/tight font-black">{live.name}</h2>
      <p class="text-xs text-muted">
        {text().t(liveTypeKey(live.type))}
        {#if data.weeklyShows.length > 0}
          · {text().t("live.weekly")}
        {:else if shows.length > 0}
          · {text().f("live.showCount", { count: shows.length })}
        {/if}
        {#if showLength}· {text().f("live.showLength", { minutes: showLength })}{/if}
      </p>
      {#if live.characterIds.length > 0}
        <CharacterList ids={live.characterIds} size={28} label={text().t("live.cast")} />
      {/if}
      {#if now.current !== null && (live.startAt || live.endAt)}
        <p class="font-mono text-xs text-muted">
          {formatDate(live.startAt, text().locale)} → {isPermanentEnd(live.endAt)
            ? text().t("live.permanent")
            : formatDate(live.endAt, text().locale)}
        </p>
      {/if}
    </div>
  </Hero>

  {#if next && now.current !== null}
    <RowList as="div">
      <div class="flex items-center gap-3 bg-surf p-3">
        <span class="h-10 w-1.5 shrink-0 bg-now" aria-hidden="true"></span>
        <div class="flex min-w-0 flex-1 flex-col">
          <span class="text-xs text-muted">{text().t(onStage ? "live.onStage" : "live.next")}</span>
          <span class="font-display text-2xl/tight font-black"
            >{dayLabel(dayKey(next.startAt, zone), next.startAt)} · {formatClock(
              next.startAt,
              text().locale,
              zone
            )}</span
          >
          <span class="font-mono text-xs text-muted">
            {onStage
              ? text().f("live.endsIn", { left: countdown(next.endAt) })
              : countdown(next.startAt)} · {zoneLabel}
          </span>
        </div>
      </div>
      {#if !onStage}
        <Switch
          label={text().t("live.remind")}
          checked={reminded(next)}
          disabled={!notificationAccess.allowed}
          onchange={() => next && toggleReminder(next)}
        />
      {/if}
    </RowList>
    <NotifyGate />
  {/if}

  {#if shows.length > 0 || data.weeklyShows.length > 0}
    <Section title={text().t("live.shows")} meta={zoneLabel}>
      <Segmented
        label={text().t("live.zoneLabel")}
        options={[
          { value: "local", label: text().t("live.zone.localOption") },
          { value: "server", label: text().t("live.zone.serverOption") }
        ]}
        value={serverZone ? "server" : "local"}
        onchange={(value) =>
          view.setUrl(withParam(view.url(), "tz", value === "server" ? "server" : null))}
      />
      {#if days.length > 0}
        <Tabs
          label={text().t("live.days")}
          idPrefix={`live-${live.id}-day`}
          tabs={days.map((item) => ({
            value: item.day,
            label: dayLabel(item.day, item.shows[0].startAt)
          }))}
          value={day}
          onchange={(value) => view.setUrl(withParam(view.url(), "day", value))}
        />
        <div role="tabpanel" aria-labelledby={`live-${live.id}-day-${day}`}>
          <RowList cols="grid-cols-3 sm:grid-cols-6">
            {#each dayShows as show (show.startAt)}
              {@const state = slotState(show)}
              <li class="bg-surf">
                {#if state === "ended" || state === "live"}
                  <div
                    class={[
                      "flex min-h-14 flex-col justify-center px-2 py-1.5",
                      state === "ended" && "opacity-45"
                    ]}
                  >
                    <span class="font-mono text-sm font-bold"
                      >{formatClock(show.startAt, text().locale, zone)}</span
                    >
                    <span
                      class={[
                        "text-[11px]",
                        state === "live" ? "font-bold text-now" : "text-muted"
                      ]}>{text().t(state === "live" ? "live.slot.live" : "live.slot.ended")}</span
                    >
                  </div>
                {:else}
                  <button
                    type="button"
                    class={[
                      "press flex min-h-14 w-full flex-col justify-center px-2 py-1.5 text-left enabled:hover:text-hi disabled:cursor-not-allowed",
                      state === "next" && "border-b-3 border-now"
                    ]}
                    aria-pressed={reminded(show)}
                    disabled={!notificationAccess.allowed}
                    aria-label={text().f("live.slot.remindLabel", {
                      time: formatClock(show.startAt, text().locale, zone)
                    })}
                    use:hit
                    onclick={() => toggleReminder(show)}
                  >
                    <span class="font-mono text-sm font-bold"
                      >{formatClock(show.startAt, text().locale, zone)}</span
                    >
                    <span
                      class={[
                        "text-[11px]",
                        state === "next"
                          ? "font-bold text-now"
                          : reminded(show)
                            ? "font-bold text-hi"
                            : "text-muted"
                      ]}
                    >
                      {#if state === "next"}▶ {text().t("live.slot.next")}{#if reminded(show)}
                          · ✓{/if}
                      {:else if reminded(show)}✓ {text().t("live.slot.reminded")}
                      {:else}{text().t("live.slot.open")}{/if}
                    </span>
                  </button>
                {/if}
              </li>
            {/each}
          </RowList>
        </div>
      {/if}
    </Section>
  {/if}

  {#if data.setlist.length > 0}
    <Section title={text().t("live.setlist")} meta={text().f("live.setlistMeta", { songs, talks })}>
      <RowList as="ol">
        {#each data.setlist as entry, index (entry.id)}
          {@const number = String(index + 1).padStart(2, "0")}
          <li>
            {#if entry.kind === "song" && entry.song}
              <LayerLink href={`/music/${region}/${entry.song.id}`} class={rowClass("lg", true)}>
                <span class="w-6 shrink-0 font-mono text-xs text-muted">{number}</span>
                <span
                  class="w-12 shrink-0 bg-brand px-1 text-center text-[11px] font-bold text-brand-fg"
                  >{text().t("live.song")}</span
                >
                <span class="min-w-0 flex-1 truncate font-bold">{entry.song.title}</span>
                <span class="flex shrink-0 -space-x-1.5">
                  {#each entry.song.characterIds.slice(0, 6) as id (id)}
                    <CharAvatar
                      {id}
                      size={22}
                      alt={characterName(text(), id)}
                      class="ring-2 ring-surf"
                    />
                  {/each}
                </span>
                <span aria-hidden="true">›</span>
              </LayerLink>
            {:else if entry.kind === "mc" && entry.mcPart !== null}
              <LayerLink
                href={`/story/${region}/live/${live.id}-${entry.mcPart}`}
                class={rowClass("md", true)}
              >
                <span class="w-6 shrink-0 font-mono text-xs text-muted">{number}</span>
                <span
                  class="w-12 shrink-0 border border-line2 px-1 text-center text-[11px] font-bold text-muted"
                  >{text().t("live.mc")}</span
                >
                <span class="min-w-0 flex-1 truncate text-sm font-bold"
                  >{text().f("live.mcPart", { n: entry.mcPart })}</span
                >
                <span aria-hidden="true">›</span>
              </LayerLink>
            {:else}
              <div class={rowClass("md")}>
                <span class="w-6 shrink-0 font-mono text-xs text-muted">{number}</span>
                <span
                  class="w-12 shrink-0 border border-line2 px-1 text-center text-[11px] font-bold text-muted"
                  >{text().t(entry.kind === "song" ? "live.song" : "live.mc")}</span
                >
                <span class="min-w-0 flex-1 truncate text-sm text-soft"
                  >{text().t(entry.kind === "song" ? "live.songUnknown" : "live.mcTitle")}</span
                >
              </div>
            {/if}
          </li>
        {/each}
      </RowList>
    </Section>
  {/if}

  {#if data.cheerItems.length > 0}
    <Section title={text().t("live.cheer")}>
      <RowList cols="grid-cols-2 sm:grid-cols-4">
        {#each shownItems as item (item.id)}
          <li class="flex flex-col gap-0.5 bg-surf px-3 py-2">
            <span class="truncate text-sm font-bold">{item.name}</span>
            <span class="font-mono text-xs text-muted">
              {item.coins !== null ? text().f("live.coins", { count: item.coins }) : "—"}
            </span>
            {#if item.venueWide}
              <span class="text-[11px] font-bold text-hi">{text().t("live.venueWide")}</span>
            {/if}
          </li>
        {/each}
      </RowList>
      <div class="flex flex-wrap items-center gap-2">
        {#if data.cheerItems.length > generalItems.slice(0, 8).length}
          <Button
            variant="secondary"
            aria-expanded={allItems}
            onclick={() => (allItems = !allItems)}
            >{allItems
              ? text().t("live.cheerFewer")
              : text().f("live.cheerAll", { count: data.cheerItems.length })}</Button
          >
        {/if}
        <p class="text-xs text-muted">{text().t("live.cheerNote")}</p>
      </div>
    </Section>
  {/if}

  {#if data.rewards.length > 0 || data.screenSong}
    <Section title={text().t("live.related")}>
      <RowList>
        {#each data.rewards as reward, index (index)}
          <li class="flex items-start gap-3 bg-surf px-3 py-2">
            <span class="w-28 shrink-0 pt-0.5 text-xs text-muted">{rewardTitle(reward.type)}</span>
            <ul class="flex min-w-0 flex-1 flex-col gap-1">
              {#each reward.items as item, itemIndex (itemIndex)}
                {@const stamp =
                  item.type === "stamp" ? assets.stamp(item.assetBundleName, region) : null}
                <li class="flex items-center gap-2 text-sm">
                  {#if stamp}<img
                      src={stamp}
                      alt=""
                      class="size-8 object-contain"
                      loading="lazy"
                    />{/if}
                  <span class="min-w-0 flex-1 truncate font-bold">{rewardItemName(item)}</span>
                  <span class="font-mono text-xs text-muted"
                    >×{formatNumber(item.quantity, text().locale)}</span
                  >
                </li>
              {/each}
            </ul>
          </li>
        {/each}
        {#if data.screenSong}
          <li>
            <LayerLink href={`/music/${region}/${data.screenSong.id}`} class={rowClass("lg", true)}>
              <span class="w-28 shrink-0 text-xs text-muted">{text().t("live.screenMv")}</span>
              <span class="min-w-0 flex-1 truncate font-bold">{data.screenSong.title}</span>
              <span aria-hidden="true">›</span>
            </LayerLink>
          </li>
        {/if}
      </RowList>
    </Section>
  {/if}
</article>

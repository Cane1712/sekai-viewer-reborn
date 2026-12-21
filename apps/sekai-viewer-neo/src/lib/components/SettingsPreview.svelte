<script lang="ts">
  import { notificationAccess } from "#lib/reminders/permission.svelte.js";
  // Settings on desktops: a preview beside the settings that follows them as they change — the
  // server's current event with its end in the chosen time zone, a card with the "new" mark in
  // the accent, a story line in the story text size, the next unreleased card as the spoiler
  // setting shows it, and the next virtual live show with its reminder. The data is the server's
  // public schedule (/api/schedule/<region>), fetched in the browser.
  import CharacterTag from "#lib/components/content/CharacterTag.svelte";
  import { viewHref } from "#lib/prefs/view-url.js";
  import OnAir from "./content/OnAir.svelte";
  import CardThumb from "./content/CardThumb.svelte";
  import { characterName, rarityName } from "#lib/content-labels.js";
  import { formatDate, formatDateTime, remaining } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import { local } from "#lib/local/local-store.svelte.js";
  import { storyFontPx } from "#lib/prefs/prefs.js";
  import { prefs } from "#lib/prefs/prefs.svelte.js";
  import type { Schedule } from "#lib/reminders/reminders.js";
  import { characterColor } from "@platform/sekai-domain";

  const text = useText();
  /** The story line's speaker: Kanade Yoisaki. */
  const SPEAKER = 17;

  let schedule = $state<Schedule | null>(null);
  let failed = $state(false);
  let now = $state(Date.now());

  $effect(() => {
    const region = prefs.current.region;
    let live = true;
    failed = false;
    fetch(viewHref(`/api/schedule/${region}`), { headers: { accept: "application/json" } })
      .then(async (response) => {
        if (!response.ok) throw new Error(`${response.status}`);
        const body = (await response.json()) as Schedule;
        if (live) schedule = body;
      })
      .catch(() => {
        if (live) failed = true;
      });
    return () => {
      live = false;
    };
  });

  $effect(() => {
    const timer = setInterval(() => (now = Date.now()), 30_000);
    return () => clearInterval(timer);
  });

  const current = $derived(schedule?.region === prefs.current.region ? schedule : null);
  const event = $derived.by(() => {
    const events = current?.events ?? [];
    return (
      events.find(
        (item) =>
          item.startAt !== null && item.startAt <= now && item.endAt !== null && now < item.endAt
      ) ??
      events.find((item) => item.startAt !== null && item.startAt <= now) ??
      null
    );
  });
  const onAir = $derived(event !== null && event.endAt !== null && now < event.endAt);
  const left = $derived(event?.endAt && onAir ? remaining(event.endAt, now) : null);
  const card = $derived(
    current?.cards.find((item) => item.releaseAt === null || item.releaseAt <= now) ?? null
  );
  const unreleased = $derived(
    [...(current?.cards ?? [])]
      .filter((item) => item.releaseAt !== null && item.releaseAt > now)
      .sort((a, b) => (a.releaseAt ?? 0) - (b.releaseAt ?? 0))[0] ?? null
  );
  const unreleasedUntil = $derived(
    unreleased && !prefs.current.showUnreleased ? unreleased.releaseAt : null
  );
  const show = $derived.by(() => {
    const shows = (current?.lives ?? []).flatMap((live) =>
      live.shows.filter((at) => at > now).map((at) => ({ id: live.id, name: live.name, at }))
    );
    return shows.sort((a, b) => a.at - b.at)[0] ?? null;
  });
  const reminded = $derived(
    show !== null &&
      notificationAccess.allowed &&
      prefs.current.reminders.live &&
      local.data.reminders.includes(`${show.id}@${show.at}`)
  );
  const server = $derived(prefs.current.region.toUpperCase());
  const boxClass = "flex flex-col gap-1 border border-line bg-bg px-3 py-2.5";
</script>

<section class="flex flex-col gap-3" aria-labelledby="settings-preview">
  <div class="flex items-baseline justify-between gap-2">
    <h3 id="settings-preview" class="tick-heading text-[15px] font-black">
      {text().t("settings.preview")}
    </h3>
    <span class="font-mono text-[11px] text-muted">{text().t("settings.preview.live")}</span>
  </div>

  {#if current === null}
    <p class="lanes border border-dashed border-line2 p-4 text-xs text-muted" aria-busy={!failed}>
      {failed ? text().t("settings.preview.failed") : text().t("settings.preview.loading")}
    </p>
  {:else}
    <div class="lanes flex flex-col gap-1.5 bg-hero p-3.5 text-brand-fg">
      <span class="flex items-center justify-between gap-2">
        <span class="text-[11px] font-bold text-brand-fg/85"
          >{text().f(onAir ? "settings.preview.event" : "settings.preview.latestEvent", {
            server
          })}</span
        >
        {#if onAir}<OnAir label={text().t("content.onAir")} />{/if}
      </span>
      <span class="line-clamp-2 text-base/tight font-black"
        >{event?.name ?? text().t("settings.preview.noEvent")}</span
      >
      {#if event?.endAt}
        <span class="font-mono text-xs"
          >{text().f("settings.preview.ends", { time: formatDateTime(event.endAt, text().locale) })}
          {#if left}
            · <span class="font-bold text-brand-tint"
              >{text().f("content.remaining", { days: left.days, clock: left.clock })}</span
            >{/if}</span
        >
      {/if}
    </div>

    {#if card}
      <div class="flex items-center gap-3 border border-line bg-bg p-2.5">
        <CardThumb {card} class="w-16 shrink-0" alt="" />
        <span class="flex min-w-0 flex-1 flex-col gap-1">
          <span class="truncate text-sm font-bold">{card.prefix}</span>
          <span class="flex min-w-0 items-center gap-1 text-xs text-muted">
            {#if card.characterId}<CharacterTag id={card.characterId} size={16} />{/if}
            <span class="shrink-0">· {rarityName(text(), card.rarity)}</span>
          </span>
          <span class="self-start border border-now px-1 font-mono text-[10px] font-bold text-now"
            >{text().t("settings.preview.new")}</span
          >
        </span>
      </div>
    {/if}
  {/if}

  <div class={boxClass}>
    <span class="text-[11px] text-muted">{text().t("settings.preview.story")}</span>
    <span class="flex items-center gap-2 text-xs font-black">
      <span class="h-3.5 w-1.5" style:background={characterColor(SPEAKER)} aria-hidden="true"
      ></span>
      {characterName(text(), SPEAKER)}
    </span>
    <span class="leading-relaxed" style:font-size="{storyFontPx[prefs.current.storyFontSize]}px"
      >{text().t("settings.storyFontSample")}</span
    >
  </div>

  {#if current !== null}
    <div class={boxClass}>
      <span class="text-[11px] text-muted">{text().t("settings.preview.unreleased")}</span>
      <span class="text-sm font-bold">
        {#if unreleased === null}
          {text().t("settings.preview.unreleasedNone")}
        {:else if unreleasedUntil !== null}
          {text().f("settings.preview.unreleasedHidden", {
            date: formatDate(unreleasedUntil, text().locale)
          })}
        {:else}
          {unreleased.prefix} · {characterName(text(), unreleased.characterId)}
        {/if}
      </span>
      <span class="text-xs text-muted"
        >{text().t(
          prefs.current.showUnreleased
            ? "settings.preview.unreleasedOn"
            : "settings.preview.unreleasedOff"
        )}</span
      >
    </div>

    <div class="flex items-center gap-3 border border-line bg-bg px-3 py-2.5">
      <span class="flex min-w-0 flex-1 flex-col gap-0.5">
        <span class="text-[11px] text-muted">{text().t("settings.preview.nextLive")}</span>
        {#if show}
          <span class="truncate text-xs font-bold">{show.name}</span>
          <span class="font-mono text-sm font-semibold"
            >{formatDateTime(show.at, text().locale)}</span
          >
        {:else}
          <span class="text-xs">{text().t("settings.preview.noLive")}</span>
        {/if}
      </span>
      {#if show}
        <span class={["shrink-0 text-xs font-bold", reminded ? "text-hi" : "text-muted"]}
          >{text().t(reminded ? "settings.preview.remind" : "settings.preview.noRemind")}</span
        >
      {/if}
    </div>
  {/if}
</section>

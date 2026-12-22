<script lang="ts">
  import RowList from "#lib/components/content/RowList.svelte";
  // One chapter in the reader: header with progress, the script, chapters, and the controls.
  // Lines are buttons that make a line the current one; Auto walks the lines (with their voices
  // when Voice is on). Progress is saved on this device as the visitor reads (spec VIII).
  // Three modes: the text; the stage (the chapter played with Live2D, `StageView`); and on
  // desktops both side by side, where choosing a line plays the stage from it and the stage's
  // line is the current one.
  import chevronLeft from "@iconify-icons/mdi/chevron-left";
  import chevronRight from "@iconify-icons/mdi/chevron-right";
  import stopIcon from "@iconify-icons/mdi/stop";
  import volumeHigh from "@iconify-icons/mdi/volume-high";
  import {
    advanceProgress,
    progressRatio,
    type StoryLine,
    type StoryProgress
  } from "@platform/sekai-domain";
  import { onMount, tick, untrack } from "svelte";
  import { MediaQuery } from "svelte/reactivity";
  import Icon from "#lib/components/Icon.svelte";
  import Kbd from "#lib/components/Kbd.svelte";
  import Segmented from "#lib/components/Segmented.svelte";
  import CharAvatar from "#lib/components/content/CharAvatar.svelte";
  import Chip from "#lib/components/content/Chip.svelte";
  import { characterName } from "#lib/content-labels.js";
  import { claimAudio, releaseAudio } from "#lib/audio/exclusive.js";
  import { assets } from "#lib/data/assets.js";
  import { formatPercent } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import { navigate } from "#lib/navigate.js";
  import { local } from "#lib/local/local-store.svelte.js";
  import { prefs } from "#lib/prefs/prefs.svelte.js";
  import type { StoryChapter, StoryData } from "#lib/server/loaders/stories.js";
  import LayerLink from "../LayerLink.svelte";
  import { useView } from "../view-context.js";
  import { readerSettings, type ReaderMode } from "./reader-settings.svelte.js";
  import StageView from "./StageView.svelte";
  import { storyFontSizes } from "#lib/prefs/prefs.js";

  let {
    data,
    lines: loadedLines,
    scenario,
    failed,
    sourceTitle,
    chapterTitle
  }: {
    data: StoryData;
    /** The chapter's lines; null while they load or when they failed to. */
    lines: StoryLine[] | null;
    /** The scenario document the lines come from, for the stage. */
    scenario: unknown;
    failed: boolean;
    sourceTitle: string;
    chapterTitle: string;
  } = $props();
  const text = useText();
  const view = useView();

  // The body is keyed on the chapter and its text, so these are fixed for its lifetime.
  const key = untrack(() => data.chapter.readingKey);
  const lines = untrack(() => loadedLines ?? []);
  const loading = untrack(() => loadedLines === null && !failed);
  const total = lines.length;

  let root = $state<HTMLElement>();
  const rows: HTMLElement[] = $state([]);
  /** The progress saved before this visit: where "Last read here" goes. */
  let before = $state<StoryProgress | undefined>(undefined);
  let current = $state<number | null>(null);
  let auto = $state(false);
  /** The stage's skip mode (fast-forward); not kept, as the game resets it. */
  let fast = $state(false);
  let stage = $state<{ next(): void; previous(): void; seek(index: number): void }>();
  /** The line the stage starts from: where the visitor was when it opened. */
  let stageStart = $state<number | null>(null);

  // ---- mode ----

  const wide = new MediaQuery("min-width: 64rem", false);
  /** A virtual live's MC is played in 3D in the game: it has no Live2D stage here. */
  const stageless = untrack(() => data.kind === "live");
  /** The mode in use: side by side only on desktops, and the text alone when there is none. */
  const mode = $derived<ReaderMode>(
    total === 0 || stageless
      ? "text"
      : readerSettings.current.mode === "side" && !wide.current
        ? "stage"
        : readerSettings.current.mode
  );
  const modeOptions = $derived(
    (wide.current ? (["text", "side", "stage"] as const) : (["text", "stage"] as const)).map(
      (value) => ({
        value,
        label: text().t(
          value === "text"
            ? "reader.mode.text"
            : value === "side"
              ? "reader.mode.side"
              : "reader.mode.stage"
        )
      })
    )
  );
  /** The line whose voice is playing. */
  let speaking = $state<number | null>(null);
  /** The speaking line's voice is still loading (or stalled). */
  let voiceLoading = $state(false);

  const progress = $derived(local.data.reading[key]);
  const ratio = $derived(progressRatio(progress));
  const marker = $derived(
    before && !before.read && before.total === total && before.line > 0 && before.line < total - 1
      ? before.line
      : null
  );
  const fontClass = $derived(
    {
      s: "text-[14px] lg:text-[15px]",
      m: "text-[16px] lg:text-[17px]",
      l: "text-[18px] lg:text-[19px]"
    }[prefs.current.storyFontSize]
  );
  /** One text size step smaller (-1) or larger (+1); the size is the Settings › Reading one. */
  const stepFont = (direction: -1 | 1): void => {
    const next = storyFontSizes[storyFontSizes.indexOf(prefs.current.storyFontSize) + direction];
    if (next) prefs.set("storyFontSize", next);
  };
  const kindLabel = $derived(
    {
      event: text().t("reader.kind.event"),
      card: text().t("reader.kind.card"),
      unit: text().t("reader.kind.unit"),
      character: text().t("reader.kind.character"),
      live: text().t("reader.kind.live")
    }[data.kind]
  );
  /** A chapter's number as the list and the header name it (an MC part for a virtual live). */
  const chapterNo = (n: number): string =>
    text().f(stageless ? "reader.mcN" : "reader.chapterN", { n });
  const previous = $derived<StoryChapter | undefined>(data.chapters[data.index - 1]);
  const next = $derived<StoryChapter | undefined>(data.chapters[data.index + 1]);
  const castIds = $derived([
    ...new Set(
      lines.flatMap((line) =>
        line.kind === "talk" && line.characterId !== null ? [line.characterId] : []
      )
    )
  ]);
  let castFilter = $state<number | null>(null);

  // ---- progress ----

  const reach = (line: number): void => {
    if (total === 0) return;
    const saved = local.data.reading[key];
    if (saved && saved.total === total && saved.line >= line && (saved.read || line < total - 1))
      return;
    local.set("reading", {
      ...local.data.reading,
      [key]: {
        ...advanceProgress(saved, line, total, Date.now()),
        // Me › History names the story with it.
        title: chapterTitle ? `${sourceTitle} · ${chapterTitle}` : sourceTitle
      }
    });
  };

  // ---- voice ----

  let audio: HTMLAudioElement | null = null;
  // One sound at a time: a voice pauses the site's player.
  const voiceOwner = { stop: () => stopVoice() };

  const stopVoice = (): void => {
    releaseAudio(voiceOwner);
    if (audio) {
      audio.onended = null;
      audio.onerror = null;
      audio.onwaiting = null;
      audio.onplaying = null;
      audio.pause();
      audio = null;
    }
    speaking = null;
    voiceLoading = false;
  };

  /** Plays a line's voice, trying each path in turn; `done` runs when it ends or cannot play. */
  const playVoice = (index: number, done?: () => void): void => {
    stopVoice();
    const line = lines[index];
    const paths = line && line.kind !== "scene" ? line.voice : [];
    let attempt = 0;
    const tryNext = (): void => {
      const path = paths[attempt++];
      if (path === undefined) {
        stopVoice();
        done?.();
        return;
      }
      const element = new Audio(assets.url(data.region, path));
      claimAudio(voiceOwner);
      audio = element;
      speaking = index;
      voiceLoading = true;
      element.onwaiting = () => {
        if (audio === element) voiceLoading = true;
      };
      element.onplaying = () => {
        if (audio === element) voiceLoading = false;
      };
      element.onended = () => {
        if (audio !== element) return;
        stopVoice();
        done?.();
      };
      element.onerror = () => {
        if (audio === element) tryNext();
      };
      element.play().catch(() => {
        if (audio === element) tryNext();
      });
    };
    tryNext();
  };

  // ---- current line and auto ----

  let timer: ReturnType<typeof setTimeout> | null = null;
  const clearTimer = (): void => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };

  const visible = (index: number): boolean => {
    const line = lines[index];
    return castFilter === null || (line?.kind === "talk" && line.characterId === castFilter);
  };

  const scrollTo = (index: number): void => {
    rows[index]?.scrollIntoView({
      block: "center",
      behavior: prefs.reducedMotion ? "auto" : "smooth"
    });
  };

  const setCurrent = (index: number, scroll = true): void => {
    current = index;
    reach(index);
    if (scroll) scrollTo(index);
  };

  const step = (direction: 1 | -1): void => {
    if (mode !== "text") {
      if (direction === 1) stage?.next();
      else stage?.previous();
      return;
    }
    let index = (current ?? (direction === 1 ? -1 : total)) + direction;
    while (index >= 0 && index < total && !visible(index)) index += direction;
    if (index < 0 || index >= total) return;
    stopVoice();
    setCurrent(index);
  };

  const advance = (): void => {
    clearTimer();
    if (!auto) return;
    let index = (current ?? -1) + 1;
    while (index < total && !visible(index)) index += 1;
    if (index >= total) {
      auto = false;
      return;
    }
    setCurrent(index);
    const line = lines[index];
    // As the game's Auto: 0.5 s after the voice ends; without one, the text's typing time
    // (0.06 s a character) and then 2.0 s.
    if (readerSettings.current.voice && line.kind !== "scene" && line.voice.length > 0) {
      playVoice(index, () => {
        timer = setTimeout(advance, 500);
      });
    } else {
      timer = setTimeout(advance, line.kind === "scene" ? 900 : 60 * line.text.length + 2000);
    }
  };

  const toggleAuto = (): void => {
    auto = !auto;
    readerSettings.set("auto", auto);
    // On the stage the player walks the lines itself (StageView).
    if (mode !== "text") return;
    if (auto) {
      // Start from the current line again when it is the one just chosen.
      if (current !== null) current -= 1;
      advance();
    } else {
      clearTimer();
      stopVoice();
    }
  };

  const toggleFast = (): void => {
    fast = !fast;
  };

  const toggleVoice = (): void => {
    readerSettings.set("voice", !readerSettings.current.voice);
    if (!readerSettings.current.voice) stopVoice();
  };

  const choose = (index: number): void => {
    if (mode === "side") {
      setCurrent(index, false);
      stage?.seek(index);
      return;
    }
    if (auto) {
      clearTimer();
      stopVoice();
      current = index - 1;
      advance();
      return;
    }
    setCurrent(index, false);
  };

  const onVoice = (index: number): void => {
    if (speaking === index) {
      stopVoice();
      return;
    }
    if (auto) toggleAuto();
    setCurrent(index, false);
    playVoice(index);
  };

  // ---- stage ----

  const setMode = (next: ReaderMode): void => {
    if (next === mode) return;
    // Each mode starts paused; the stage starts from the current line.
    clearTimer();
    stopVoice();
    auto = false;
    fast = false;
    stageStart = current ?? marker;
    readerSettings.set("mode", next);
    if (next !== "stage" && current !== null) {
      const index = current;
      void tick().then(() => scrollTo(index));
    }
  };

  /** The stage shows line `index`: it is the current one (and in view beside the stage). */
  const onStageLine = (index: number): void => {
    setCurrent(index, mode === "side");
  };

  // ---- chapters ----

  const chapterState = (chapter: StoryChapter): "reading" | "read" | null => {
    if (chapter.readingKey === key) return "reading";
    return local.data.reading[chapter.readingKey]?.read ? "read" : null;
  };

  /** Opens `chapter` from code: in place in a layer, by navigating on a page. */
  const goChapter = (chapter: StoryChapter): void => {
    if (view.mode === "layer") view.setUrl(chapter.path);
    else navigate(chapter.path);
  };

  /** The stage played to the end: with Continuous on, the next chapter plays. */
  const onStageEnd = (): void => {
    fast = false;
    if (readerSettings.current.consecutive && next) goChapter(next);
  };

  /** The log plays a line's voice, or stops it; the line and Auto stay as they are. */
  const onLogVoice = (index: number): void => {
    if (speaking === index) stopVoice();
    else playVoice(index);
  };

  /** In a layer the chapter changes in place; on a page the link navigates. */
  const openChapter = (event: MouseEvent, chapter: StoryChapter): void => {
    if (view.mode !== "layer" || event.button !== 0 || event.metaKey || event.ctrlKey) return;
    event.preventDefault();
    view.setUrl(chapter.path);
  };

  // ---- keyboard: ← → lines, Space auto (on the stage alone, Space and Enter go on) ----

  const onkeydown = (event: KeyboardEvent): void => {
    if (event.altKey || event.ctrlKey || event.metaKey || root === undefined) return;
    if (root.closest("[inert]")) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest("input, textarea, select, [contenteditable], button, a, [role=radio]"))
      return;
    if (event.key === "ArrowRight") step(1);
    else if (event.key === "ArrowLeft") step(-1);
    else if (mode === "stage" && (event.key === " " || event.key === "Enter")) stage?.next();
    else if (mode === "side" && event.key === "Enter") stage?.next();
    else if (event.key === " ") toggleAuto();
    else return;
    event.preventDefault();
  };

  onMount(() => {
    readerSettings.load();
    if (loading) return;
    // Auto is kept, as the game keeps it; it starts on its own only on the stage.
    if (mode !== "text" && readerSettings.current.auto) auto = true;
    before = local.data.reading[key];
    const restore = marker;
    stageStart = restore;
    if (restore !== null)
      requestAnimationFrame(() => rows[restore]?.scrollIntoView({ block: "center" }));

    // The furthest line that has come into view counts as reached.
    const observer = new IntersectionObserver(
      (entries) => {
        let furthest = -1;
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          furthest = Math.max(furthest, Number((entry.target as HTMLElement).dataset.line));
        }
        if (furthest >= 0) reach(furthest);
      },
      { threshold: 1 }
    );
    for (const row of rows) if (row) observer.observe(row);
    return () => {
      observer.disconnect();
      clearTimer();
      stopVoice();
    };
  });

  /** Where the text, the stage and the chapters go in each mode (the reader is a container). */
  const layout = $derived(
    mode === "side"
      ? {
          body: "@3xl:grid @3xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] @3xl:items-start @7xl:grid-cols-[15rem_minmax(0,1fr)_minmax(0,1fr)] @7xl:gap-8",
          script: "@3xl:col-start-1 @3xl:row-start-1 @7xl:col-start-2",
          stage: [
            "@3xl:sticky @3xl:col-start-2 @3xl:row-start-1 @7xl:col-start-3",
            view.mode === "page" ? "top-[calc(var(--shell-top)+6rem)]" : "top-24"
          ].join(" "),
          chapters: "@3xl:col-start-1 @3xl:row-start-2 @7xl:sticky @7xl:top-24 @7xl:row-start-1"
        }
      : {
          body: [
            "@4xl:grid @4xl:items-start @4xl:justify-center @4xl:gap-8",
            mode === "stage"
              ? "@4xl:grid-cols-[15rem_minmax(0,64rem)]"
              : "@4xl:grid-cols-[15rem_minmax(0,45rem)]"
          ].join(" "),
          script: mode === "stage" ? "hidden" : "@4xl:col-start-2 @4xl:row-start-1",
          stage: "@4xl:col-start-2 @4xl:row-start-1",
          chapters: "@4xl:sticky @4xl:top-24 @4xl:col-start-1 @4xl:row-start-1"
        }
  );

  const linkClass =
    "chamfer press inline-flex min-h-11 items-center gap-1 px-3 text-sm font-bold ring-1 ring-line2 ring-inset hover:text-hi";
</script>

<svelte:window {onkeydown} />

<div bind:this={root} class="@container flex min-h-full flex-col">
  <header
    class={[
      "sticky z-10 flex flex-col gap-0.5 border-b border-line bg-bg px-4 pt-3",
      view.mode === "page" ? "top-0 lg:top-(--shell-top)" : "top-0"
    ]}
  >
    <div class="flex items-center gap-3">
      <div class="flex min-w-0 flex-1 flex-col gap-0.5">
        <p class="truncate font-mono text-xs text-muted">
          {kindLabel} · {text().f(stageless ? "reader.mcOf" : "reader.chapterOf", {
            n: data.index + 1,
            total: data.chapters.length
          })}
        </p>
        <h2 class="truncate text-base font-black">
          {#if data.source.href}
            <LayerLink href={data.source.href} class="hover:text-hi">{sourceTitle}</LayerLink>
          {:else}
            {sourceTitle}
          {/if}
          {#if chapterTitle}<span class="mx-1 text-muted" aria-hidden="true">·</span
            >{chapterTitle}{/if}
        </h2>
      </div>
      {#if total > 0 && !stageless}
        <div class={["shrink-0", wide.current ? "w-72" : "w-40"]}>
          <Segmented
            label={text().t("reader.mode")}
            options={modeOptions}
            value={mode}
            onchange={setMode}
          />
        </div>
      {/if}
    </div>
    <div
      class="-mx-4 mt-2 h-1 bg-line"
      role="progressbar"
      aria-label={text().t("reader.progress")}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(ratio * 100)}
      aria-valuetext={formatPercent(ratio, text().locale)}
    >
      <div
        class="h-full origin-left bg-hi transition-transform duration-(--dur-quick)"
        style:transform={`scaleX(${ratio})`}
      ></div>
    </div>
  </header>

  <div class={["flex flex-1 flex-col gap-6 px-4 py-5", layout.body]}>
    <section
      class={["flex min-w-0 flex-col gap-4", layout.script]}
      aria-label={text().t("reader.script")}
    >
      {#if castIds.length > 1}
        <div class="flex flex-col gap-1.5">
          <p class="text-xs text-muted">{text().t("reader.cast")}</p>
          <div class="no-scrollbar -mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
            {#each castIds as id (id)}
              <button
                type="button"
                class="press shrink-0 rounded-full p-0.5"
                aria-pressed={castFilter === id}
                onclick={() => (castFilter = castFilter === id ? null : id)}
              >
                <CharAvatar
                  {id}
                  size={36}
                  selected={castFilter === id}
                  alt={characterName(text(), id)}
                />
              </button>
            {/each}
          </div>
        </div>
      {/if}

      {#if loading}
        <div class="flex flex-col gap-3" aria-busy="true">
          {#each [0.8, 0.6, 0.9, 0.5, 0.7] as width, index (index)}
            <div class="flex items-start gap-3">
              <div class="size-9 shrink-0 animate-pulse rounded-full bg-line"></div>
              <div class="h-4 animate-pulse bg-line" style:width={`${width * 100}%`}></div>
            </div>
          {/each}
        </div>
      {:else if failed}
        <p class="border border-line bg-surf p-4 text-sm text-muted" role="status">
          {text().t("reader.failed")}
        </p>
      {:else if total === 0}
        <p class="border border-line bg-surf p-4 text-sm text-muted" role="status">
          {text().t("reader.empty")}
        </p>
      {:else}
        <ol class={["flex flex-col", fontClass]}>
          {#each lines as line, index (index)}
            <li
              bind:this={rows[index]}
              data-line={index}
              class={[
                "scroll-my-24",
                !visible(index) && line.kind !== "scene" && "hidden",
                castFilter !== null && line.kind === "scene" && "hidden"
              ]}
            >
              {#if line.kind === "scene"}
                <p class="py-3 text-center font-mono text-xs text-muted">— {line.text} —</p>
              {:else}
                <div
                  class={[
                    "flex items-start border-l-3 transition-colors duration-(--dur-quick)",
                    current === index ? "border-hi bg-surf" : "border-transparent"
                  ]}
                >
                  <button
                    type="button"
                    class="flex min-w-0 flex-1 items-start gap-3 py-2 pr-1 pl-2 text-left hover:bg-surf"
                    aria-current={current === index ? "step" : undefined}
                    onclick={() => choose(index)}
                  >
                    {#if line.kind === "talk"}
                      {#if line.characterId !== null}
                        <CharAvatar id={line.characterId} size={36} class="mt-0.5" />
                      {:else}
                        <span
                          class="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-line text-sm font-bold text-muted"
                          aria-hidden="true">{line.name.slice(0, 1)}</span
                        >
                      {/if}
                      <span class="flex min-w-0 flex-col">
                        <span class="text-[0.8em] font-bold text-muted">{line.name}</span>
                        <span class={["whitespace-pre-line", line.monologue && "text-soft italic"]}
                          >{line.text}</span
                        >
                      </span>
                    {:else}
                      <span class="pl-12 whitespace-pre-line text-muted italic">{line.text}</span>
                    {/if}
                  </button>
                  {#if mode === "text" && readerSettings.current.voice && line.voice.length > 0}
                    <button
                      type="button"
                      class="press relative flex size-11 shrink-0 items-center justify-center overflow-hidden text-hi"
                      aria-label={text().t(
                        speaking === index ? "reader.voice.stop" : "reader.voice.play"
                      )}
                      aria-pressed={speaking === index}
                      aria-busy={speaking === index && voiceLoading}
                      onclick={() => onVoice(index)}
                    >
                      <Icon icon={speaking === index ? stopIcon : volumeHigh} />
                      {#if speaking === index && voiceLoading}
                        <span
                          class="nav-progress absolute inset-x-1.5 bottom-1 h-0.75"
                          aria-hidden="true"
                        ></span>
                      {/if}
                    </button>
                  {/if}
                </div>
              {/if}
              {#if marker === index}
                <p
                  class="my-2 flex items-center gap-2 font-mono text-xs font-bold text-hi"
                  role="note"
                >
                  <span class="h-px flex-1 bg-hi"></span>
                  {text().t("reader.lastRead")}
                  <span class="h-px flex-1 bg-hi"></span>
                </p>
              {/if}
            </li>
          {/each}
        </ol>
      {/if}
    </section>

    {#if mode !== "text"}
      <div class={["min-w-0", layout.stage]}>
        <StageView
          bind:this={stage}
          {scenario}
          region={data.region}
          isCardStory={data.kind === "card"}
          {total}
          startLine={stageStart}
          line={current}
          {auto}
          {fast}
          voice={readerSettings.current.voice}
          bleed={mode === "stage"}
          {lines}
          {speaking}
          onLine={onStageLine}
          onText={() => setMode("text")}
          onAuto={toggleAuto}
          onFast={toggleFast}
          onVoice={toggleVoice}
          {onLogVoice}
          onEnd={onStageEnd}
        />
      </div>
    {/if}

    {#if data.chapters.length > 1}
      <nav
        class={["flex flex-col gap-2", layout.chapters]}
        aria-label={text().t("reader.chapters")}
      >
        <p class="flex items-baseline justify-between gap-2">
          <span class="tick-heading text-[15px] font-black">{text().t("reader.chapters")}</span>
          <span class="font-mono text-xs text-muted"
            >{text().f(stageless ? "reader.mcCount" : "reader.chapterCount", {
              count: data.chapters.length
            })}</span
          >
        </p>
        <RowList as="ol">
          {#each data.chapters as chapter, index (chapter.readingKey)}
            {@const state = chapterState(chapter)}
            <li>
              <a
                href={chapter.path}
                class={[
                  "flex min-h-12 flex-col justify-center px-3 py-1.5 hover:text-hi",
                  state === "reading" ? "border-l-3 border-hi bg-surf" : "bg-surf"
                ]}
                aria-current={state === "reading" ? "page" : undefined}
                onclick={(event) => openChapter(event, chapter)}
              >
                <span class="flex items-baseline justify-between gap-2 text-xs">
                  <span class="font-mono font-bold">{chapterNo(index + 1)}</span>
                  {#if state === "reading"}
                    <span class="font-bold text-hi">{text().t("reader.state.reading")}</span>
                  {:else if state === "read"}
                    <span class="text-muted">{text().t("reader.state.read")}</span>
                  {/if}
                </span>
                {#if chapter.title}<span class="truncate text-sm">{chapter.title}</span>{/if}
              </a>
            </li>
          {/each}
        </RowList>
        <p class="text-xs text-muted">{text().t("reader.savedHere")}</p>
      </nav>
    {/if}
  </div>

  <footer
    class={[
      "sticky z-10 border-t border-line bg-bg p-2",
      // As a page, the bar stays in view, stacked on the dock on phones.
      view.mode === "layer"
        ? "bottom-0 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
        : "bottom-(--dock-space) lg:bottom-0"
    ]}
  >
    <div class="mx-auto flex max-w-5xl items-center gap-1.5">
      {#if previous}
        <a
          href={previous.path}
          class={[linkClass, "bg-surf"]}
          onclick={(event) => openChapter(event, previous)}
          aria-label={text().t("reader.previous")}
        >
          <Icon icon={chevronLeft} /><span class="hidden sm:inline"
            >{text().t("reader.previous")}</span
          >
        </a>
      {/if}
      <div class="flex flex-1 flex-wrap items-center justify-center gap-1.5">
        {#if total > 0}
          <Chip pressed={auto} onclick={toggleAuto}>{text().t("reader.auto")}</Chip>
          {#if mode !== "text"}
            <Chip pressed={fast} onclick={toggleFast}>{text().t("reader.fast")}</Chip>
          {/if}
          <Chip pressed={readerSettings.current.voice} onclick={toggleVoice}
            >{text().t("reader.voice")}</Chip
          >
          {#if mode !== "text" && next}
            <Chip
              pressed={readerSettings.current.consecutive}
              onclick={() => readerSettings.set("consecutive", !readerSettings.current.consecutive)}
              >{text().t("reader.consecutive")}</Chip
            >
          {/if}
          <div
            class={["flex", mode === "stage" && "hidden"]}
            role="group"
            aria-label={text().t("reader.fontSize")}
          >
            <button
              type="button"
              class="press min-h-11 min-w-11 px-2 font-bold hover:text-hi disabled:opacity-40"
              aria-label={text().t("reader.fontSmaller")}
              disabled={prefs.current.storyFontSize === "s"}
              onclick={() => stepFont(-1)}>A−</button
            >
            <button
              type="button"
              class="press min-h-11 min-w-11 px-2 text-lg font-bold hover:text-hi disabled:opacity-40"
              aria-label={text().t("reader.fontLarger")}
              disabled={prefs.current.storyFontSize === "l"}
              onclick={() => stepFont(1)}>A+</button
            >
          </div>
        {/if}
      </div>
      {#if next}
        <a
          href={next.path}
          class={[linkClass, "bg-brand text-brand-fg ring-0 hover:text-brand-fg"]}
          onclick={(event) => openChapter(event, next)}
          aria-label={text().t("reader.next")}
        >
          <span class="hidden sm:inline">{text().t("reader.next")}</span><Icon
            icon={chevronRight}
          />
        </a>
      {/if}
    </div>
    {#if total > 0}
      <p
        class="mt-1 hidden items-center justify-center gap-3 text-xs text-muted lg:flex touch:hidden!"
      >
        <span class="inline-flex items-center gap-1"
          ><Kbd keys={["←", "→"]} tone="soft" />{text().t("reader.keys.lines")}</span
        >
        <span class="inline-flex items-center gap-1"
          ><Kbd keys={[text().t("reader.keys.space")]} tone="soft" />{text().t(
            mode === "stage" ? "reader.keys.next" : "reader.keys.auto"
          )}</span
        >
      </p>
    {/if}
  </footer>
</div>

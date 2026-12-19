<script lang="ts">
  // The reader's stage: the chapter played with Live2D in a 16:9 canvas, as large as the window
  // lets it be, with the line controls, the lines so far (the log) and full screen under it.
  // Tapping the stage (or Enter / Space on it) skips the running animation or goes on. Full
  // screen covers the window; on a phone held upright the stage turns sideways to fill it. The
  // player loads on demand (`stage/stage-session.ts`) and is torn down with this component, so
  // closing the reader or changing the chapter stops its sound. As in the game: a tap while Auto
  // or Fast (skip mode) is on stops it, the text box can be hidden (a tap brings it back), the log
  // replays a line's voice, and Skip ends the chapter after asking.
  import chevronLeft from "@iconify-icons/mdi/chevron-left";
  import chevronRight from "@iconify-icons/mdi/chevron-right";
  import closeIcon from "@iconify-icons/mdi/close";
  import eyeOff from "@iconify-icons/mdi/eye-off-outline";
  import fullscreenIcon from "@iconify-icons/mdi/fullscreen";
  import logIcon from "@iconify-icons/mdi/message-text-outline";
  import refresh from "@iconify-icons/mdi/refresh";
  import skipForward from "@iconify-icons/mdi/skip-forward";
  import stopIcon from "@iconify-icons/mdi/stop";
  import volumeHigh from "@iconify-icons/mdi/volume-high";
  import textIcon from "@iconify-icons/mdi/text-long";
  import type { Region, StoryLine } from "@platform/sekai-domain";
  import { onMount, tick, untrack } from "svelte";
  import type { Attachment } from "svelte/attachments";
  import Icon from "#lib/components/Icon.svelte";
  import Chip from "#lib/components/content/Chip.svelte";
  import { useText } from "#lib/i18n/context.js";
  import { prefs } from "#lib/prefs/prefs.svelte.js";
  import type { Stage, StageStatus } from "./stage/stage-session.js";

  let {
    scenario,
    region,
    isCardStory,
    total,
    startLine,
    line,
    auto,
    fast,
    voice,
    bleed = false,
    lines,
    speaking = null,
    onLine,
    onText,
    onAuto,
    onFast,
    onVoice,
    onLogVoice,
    onEnd
  }: {
    scenario: unknown;
    region: Region;
    isCardStory: boolean;
    /** How many lines the reader shows. */
    total: number;
    /** The line to start from; null for the beginning. */
    startLine: number | null;
    /** The reader's current line, for the counter. */
    line: number | null;
    auto: boolean;
    /** The game's skip mode (fast-forward). */
    fast: boolean;
    voice: boolean;
    /** Edge to edge on narrow screens (the stage alone). */
    bleed?: boolean;
    /** The reader's lines, for the log. */
    lines: readonly StoryLine[];
    /** The line whose voice the log is playing. */
    speaking?: number | null;
    onLine: (index: number) => void;
    /** Leaves the stage for the text. */
    onText: () => void;
    onAuto: () => void;
    onFast: () => void;
    onVoice: () => void;
    /** Plays or stops a line's voice from the log. */
    onLogVoice: (index: number) => void;
    /** The chapter has played to its end. */
    onEnd: () => void;
  } = $props();
  const text = useText();

  let host = $state<HTMLElement>();
  let stage = $state.raw<Stage | null>(null);
  let status = $state<StageStatus>("loading");
  let failure = $state<"webgl" | "load" | null>(null);
  let progress = $state(0);
  let choices = $state<readonly string[] | null>(null);
  let attempt = $state(0);

  $effect(() => {
    const element = host;
    void attempt;
    if (!element) return;
    let active: Stage | null = null;
    let cancelled = false;
    let observer: ResizeObserver | null = null;
    status = "loading";
    failure = null;
    progress = 0;
    choices = null;

    void (async () => {
      const session = await import("./stage/stage-session.js").catch(() => null);
      if (cancelled) return;
      if (session === null) {
        failure = "load";
        return;
      }
      if (!session.hasWebgl()) {
        failure = "webgl";
        return;
      }
      const created = untrack(() =>
        session.createStage({
          host: element,
          scenario,
          region,
          isCardStory,
          lineCount: total,
          auto,
          voice,
          textAnimation: !prefs.reducedMotion,
          events: {
            status: (next) => {
              status = next;
              if (next === "error") failure = "load";
              if (next === "finished") onEnd();
            },
            progress: (ratio) => (progress = Math.max(progress, ratio)),
            line: (index) => onLine(index),
            choices: (next) => (choices = next)
          }
        })
      );
      active = created;
      stage = created;
      observer = new ResizeObserver(() => created.resize());
      observer.observe(element);
      await created.start(untrack(() => startLine));
    })();

    return () => {
      cancelled = true;
      observer?.disconnect();
      active?.destroy();
      stage = null;
    };
  });

  // The log and the Skip question hold Auto, as the game's dialogs do.
  $effect(() => {
    stage?.setAuto(auto && !logOpen && !askSkip);
  });
  $effect(() => {
    stage?.setFast(fast && !logOpen && !askSkip);
  });
  $effect(() => {
    stage?.setUiVisible(!uiHidden);
  });
  $effect(() => {
    stage?.setVoice(voice);
  });
  $effect(() => {
    stage?.setTextAnimation(!prefs.reducedMotion);
  });

  export const next = (): void => stage?.next();
  export const previous = (): void => stage?.previous();
  export const seek = (index: number): void => stage?.seek(index);

  const ready = $derived(failure === null && status !== "loading");

  // ---- the stage's own controls ----

  let uiHidden = $state(false);
  let askSkip = $state(false);
  /** A tap brings hidden text back, stops Fast or Auto, or goes on. */
  const tap = (): void => {
    if (uiHidden) uiHidden = false;
    else if (fast) onFast();
    else if (auto) onAuto();
    else next();
  };
  const skip = (): void => {
    askSkip = false;
    logOpen = false;
    stage?.skipToEnd();
  };

  // ---- full screen ----

  let immersive = $state(false);
  /** Whether the browser's own full screen was entered for it (and is left with it). */
  let native = false;
  const enterImmersive = async (): Promise<void> => {
    immersive = true;
    logOpen = false;
    try {
      if (document.fullscreenEnabled && !document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        native = true;
        await (screen.orientation as ScreenOrientation & { lock?: (to: string) => Promise<void> })
          .lock?.("landscape")
          .catch(() => {});
      }
    } catch {
      // No full screen here (an iPhone): the stage still covers the window.
    }
  };
  /**
   * Full screen moves the stage to the app's root element, out of the page's stacking context
   * (its view transition), so it covers the dock and the header; it goes back when it leaves.
   */
  const lift: Attachment<HTMLElement> = (node) => {
    let root: HTMLElement = node;
    while (root.parentElement && root.parentElement !== document.body) root = root.parentElement;
    if (root === node) return;
    const anchor = document.createComment("");
    node.before(anchor);
    root.append(node);
    return () => {
      anchor.before(node);
      anchor.remove();
    };
  };
  const leaveImmersive = (): void => {
    immersive = false;
    if (native && document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    native = false;
  };
  onMount(() => {
    const sync = (): void => {
      // Leaving the browser's full screen (Esc, Back) leaves the stage's too.
      if (native && !document.fullscreenElement) {
        native = false;
        immersive = false;
      }
    };
    document.addEventListener("fullscreenchange", sync);
    return () => {
      document.removeEventListener("fullscreenchange", sync);
      if (native && document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    };
  });
  const onkeydown = (event: KeyboardEvent): void => {
    if (event.key !== "Escape") return;
    if (askSkip) askSkip = false;
    else if (uiHidden) uiHidden = false;
    else if (logOpen) logOpen = false;
    else if (immersive && !native) leaveImmersive();
    else return;
    event.stopPropagation();
  };

  // ---- the log: the lines so far ----

  let logOpen = $state(false);
  let logList = $state<HTMLElement>();
  const logLines = $derived(
    lines
      .slice(0, (line ?? -1) + 1)
      .flatMap((item, index) => (item.kind === "scene" ? [] : [{ item, index }]))
  );
  const toggleLog = async (): Promise<void> => {
    logOpen = !logOpen;
    if (!logOpen) return;
    await tick();
    logList?.scrollTo({ top: logList.scrollHeight });
  };
  const jump = (index: number): void => {
    logOpen = false;
    seek(index);
  };

  const iconButton =
    "press flex size-11 shrink-0 items-center justify-center disabled:pointer-events-none disabled:opacity-40";
  const overlayChip =
    "chamfer press inline-flex min-h-10 items-center gap-1.5 px-3 text-sm font-bold";
</script>

<!-- Capture: Escape closes the log or full screen before it closes the reader layer. -->
<svelte:window onkeydowncapture={onkeydown} />

<section class="flex min-w-0 flex-col gap-1" aria-label={text().t("reader.stage")}>
  <div
    class={immersive
      ? "stage-immersive"
      : ["flex justify-center bg-black", bleed && "-mx-4 @4xl:mx-0"]}
    {@attach immersive ? lift : undefined}
    role={immersive ? "dialog" : undefined}
    aria-modal={immersive ? "true" : undefined}
    aria-label={immersive ? text().t("reader.stage") : undefined}
  >
    <div
      class={[
        "stage-box relative aspect-video overflow-hidden bg-black select-none",
        !immersive && "w-full max-w-[calc((100dvh-15rem)*16/9)] min-w-0"
      ]}
    >
      <div bind:this={host} class="absolute inset-0"></div>
      {#if failure !== null}
        <div
          class="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-surf p-4 text-center"
          role="alert"
        >
          <p class="max-w-sm text-sm font-bold">
            {text().t(failure === "webgl" ? "reader.stage.noWebgl" : "reader.stage.failed")}
          </p>
          <div class="flex flex-wrap justify-center gap-2">
            <Chip onclick={onText}
              ><Icon icon={textIcon} size={16} />{text().t("reader.stage.toText")}</Chip
            >
            {#if failure === "load"}
              <Chip onclick={() => (attempt += 1)}
                ><Icon icon={refresh} size={16} />{text().t("reader.stage.retry")}</Chip
              >
            {/if}
          </div>
        </div>
      {:else if status === "loading"}
        <div
          class="lanes absolute inset-0 flex flex-col items-center justify-center gap-3 bg-hero p-4 text-brand-fg"
          role="status"
        >
          <p class="text-sm font-bold">
            {text().f("reader.stage.loading", { percent: `${Math.floor(progress * 100)}%` })}
          </p>
          <div class="h-1 w-2/5 bg-brand-fg/25">
            <div
              class="h-full origin-left bg-brand-tint transition-transform duration-(--dur-quick)"
              style:transform={`scaleX(${progress})`}
            ></div>
          </div>
        </div>
      {:else}
        <button
          type="button"
          class="absolute inset-0 cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-hi"
          aria-label={text().t(
            uiHidden
              ? "reader.stage.showUi"
              : fast
                ? "reader.stage.stopFast"
                : auto
                  ? "reader.stage.stopAuto"
                  : "reader.stage.next"
          )}
          onclick={tap}
        ></button>
        {#if choices}
          <div
            class="absolute inset-x-0 top-1/2 flex -translate-y-1/2 flex-col items-center gap-2 p-4"
            role="group"
            aria-label={text().t("reader.stage.choices")}
          >
            {#each choices as choice, index (index)}
              <button
                type="button"
                class="chamfer press min-h-11 w-full max-w-sm bg-surf/95 px-4 text-sm font-bold text-fg hover:text-hi"
                onclick={next}>{choice}</button
              >
            {/each}
          </div>
        {/if}
      {/if}

      {#if immersive && !uiHidden}
        <div class="absolute inset-x-2 top-2 flex items-start justify-between gap-2">
          <p class="bg-black/50 px-2 py-1 font-mono text-xs text-white" aria-live="polite">
            {#if status === "finished"}
              {text().t("reader.stage.end")}
            {:else if line !== null}
              {text().f("reader.stage.lineOf", { n: line + 1, total })}
            {/if}
          </p>
          <button
            type="button"
            class={[iconButton, "bg-black/50 text-white hover:bg-black/70"]}
            aria-label={text().t("reader.stage.fullscreen.exit")}
            onclick={leaveImmersive}><Icon icon={closeIcon} /></button
          >
        </div>
        <div class="absolute right-2 bottom-2 flex gap-1.5">
          <button
            type="button"
            class={[overlayChip, auto ? "bg-brand text-brand-fg" : "bg-black/50 text-white"]}
            aria-pressed={auto}
            onclick={onAuto}>{text().t("reader.auto")}</button
          >
          <button
            type="button"
            class={[overlayChip, fast ? "bg-brand text-brand-fg" : "bg-black/50 text-white"]}
            aria-pressed={fast}
            onclick={onFast}>{text().t("reader.fast")}</button
          >
          <button
            type="button"
            class={[overlayChip, voice ? "bg-brand text-brand-fg" : "bg-black/50 text-white"]}
            aria-pressed={voice}
            onclick={onVoice}>{text().t("reader.voice")}</button
          >
          <button
            type="button"
            class={[overlayChip, logOpen ? "bg-brand text-brand-fg" : "bg-black/50 text-white"]}
            aria-pressed={logOpen}
            disabled={!ready}
            onclick={toggleLog}
            ><Icon icon={logIcon} size={16} />{text().t("reader.stage.log")}</button
          >
          <button
            type="button"
            class={[overlayChip, "bg-black/50 text-white"]}
            aria-label={text().t("reader.stage.hideUi")}
            title={text().t("reader.stage.hideUi")}
            disabled={!ready}
            onclick={() => (uiHidden = true)}><Icon icon={eyeOff} size={18} /></button
          >
          <button
            type="button"
            class={[overlayChip, "bg-black/50 text-white"]}
            aria-label={text().t("reader.stage.skip")}
            title={text().t("reader.stage.skip")}
            disabled={!ready || status === "finished"}
            onclick={() => (askSkip = true)}><Icon icon={skipForward} size={18} /></button
          >
        </div>
      {/if}

      {#if askSkip}
        <div class="absolute inset-0 flex items-center justify-center bg-scrim p-4">
          <div
            class="flex w-full max-w-xs flex-col gap-3 border border-line bg-surf p-4 text-fg"
            role="alertdialog"
            aria-modal="true"
            aria-label={text().t("reader.stage.skip")}
          >
            <p class="text-sm font-bold">{text().t("reader.stage.skip.confirm")}</p>
            <div class="flex justify-end gap-2">
              <Chip onclick={() => (askSkip = false)}>{text().t("reader.stage.skip.cancel")}</Chip>
              <button
                type="button"
                class="chamfer press min-h-10 bg-brand px-4 text-sm font-bold text-brand-fg"
                onclick={skip}>{text().t("reader.stage.skip.go")}</button
              >
            </div>
          </div>
        </div>
      {/if}

      {#if logOpen}
        <div
          class="absolute inset-y-0 right-0 flex w-80 max-w-[85%] flex-col border-l border-line bg-surf/95 text-fg"
          role="dialog"
          aria-label={text().t("reader.stage.log")}
        >
          <div class="flex shrink-0 items-center justify-between pl-3">
            <p class="text-sm font-black">{text().t("reader.stage.log")}</p>
            <button
              type="button"
              class={[iconButton, "hover:text-hi"]}
              aria-label={text().t("reader.stage.log.close")}
              onclick={() => (logOpen = false)}><Icon icon={closeIcon} /></button
            >
          </div>
          <ol bind:this={logList} class="no-scrollbar min-h-0 flex-1 overflow-y-auto px-1 pb-2">
            {#each logLines as { item, index } (index)}
              <li
                class={[
                  "flex items-start border-l-3",
                  index === line ? "border-hi" : "border-transparent"
                ]}
              >
                <button
                  type="button"
                  class="flex min-w-0 flex-1 flex-col px-2 py-1.5 text-left text-sm hover:bg-bg"
                  onclick={() => jump(index)}
                >
                  {#if item.kind === "talk"}
                    <span class="text-xs font-bold text-muted">{item.name}</span>
                  {/if}
                  <span
                    class={[
                      "whitespace-pre-line",
                      item.kind === "narration" && "text-muted italic"
                    ]}>{item.text}</span
                  >
                </button>
                {#if item.voice.length > 0}
                  <button
                    type="button"
                    class={[iconButton, speaking === index ? "text-hi" : "hover:text-hi"]}
                    aria-label={text().t(
                      speaking === index ? "reader.voice.stop" : "reader.voice.play"
                    )}
                    aria-pressed={speaking === index}
                    onclick={() => onLogVoice(index)}
                    ><Icon icon={speaking === index ? stopIcon : volumeHigh} size={18} /></button
                  >
                {/if}
              </li>
            {/each}
          </ol>
        </div>
      {/if}
    </div>
  </div>

  <div class="flex items-center gap-1">
    <button
      type="button"
      class={[iconButton, "hover:text-hi"]}
      disabled={!ready}
      aria-label={text().t("reader.stage.previous")}
      title={text().t("reader.stage.previous")}
      onclick={previous}><Icon icon={chevronLeft} /></button
    >
    <button
      type="button"
      class={[iconButton, "hover:text-hi"]}
      disabled={!ready || status === "finished"}
      aria-label={text().t("reader.stage.next")}
      title={text().t("reader.stage.next")}
      onclick={next}><Icon icon={chevronRight} /></button
    >
    <p class="min-w-0 flex-1 truncate font-mono text-xs text-muted" aria-live="polite">
      {#if status === "finished"}
        {text().t("reader.stage.end")}
      {:else if line !== null}
        {text().f("reader.stage.lineOf", { n: line + 1, total })}
      {/if}
    </p>
    <button
      type="button"
      class={[iconButton, "hover:text-hi"]}
      disabled={!ready || status === "finished"}
      aria-label={text().t("reader.stage.skip")}
      title={text().t("reader.stage.skip")}
      onclick={() => (askSkip = true)}><Icon icon={skipForward} /></button
    >
    <button
      type="button"
      class={[iconButton, uiHidden ? "text-hi" : "hover:text-hi"]}
      disabled={!ready}
      aria-label={text().t("reader.stage.hideUi")}
      aria-pressed={uiHidden}
      title={text().t("reader.stage.hideUi")}
      onclick={() => (uiHidden = !uiHidden)}><Icon icon={eyeOff} /></button
    >
    <button
      type="button"
      class={[iconButton, logOpen ? "text-hi" : "hover:text-hi"]}
      disabled={!ready}
      aria-label={text().t("reader.stage.log")}
      aria-pressed={logOpen}
      title={text().t("reader.stage.log")}
      onclick={toggleLog}><Icon icon={logIcon} /></button
    >
    <button
      type="button"
      class={[iconButton, "hover:text-hi"]}
      disabled={failure !== null}
      aria-label={text().t("reader.stage.fullscreen")}
      title={text().t("reader.stage.fullscreen")}
      onclick={enterImmersive}><Icon icon={fullscreenIcon} /></button
    >
  </div>
</section>

<style>
  /* Full screen: the stage covers the window, the largest 16:9 that fits. */
  .stage-immersive {
    position: fixed;
    inset: 0;
    z-index: 70;
    display: flex;
    align-items: center;
    justify-content: center;
    background: #000;
    container-type: size;
  }
  .stage-immersive .stage-box {
    width: min(100cqw, calc(100cqh * 16 / 9));
  }
  /* A phone held upright: the stage turns sideways to fill the screen. */
  @media (orientation: portrait) and (pointer: coarse) {
    .stage-immersive {
      inset: auto;
      top: 0;
      left: 0;
      width: 100dvh;
      height: 100vw;
      transform-origin: top left;
      transform: translateX(100vw) rotate(90deg);
    }
  }
</style>

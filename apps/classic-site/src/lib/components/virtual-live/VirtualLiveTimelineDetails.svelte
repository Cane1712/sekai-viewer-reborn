<!-- The full MC timeline. 100 events show at first; a button adds the next 100. -->
<script lang="ts" module>
  import type { VirtualLiveTimelineCategory } from "#content/lib/domain/virtual-live-timeline.js";

  export const timelineCategories: VirtualLiveTimelineCategory[] = [
    "dialogue",
    "annotation",
    "cast",
    "performance",
    "stage",
    "audience",
    "audio",
    "other"
  ];
  /** The starting selection. */
  export const defaultTimelineCategories: VirtualLiveTimelineCategory[] = [
    "dialogue",
    "annotation",
    "cast",
    "audio"
  ];
  export const TIMELINE_BATCH_SIZE = 100;

  /** Turns `motionKey` or `sound_key` into "motion Key" / "sound key". */
  export const formatTimelineKey = (key: string): string =>
    key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replaceAll("_", " ");

  /** `mm:ss.s`, or null when there is no time. */
  export const formatTimelineTime = (seconds: number | null): string | null => {
    if (seconds === null) return null;
    const minutes = Math.floor(seconds / 60);
    const remainder = (seconds % 60).toFixed(1).padStart(4, "0");
    return `${String(minutes).padStart(2, "0")}:${remainder}`;
  };
</script>

<script lang="ts">
  import { Collapse } from "@platform/ui-classic";
  import AudioPlayButton from "#classic/components/classic/AudioPlayButton.svelte";
  import { characterIconURL } from "#classic/components/classic/filter-icons.js";
  import type {
    JsonValue,
    VirtualLiveTimelineDocument,
    VirtualLiveTimelineEvent
  } from "#content/lib/domain/virtual-live-timeline.js";

  type Props = {
    document: VirtualLiveTimelineDocument;
    t: (key: string, fallback?: string) => string;
    audioLabels: { play: string; stop: string; download: string };
  };

  let { document, t, audioLabels }: Props = $props();

  const baseId = $props.id();
  let selected = $state<VirtualLiveTimelineCategory[]>([...defaultTimelineCategories]);
  let limit = $state(TIMELINE_BATCH_SIZE);
  let openDetails = $state<Record<number, boolean>>({});

  const filtered = $derived(document.events.filter((event) => selected.includes(event.category)));
  const visible = $derived(filtered.slice(0, limit));

  const toggle = (category: VirtualLiveTimelineCategory): void => {
    selected = selected.includes(category)
      ? selected.filter((item) => item !== category)
      : [...selected, category];
    limit = TIMELINE_BATCH_SIZE;
  };
  const selectAll = (): void => {
    selected = [...timelineCategories];
    limit = TIMELINE_BATCH_SIZE;
  };

  const categoryLabel = (category: VirtualLiveTimelineCategory): string =>
    t(`virtualLiveTimelineCategory.${category}`);
  const timeText = (seconds: number | null): string =>
    formatTimelineTime(seconds) ?? t("virtualLiveTimelineTimeUnavailable");
  const formatValue = (value: JsonValue): string => {
    if (value === null) return t("shared.status.notAvailable");
    if (typeof value === "boolean") {
      return value ? t("virtualLiveTimelineBooleanYes") : t("virtualLiveTimelineBooleanNo");
    }
    if (typeof value === "object") return JSON.stringify(value, null, 2);
    return String(value);
  };
  const primaryKeys = (event: VirtualLiveTimelineEvent): string[] => {
    if (event.category === "dialogue") return ["serif"];
    if (event.category === "annotation") return ["comment"];
    if (event.category === "cast") return ["action", "name", "target"];
    if (event.category === "audio") return ["soundKey", "SoundKey"];
    return ["action", "name", "target", "value", "clip", "sound"];
  };
  const attribute = (event: VirtualLiveTimelineEvent, keys: string[]): JsonValue | undefined => {
    for (const key of keys) if (key in event.attributes) return event.attributes[key];
    return undefined;
  };
  const primaryText = (event: VirtualLiveTimelineEvent): string => {
    const primary = attribute(event, primaryKeys(event));
    if (primary !== undefined) return formatValue(primary);
    if (event.category === "cast" || event.type === "audience") return "";
    return t("virtualLiveTimelineEventSummary", "{category}: {type}")
      .replace("{category}", categoryLabel(event.category))
      .replace("{type}", formatTimelineKey(event.type));
  };
  const remaining = (event: VirtualLiveTimelineEvent): [string, JsonValue][] => {
    const consumed =
      event.category === "dialogue"
        ? [...primaryKeys(event), "displayName", "speakerName"]
        : primaryKeys(event);
    return Object.entries(event.attributes).filter(([key]) => !consumed.includes(key));
  };
  const speaker = (event: VirtualLiveTimelineEvent): string | null =>
    event.displayName?.trim() || event.characterName?.trim() || null;
</script>

{#snippet characterChip(characterId: number | null, name: string)}
  <span class="cv-chip cv-chip--small">
    {#if characterId !== null && characterIconURL(characterId)}
      <img
        class="cv-chip__avatar"
        src={characterIconURL(characterId)}
        alt=""
        aria-hidden="true"
        loading="lazy"
      />
    {/if}
    <span class="cv-chip__label">{name}</span>
  </span>
{/snippet}

<div class="flex flex-col gap-2">
  <div class="flex flex-wrap gap-1" role="group" aria-label={t("virtualLiveTimelineFiltersLabel")}>
    {#each timelineCategories as category (category)}
      {@const on = selected.includes(category)}
      <button
        type="button"
        class="cv-chip cv-chip--clickable"
        class:cv-chip--primary={on}
        class:cv-chip--outlined={!on}
        aria-pressed={on}
        onclick={() => toggle(category)}
      >
        <span class="cv-chip__label"
          >{categoryLabel(category)} ({document.categoryCounts[category] ?? 0})</span
        >
      </button>
    {/each}
    <button type="button" class="cv-chip cv-chip--clickable cv-chip--outlined" onclick={selectAll}>
      <span class="cv-chip__label">{t("virtualLiveTimelineAllEvents")}</span>
    </button>
  </div>
  <p class="cv-caption cv-text-secondary m-0" aria-live="polite">
    {t("virtualLiveTimelineShowingCount")
      .replace("{shown}", String(visible.length))
      .replace("{total}", String(filtered.length))}
  </p>

  <ol class="m-0 flex list-none flex-col gap-2 p-0">
    {#each visible as event (`${event.sourceIndex}-${event.type}`)}
      {@const extra = remaining(event)}
      {@const name = speaker(event)}
      {@const text = primaryText(event)}
      {@const hasDetails =
        extra.length > 0 ||
        event.durationSec !== null ||
        event.endSec !== null ||
        event.character3dId !== null}
      {@const detailsId = `${baseId}-details-${event.sourceIndex}`}
      <li class="cv-paper cv-paper--outlined p-2">
        <div class="flex items-start gap-2">
          <time class="cv-caption cv-color-primary shrink-0 font-mono tabular-nums"
            >{timeText(event.startSec)}</time
          >
          <div class="flex min-w-0 flex-1 flex-col gap-1">
            <div class="flex flex-wrap items-center gap-1">
              <span class="cv-chip cv-chip--small cv-chip--outlined"
                ><span class="cv-chip__label">{categoryLabel(event.category)}</span></span
              >
              <span class="cv-caption cv-text-secondary">{formatTimelineKey(event.type)}</span>
            </div>
            {#if name}
              <div class="flex flex-wrap items-center gap-1">
                {@render characterChip(event.gameCharacterId, name)}
                {#if event.type === "lookAt" && event.targetDisplayName}
                  <span aria-hidden="true">→</span>
                  {@render characterChip(event.targetGameCharacterId, event.targetDisplayName)}
                {/if}
              </div>
            {/if}
            {#if text}
              <p class="cv-body2 m-0 whitespace-pre-line wrap-break-word">{text}</p>
            {/if}
          </div>
          {#if event.voiceUrl}
            <AudioPlayButton url={event.voiceUrl} labels={audioLabels} download={false} />
          {/if}
        </div>
        {#if hasDetails}
          <button
            type="button"
            class="cv-button cv-button--primary cv-button--small mt-1"
            aria-expanded={openDetails[event.sourceIndex] === true}
            aria-controls={detailsId}
            onclick={() =>
              (openDetails = {
                ...openDetails,
                [event.sourceIndex]: !openDetails[event.sourceIndex]
              })}
          >
            {t("virtualLiveTimelineDetails")}
          </button>
          <Collapse open={openDetails[event.sourceIndex] === true} id={detailsId} unmountOnExit>
            <dl class="cv-body2 m-0 grid gap-2 pt-1 sm:grid-cols-2">
              {#if event.durationSec !== null}
                <div>
                  <dt class="cv-text-secondary">{t("virtualLiveTimelineDuration")}</dt>
                  <dd class="m-0">
                    {t("virtualLiveTimelineDurationValue").replace(
                      "{duration}",
                      event.durationSec.toFixed(1)
                    )}
                  </dd>
                </div>
              {/if}
              {#if event.endSec !== null}
                <div>
                  <dt class="cv-text-secondary">{t("virtualLiveTimelineEndTime")}</dt>
                  <dd class="m-0">{timeText(event.endSec)}</dd>
                </div>
              {/if}
              {#if event.character3dId !== null}
                <div>
                  <dt class="cv-text-secondary">{t("virtualLiveTimelineCharacter3dId")}</dt>
                  <dd class="m-0">{event.character3dId}</dd>
                </div>
              {/if}
              {#each extra as [key, value] (key)}
                <div class="min-w-0">
                  <dt class="cv-text-secondary capitalize">{formatTimelineKey(key)}</dt>
                  <dd class="m-0 whitespace-pre-wrap wrap-break-word">{formatValue(value)}</dd>
                </div>
              {/each}
            </dl>
          </Collapse>
        {/if}
      </li>
    {/each}
  </ol>
  {#if limit < filtered.length}
    <button
      type="button"
      class="cv-button cv-button--outlined cv-button--primary cv-button--full-width"
      onclick={() => (limit += TIMELINE_BATCH_SIZE)}
    >
      {t("virtualLiveTimelineShowMore").replace(
        "{count}",
        String(Math.min(TIMELINE_BATCH_SIZE, filtered.length - limit))
      )}
    </button>
  {/if}
</div>

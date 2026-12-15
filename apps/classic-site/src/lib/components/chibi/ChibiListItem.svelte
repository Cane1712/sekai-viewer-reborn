<script lang="ts" module>
  export interface ChibiSpineState {
    id: number;
    spine: string;
    selectedAnimation: string | null;
    animationList: readonly string[];
    status: "loading" | "loaded" | "error";
    on: boolean;
    scale: number;
    flip: boolean;
    rotation: number;
    shadow: boolean;
  }

  export interface ChibiListItemLabels {
    show: string;
    animation: string;
    apply: string;
    moveUp: string;
    moveDown: string;
    delete: string;
    expand: string;
    flip: string;
    shadow: string;
    rotation: string;
    zoom: string;
    noOptions: string;
    clear: string;
    open: string;
    close: string;
  }
</script>

<script lang="ts">
  import Icon from "@iconify/svelte";
  import { Autocomplete, Collapse, Switch, Tooltip } from "@platform/ui-classic";

  type Props = {
    state: ChibiSpineState;
    labels: ChibiListItemLabels;
    onChangeState: (state: ChibiSpineState) => void;
    onSetTransform: (state: ChibiSpineState) => void;
    onSetDisplay: (state: ChibiSpineState) => void;
    onSetShadow: (state: ChibiSpineState) => void;
    onDelete: (id: number) => void;
    onMove: (id: number, offset: number) => void;
    onSetAnimation: (id: number, animation: string) => void;
    /** The "Updated model" marker of the newer (v2) chibi family. */
    badge?: string;
  };

  let {
    state: item,
    labels,
    onChangeState,
    onSetTransform,
    onSetDisplay,
    onSetShadow,
    onDelete,
    onMove,
    onSetAnimation,
    badge
  }: Props = $props();

  const uid = $props.id();
  let expand = $state(false);
  const animationOptions = $derived(
    item.animationList.map((name) => ({ value: name, label: name }))
  );
</script>

<div class="cv-card cv-card--outlined relative" data-chibi-item={item.id}>
  {#if item.status === "loading"}
    <div class="chibi-item-loading" aria-hidden="true">
      <span class="cv-circular-progress">
        <svg viewBox="22 22 44 44"
          ><circle cx="44" cy="44" r="20.2" fill="none" stroke-width="3.6"></circle></svg
        >
      </span>
    </div>
  {/if}
  <div class="flex items-stretch">
    <div class="flex items-center px-1">
      <Tooltip title={labels.show}>
        <Switch
          checked={item.on}
          ariaLabel={labels.show}
          disabled={item.status !== "loaded"}
          onchange={(checked) => onSetDisplay({ ...item, on: checked })}
        />
      </Tooltip>
    </div>
    <hr class="cv-divider cv-divider--vertical" />
    <div class="m-2 flex min-w-0 flex-1 flex-wrap items-center gap-2">
      <p class="cv-body1 w-full lg:w-auto">
        {item.id}. {item.spine}
        {#if badge}
          <span class="cv-chip cv-chip--small cv-chip--primary ml-1" data-updated-model>
            <span class="cv-chip__label">{badge}</span>
          </span>
        {/if}
      </p>
      <div class="min-w-48 flex-1">
        <Autocomplete
          value={item.selectedAnimation}
          options={animationOptions}
          label={labels.animation}
          size="small"
          fullWidth
          disabled={item.status !== "loaded"}
          noOptionsText={labels.noOptions}
          clearLabel={labels.clear}
          openLabel={labels.open}
          closeLabel={labels.close}
          onchange={(value) => onChangeState({ ...item, selectedAnimation: value })}
        />
      </div>
      <button
        type="button"
        class="cv-button cv-button--contained"
        disabled={!item.selectedAnimation}
        onclick={() => item.selectedAnimation && onSetAnimation(item.id, item.selectedAnimation)}
        >{labels.apply}</button
      >
      <hr class="cv-divider cv-divider--vertical self-stretch" />
      <div class="flex items-center">
        <Tooltip title={labels.moveUp}>
          <button
            type="button"
            class="cv-icon-button"
            aria-label={labels.moveUp}
            onclick={() => onMove(item.id, -1)}
          >
            <Icon icon="mdi:arrow-up" aria-hidden="true" />
          </button>
        </Tooltip>
        <Tooltip title={labels.moveDown}>
          <button
            type="button"
            class="cv-icon-button"
            aria-label={labels.moveDown}
            onclick={() => onMove(item.id, 1)}
          >
            <Icon icon="mdi:arrow-down" aria-hidden="true" />
          </button>
        </Tooltip>
        <Tooltip title={labels.delete}>
          <button
            type="button"
            class="cv-icon-button"
            aria-label={labels.delete}
            onclick={() => onDelete(item.id)}
          >
            <Icon icon="mdi:delete" aria-hidden="true" />
          </button>
        </Tooltip>
        <Tooltip title={labels.expand}>
          <button
            type="button"
            class="cv-icon-button"
            aria-label={labels.expand}
            aria-expanded={expand}
            aria-controls={`${uid}-more`}
            onclick={() => (expand = !expand)}
          >
            <Icon
              icon={expand ? "mdi:unfold-less-horizontal" : "mdi:unfold-more-horizontal"}
              aria-hidden="true"
            />
          </button>
        </Tooltip>
      </div>
    </div>
  </div>
  <Collapse open={expand} id={`${uid}-more`}>
    <hr class="cv-divider" />
    <div class="flex flex-wrap items-center gap-2 p-2">
      <Tooltip title={labels.flip}>
        <button
          type="button"
          class="cv-toggle-button cv-toggle-button--small"
          aria-label={labels.flip}
          aria-pressed={item.flip}
          onclick={() => onSetTransform({ ...item, flip: !item.flip })}
        >
          <Icon icon="mdi:flip-horizontal" aria-hidden="true" />
        </button>
      </Tooltip>
      <Tooltip title={labels.shadow}>
        <button
          type="button"
          class="cv-toggle-button cv-toggle-button--small"
          aria-label={labels.shadow}
          aria-pressed={item.shadow}
          onclick={() => onSetShadow({ ...item, shadow: !item.shadow })}
        >
          <Icon icon="mdi:circle-half-full" aria-hidden="true" />
        </button>
      </Tooltip>
      <hr class="cv-divider cv-divider--vertical self-stretch" />
      <label class="flex min-w-40 flex-1 items-center gap-4 pr-4">
        <Icon
          icon="mdi:rotate-right"
          class="cv-color-primary shrink-0 text-2xl"
          aria-hidden="true"
        />
        <input
          class="cv-slider w-full"
          type="range"
          min="-180"
          max="180"
          step="5"
          value={item.rotation}
          aria-label={labels.rotation}
          title={`${labels.rotation}: ${item.rotation}°`}
          oninput={(event) =>
            onSetTransform({ ...item, rotation: Number(event.currentTarget.value) })}
        />
      </label>
      <hr class="cv-divider cv-divider--vertical self-stretch" />
      <label class="flex min-w-40 flex-1 items-center gap-4 pr-4">
        <Icon
          icon="mdi:magnify-plus"
          class="cv-color-primary shrink-0 text-2xl"
          aria-hidden="true"
        />
        <input
          class="cv-slider w-full"
          type="range"
          min="0.1"
          max="3"
          step="0.05"
          value={item.scale}
          aria-label={labels.zoom}
          title={`${labels.zoom}: ${item.scale}`}
          oninput={(event) => onSetTransform({ ...item, scale: Number(event.currentTarget.value) })}
        />
      </label>
    </div>
  </Collapse>
</div>

<style>
  .chibi-item-loading {
    position: absolute;
    inset: 0;
    z-index: 2;
    display: flex;
    align-items: center;
    justify-content: center;
    background-color: rgba(255, 255, 255, 0.7);
  }

  :global(.dark) .chibi-item-loading {
    background-color: rgba(18, 18, 18, 0.7);
  }
</style>

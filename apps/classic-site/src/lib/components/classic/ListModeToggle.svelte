<script lang="ts">
  import { onMount } from "svelte";
  import { CLASSIC_LIST_MODES, listModeSetting } from "./list-mode.svelte.js";

  type Props = {
    labels: { caption: string; infinite: string; pages: string };
  };

  let { labels }: Props = $props();

  onMount(() => listModeSetting.load());
</script>

<div class="cv-toggle-button-group" role="group" aria-label={labels.caption}>
  {#each CLASSIC_LIST_MODES as mode (mode)}
    <button
      type="button"
      class="cv-toggle-button cv-toggle-button--primary"
      aria-pressed={listModeSetting.mode === mode}
      onclick={() => listModeSetting.set(mode)}
    >
      {labels[mode]}
    </button>
  {/each}
</div>

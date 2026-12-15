<script lang="ts">
  import Icon from "@iconify/svelte";
  import type { MysekaiTalkReaderView } from "#classic/story/mysekai-talk.js";
  import AudioPlayButton from "./AudioPlayButton.svelte";

  interface Props {
    talk: MysekaiTalkReaderView;
    labels: { play: string; stop: string; download: string };
  }

  let { talk, labels }: Props = $props();
</script>

{#if talk.fixture}
  <div class="cv-paper cv-elevation-1 mb-2 p-4" data-mysekai-fixture>
    <div class="flex items-center gap-2">
      {#if talk.fixture.href}
        <a href={talk.fixture.href}>
          <img
            class="size-8 rounded object-cover hover:opacity-80"
            src={talk.fixture.thumbnailUrl}
            alt={talk.fixture.name}
          />
        </a>
        <a class="cv-body2 cv-text-secondary hover:underline" href={talk.fixture.href}>
          {talk.fixture.name}
        </a>
      {:else}
        <img class="size-8 rounded object-cover" src={talk.fixture.thumbnailUrl} alt="" />
        <span class="cv-body2 cv-text-secondary">{talk.fixture.name}</span>
      {/if}
    </div>
  </div>
{/if}

<div data-mysekai-lines>
  {#each talk.lines as line, index (index)}
    <div class="cv-card my-3 py-3" data-row-kind="mysekai-talk">
      <div class="grid grid-cols-12 items-center gap-2">
        <div class="col-span-3 flex justify-center md:col-span-2 lg:col-span-1">
          {#if line.chibiUrl}
            <img class="block size-14 object-cover" src={line.chibiUrl} alt={line.name ?? ""} />
          {:else}
            <span class="cv-avatar size-14" aria-hidden="true">
              <Icon icon="mdi:account" width="32" height="32" />
            </span>
          {/if}
        </div>
        <div class="col-span-7 flex flex-col items-start gap-2 md:col-span-9 lg:col-span-10">
          {#if line.name}
            <span class="cv-chip"><span class="cv-chip__label">{line.name}</span></span>
          {/if}
          <p class="cv-body1">{line.text}</p>
        </div>
        {#if line.voiceUrls.length > 0}
          <div class="col-span-1">
            <AudioPlayButton urls={line.voiceUrls} {labels} />
          </div>
        {/if}
      </div>
    </div>
  {/each}
</div>

<script lang="ts">
  import Icon from "@iconify/svelte";
  import { Dialog } from "@platform/ui-classic";
  import AssetAudioPlayer from "./AssetAudioPlayer.svelte";
  import JsonTree from "./JsonTree.svelte";
  import {
    ASSET_TEXT_PREVIEW_MAX_BYTES,
    assetBaseName,
    assetFileKind
  } from "#classic/asset-files.js";

  type Labels = {
    openInNewTab: string;
    download: string;
    loading: string;
    noPreview: string;
    previewTooLarge: string;
    previewFailed: string;
    /** Audio files play in the music page's player. */
    player: {
      play: string;
      pause: string;
      mute: string;
      unmute: string;
      download: string;
      seek: string;
      volume: string;
      loadFailed: string;
    };
  };

  type Props = {
    open: boolean;
    /** Public URL of the file, from the asset helpers. */
    url: string;
    path: string;
    size: number | null;
    labels: Labels;
  };

  let { open = $bindable(false), url, path, size, labels }: Props = $props();

  const name = $derived(assetBaseName(path));
  const kind = $derived(assetFileKind(path));
  const tooLarge = $derived(size !== null && size > ASSET_TEXT_PREVIEW_MAX_BYTES);

  type TextState =
    | { status: "idle" }
    | { status: "loading" }
    | { status: "json"; value: unknown }
    | { status: "text"; value: string }
    | { status: "failed" };

  let textState = $state<TextState>({ status: "idle" });

  $effect(() => {
    if (!open || (kind !== "json" && kind !== "text") || tooLarge) {
      textState = { status: "idle" };
      return;
    }
    const controller = new AbortController();
    const requestedKind = kind;
    textState = { status: "loading" };
    fetch(url, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error(String(response.status));
        const body = await response.text();
        if (requestedKind === "json") {
          try {
            textState = { status: "json", value: JSON.parse(body) as unknown };
            return;
          } catch {
            // Not JSON after all: shown as text.
          }
        }
        textState = { status: "text", value: body };
      })
      .catch(() => {
        if (!controller.signal.aborted) textState = { status: "failed" };
      });
    return () => controller.abort();
  });
</script>

<Dialog bind:open ariaLabel={name} maxWidth="md" fullWidth content={false}>
  <h2 class="cv-dialog-title break-all">
    {name}
    <a
      class="cv-icon-button"
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={labels.openInNewTab}
      title={labels.openInNewTab}
    >
      <Icon icon="mdi:open-in-new" width="24" aria-hidden="true" />
    </a>
    <a
      class="cv-icon-button"
      href={url}
      download={name}
      aria-label={labels.download}
      title={labels.download}
    >
      <Icon icon="mdi:cloud-download" width="24" aria-hidden="true" />
    </a>
  </h2>
  <div class="cv-dialog-content">
    {#if kind === "image"}
      <img src={url} alt={name} class="mx-auto block h-auto max-w-full" />
    {:else if kind === "video"}
      <!-- svelte-ignore a11y_media_has_caption -->
      <video src={url} controls class="block w-full"></video>
    {:else if kind === "audio"}
      <!-- Without `ondownload` the player's download icon is a plain link to the file. -->
      <AssetAudioPlayer
        src={url}
        ondownload={() => {
          const link = document.createElement("a");
          link.href = url;
          link.download = name;
          link.click();
        }}
        labels={labels.player}
      />
    {:else if kind === "json" || kind === "text"}
      {#if tooLarge}
        <p class="cv-body2 cv-text-secondary">{labels.previewTooLarge}</p>
      {:else if textState.status === "loading" || textState.status === "idle"}
        <span class="cv-circular-progress" role="progressbar" aria-label={labels.loading}>
          <svg viewBox="22 22 44 44"
            ><circle cx="44" cy="44" r="20.2" fill="none" stroke-width="3.6"></circle></svg
          >
        </span>
      {:else if textState.status === "json"}
        <JsonTree value={textState.value} />
      {:else if textState.status === "text"}
        <pre class="cv-body2 overflow-auto whitespace-pre-wrap break-all">{textState.value}</pre>
      {:else}
        <p class="cv-body2 cv-text-secondary">{labels.previewFailed}</p>
      {/if}
    {:else}
      <p class="cv-body2 cv-text-secondary">{labels.noPreview}</p>
    {/if}
  </div>
</Dialog>

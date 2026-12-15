<script lang="ts">
  import "#classic/icons/routes/music.js";
  import Icon from "@iconify/svelte";
  import { Dialog } from "@platform/ui-classic";
  import CardPlaceholder from "#classic/components/classic/CardPlaceholder.svelte";
  import ClassicPage from "#classic/components/classic/ClassicPage.svelte";
  import CommentSection from "#classic/components/classic/CommentSection.svelte";
  import MusicDetailView from "#classic/components/music/MusicDetailView.svelte";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();

  const text = getClassicText();
  const t = $derived(text.t);
  // Raw music JSON, served in development builds only.
  let debugOpen = $state(false);
  const fallbackTitle = $derived(`${t("shared.nav.music")} ${data.musicId}`);
  // A preview fetcher gets the per-item title. The server renders the loading branch below, and
  // the last <title> rendered wins, so it goes through that ClassicPage (which appends the site
  // name again) rather than this page's own head.
  const previewDocumentTitle = $derived(
    data.seo ? data.seo.pageTitle.replace(/ \| Sekai Viewer$/, "") : undefined
  );
</script>

<!-- The link-preview tags come from the root layout. -->
<svelte:head>
  {#await data.musicPayload then payload}
    {#if !payload.music}<meta name="robots" content="noindex" />{/if}
  {:catch}
    <meta name="robots" content="noindex" />
  {/await}
</svelte:head>

{#await Promise.all([data.musicPayload, data.availability])}
  <ClassicPage title={fallbackTitle} documentTitle={previewDocumentTitle} maxWidth="md">
    <CardPlaceholder lines={["60%", "90%", "90%", "40%"]} />
  </ClassicPage>
{:then [payload, availability]}
  {#if payload.music}
    {#key `${data.region}:${data.musicId}`}
      <MusicDetailView
        music={payload.music}
        musicId={data.musicId}
        region={data.region}
        availableRegions={availability.regions}
        regionLimited={availability.regionLimited}
        extras={data.extras}
        classicFields={data.classicFields}
        unitProfiles={data.unitProfiles}
      />
    {/key}
    {#if payload.debugMusicJson}
      <div class="cv-container-content flex justify-end">
        <button
          type="button"
          class="cv-button cv-button--small"
          aria-haspopup="dialog"
          onclick={() => (debugOpen = true)}
        >
          <Icon icon="mdi:code-json" class="size-5" aria-hidden="true" />
          {t("debugJsonButton")}
        </button>
      </div>
      <Dialog
        bind:open={debugOpen}
        title={t("music.detail.debugJsonTitle")}
        maxWidth="lg"
        fullWidth
      >
        <pre class="cv-body2 max-h-[70vh] overflow-auto"><code>{payload.debugMusicJson}</code></pre>
        {#snippet actions()}
          <button type="button" class="cv-button" onclick={() => (debugOpen = false)}>
            {t("shared.action.close")}
          </button>
        {/snippet}
      </Dialog>
    {/if}
  {:else}
    <ClassicPage title={fallbackTitle} maxWidth="md">
      <div class="cv-alert cv-alert--error" role="alert">
        <div class="cv-alert__message">
          {payload.error ??
            (availability.regions.some((region) => region !== data.region)
              ? t("musicUnavailableInCurrentRegion")
              : t("failedToLoadMusicData"))}
        </div>
      </div>
    </ClassicPage>
  {/if}
{:catch}
  <ClassicPage title={fallbackTitle} maxWidth="md">
    <div class="cv-alert cv-alert--error" role="alert">
      <div class="cv-alert__message">{t("failedToLoadMusicData")}</div>
    </div>
  </ClassicPage>
{/await}

<CommentSection
  comments={data.comments}
  locale={text.locale}
  labels={{
    title: t("comment.title"),
    noComment: t("comment.noCommentYet"),
    report: t("comment.reportAbuse")
  }}
/>

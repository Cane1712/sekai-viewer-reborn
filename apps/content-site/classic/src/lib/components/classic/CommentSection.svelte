<!-- This site has no sign-in, so there is no compose button and the report button is disabled.
     The section stays out of the page while pending, without a thread, or when the source failed. -->
<script lang="ts">
  import Icon from "@iconify/svelte";
  import MarkdownContent from "#classic/components/home/MarkdownContent.svelte";
  import type { CommentListResult } from "#classic/server/strapi-comments.js";
  import DateTimeText from "./DateTimeText.svelte";
  import UserChip from "./UserChip.svelte";

  type Props = {
    comments: Promise<CommentListResult> | CommentListResult | null | undefined;
    labels: { title: string; noComment: string; report: string };
    locale?: string;
    id?: string;
  };

  let { comments, labels, locale, id = "comments" }: Props = $props();
</script>

{#snippet section(result: CommentListResult)}
  {#if result.status === "ready"}
    <section aria-labelledby={id}>
      <h2 class="cv-page-header flex items-center gap-1" {id}>
        {labels.title}
        <Icon icon="mdi:comment-text-multiple" class="size-6" aria-hidden="true" />
      </h2>
      <div class="cv-container-content max-w-[900px]">
        <div class="my-[2%]"></div>
        {#if result.comments.length > 0}
          <ul class="flex flex-col gap-2">
            {#each result.comments as comment (comment.id)}
              <li class="flex flex-col gap-2">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div class="flex flex-wrap items-center gap-2">
                    <UserChip name={comment.author} avatar={comment.avatar} />
                    <span class="cv-subtitle2"
                      ><DateTimeText value={comment.createdAt} {locale} /></span
                    >
                  </div>
                  <div class="cv-button-group">
                    <button
                      type="button"
                      class="cv-button cv-button--outlined"
                      disabled
                      aria-label={labels.report}
                      title={labels.report}
                    >
                      <Icon icon="mdi:alert-octagon" aria-hidden="true" />
                    </button>
                  </div>
                </div>
                <MarkdownContent blocks={comment.body} class="wrap-break-word" />
                <hr class="cv-divider" />
              </li>
            {/each}
          </ul>
        {:else}
          <p class="cv-body1">{labels.noComment}</p>
        {/if}
      </div>
    </section>
  {/if}
{/snippet}

{#if comments}
  {#await comments then result}
    {@render section(result)}
  {:catch}
    <!-- The loader never rejects; nothing to show if it did. -->
  {/await}
{/if}

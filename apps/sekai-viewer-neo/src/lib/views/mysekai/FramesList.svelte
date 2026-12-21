<script lang="ts">
  import Empty from "#lib/components/content/Empty.svelte";
  // Library › Photo frames: MySekai's photo frames (about a dozen) as a picture grid. A frame
  // opens the image viewer on it, stepping through every frame.
  import { mysekaiPhotoFramePath } from "@platform/sekai-domain";
  import { useText } from "#lib/i18n/context.js";
  import { openGallery } from "#lib/layers/controller.js";
  import type { GalleryViewItem } from "#lib/layers/gallery-state.js";
  import type { ExtraPageData } from "#lib/server/loaders/extra-library.js";
  import Thumb from "../library/Thumb.svelte";
  import { mysekaiAsset } from "./mysekai-labels.js";

  let { data }: { data: Extract<ExtraPageData, { cat: "frames" }> } = $props();
  const text = useText();

  const src = (bundle: string | null): string | null => mysekaiAsset(mysekaiPhotoFramePath(bundle));
  const viewable = $derived(
    data.page.items.flatMap((frame): GalleryViewItem[] => {
      const url = src(frame.assetBundleName);
      return url ? [{ key: String(frame.id), label: frame.name, sources: [url] }] : [];
    })
  );
  const open = (id: number): void =>
    openGallery({
      title: text().t("mysekai.cat.frames"),
      items: viewable,
      index: Math.max(
        0,
        viewable.findIndex((item) => item.key === String(id))
      )
    });
</script>

<div class="flex min-w-0 flex-col gap-3">
  <span class="self-end font-mono text-xs text-muted" role="status"
    >{text().f("mysekai.count", { count: data.page.total })}</span
  >
  {#if data.page.items.length === 0}
    <Empty>
      {text().t("content.empty")}
    </Empty>
  {:else}
    <ul class="grid grid-cols-[repeat(auto-fill,minmax(9rem,14rem))] gap-3" data-results>
      {#each data.page.items as frame (frame.id)}
        <li class="min-w-0">
          <button
            type="button"
            class="press group flex w-full flex-col gap-1 text-left disabled:pointer-events-none"
            disabled={!src(frame.assetBundleName)}
            onclick={() => open(frame.id)}
          >
            <Thumb
              src={src(frame.assetBundleName)}
              alt={frame.name}
              fit="contain"
              class="lanes aspect-4/3 w-full border border-line bg-surf group-hover:border-hi"
            />
            <span class="line-clamp-2 text-xs font-bold group-hover:text-hi">{frame.name}</span>
            {#if frame.description}
              <span class="line-clamp-2 text-[11px] text-muted">{frame.description}</span>
            {/if}
          </button>
        </li>
      {/each}
    </ul>
  {/if}
</div>

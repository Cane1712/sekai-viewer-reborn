<!-- A title drawn as the game shows it, from the title preview endpoint once the image scrolls
     into view; the reward item icon stands in when it cannot load. -->
<script lang="ts" module>
  import type { TitlePreview } from "#content/lib/domain/title-preview.js";

  // One request per title and level, shared by every image that shows it. It only
  // de-duplicates fetches and never drives rendering, so it need not be reactive.
  // eslint-disable-next-line svelte/prefer-svelte-reactivity
  const requests = new Map<string, Promise<TitlePreview>>();
</script>

<script lang="ts">
  import { resolve } from "$app/paths";
  import ComposedHonorDegree from "#classic/components/honor/ComposedHonorDegree.svelte";
  import RewardItem from "#content/lib/components/shared/RewardItem.svelte";
  import TitlePreviewDialog from "#content/lib/components/shared/TitlePreviewDialog.svelte";
  import type { MissionResourceBoxDetail } from "#content/lib/domain/mission.js";
  import type { SupportedRegion } from "#content/lib/domain/regions.js";
  import { titlePreviewKindOf } from "#content/lib/domain/title-preview.js";
  import { createHonorDegreeAssetResolver } from "#content/lib/honor-degree.js";

  type Props = {
    detail: Pick<
      MissionResourceBoxDetail,
      "resourceType" | "resourceId" | "resourceAssetbundleName"
    > &
      Partial<Pick<MissionResourceBoxDetail, "resourceLevel" | "resourceRarity">>;
    region: SupportedRegion;
    /** The title's name: the accessible label and the fallback text. */
    label: string;
    /** CSS width of the image (160px by default). */
    width?: string;
  };

  let { detail, region, label, width = "160px" }: Props = $props();

  const kind = $derived(titlePreviewKindOf(detail.resourceType));
  const level = $derived(detail.resourceLevel ?? null);
  const resolveAsset = $derived(createHonorDegreeAssetResolver(region));

  let loaded = $state<
    { status: "idle" | "loading" | "error" } | { status: "ready"; preview: TitlePreview }
  >({ status: "idle" });

  const load = async (): Promise<void> => {
    if (!kind || detail.resourceId === null) {
      loaded = { status: "error" };
      return;
    }
    const path = resolve("/honors/[region]/preview/[kind]/[id]", {
      region,
      kind,
      id: String(detail.resourceId)
    });
    const url = level !== null && level > 0 ? `${path}?level=${level}` : path;
    loaded = { status: "loading" };
    let request = requests.get(url);
    if (!request) {
      request = fetch(url).then(async (response) => {
        if (!response.ok) throw new Error("Title preview request failed.");
        return (await response.json()) as TitlePreview;
      });
      requests.set(url, request);
      request.catch(() => requests.delete(url));
    }
    try {
      loaded = { status: "ready", preview: await request };
    } catch {
      loaded = { status: "error" };
    }
  };

  function observe(node: HTMLElement) {
    if (typeof IntersectionObserver === "undefined") {
      void load();
      return {};
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        observer.disconnect();
        void load();
      }
    });
    observer.observe(node);
    return { destroy: () => observer.disconnect() };
  }

  let dialog: TitlePreviewDialog | null = $state(null);
</script>

{#if loaded.status === "error" || !kind || detail.resourceId === null}
  <RewardItem {detail} {region} {label} quantityLabel={null} size="lg" />
{:else}
  <button
    type="button"
    class="block cursor-pointer border-0 bg-transparent p-0 text-inherit"
    style:width
    title={label}
    aria-label={label}
    aria-haspopup="dialog"
    onclick={() => dialog?.show()}
  >
    <span use:observe class="block w-full">
      {#if loaded.status === "ready"}
        <svelte:boundary>
          <ComposedHonorDegree
            honor={loaded.preview.degree}
            {region}
            {resolveAsset}
            slot="main"
            size="S"
            label={loaded.preview.name ?? label}
            decorative
            class="block h-auto! w-full!"
          />
          {#snippet failed()}
            <span class="cv-body2">{label}</span>
          {/snippet}
        </svelte:boundary>
      {:else}
        <span
          class="cv-skeleton cv-skeleton--rectangular block w-full"
          style:aspect-ratio="380 / 80"
        ></span>
      {/if}
    </span>
  </button>
  <TitlePreviewDialog
    bind:this={dialog}
    {region}
    {kind}
    id={detail.resourceId}
    {level}
    fallbackName={label}
  />
{/if}

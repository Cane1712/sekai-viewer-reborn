<script lang="ts">
  import {
    getCardCutoutAssetURL,
    getCardCutoutTrimmedAssetURL,
    getCardFullAssetURL,
    getCardGachaAssetURL,
    getCardSmallAssetURL,
    getCardThumbnailAssetURL
  } from "#lib/assets/index.js";
  import type { CardDetail } from "#lib/domain/card-detail.js";
  import { GALLERY_FORMAT_OPTIONS } from "#lib/domain/detail-gallery.js";
  import {
    GalleryDialog,
    type GalleryDialogItem,
    type GalleryDialogLabels
  } from "@platform/ui-shell";
  import { untrack } from "svelte";

  type GalleryAssetKind = "thumbnail" | "small" | "full" | "cutout" | "cutoutTrimmed" | "gacha";
  type ProbeStatus = "idle" | "loading" | "complete";

  export type CardGalleryAssetLabels = Record<GalleryAssetKind, string>;

  type GalleryAsset = GalleryDialogItem & { kind: GalleryAssetKind };

  /**
   * The card's artwork in the shared gallery dialog. Every kind of art exists per card
   * only sometimes, so the gallery asks the server first (a HEAD request per image) and
   * lists only what it has.
   */
  let {
    card,
    open = $bindable(false),
    title,
    loadingLabel,
    normalLabel,
    trainedLabel,
    labels,
    assetLabels
  }: {
    card: CardDetail;
    open?: boolean;
    /** Shown above the card name, e.g. "Card Gallery". */
    title: string;
    loadingLabel: string;
    normalLabel: string;
    trainedLabel: string;
    labels: GalleryDialogLabels;
    assetLabels: CardGalleryAssetLabels;
  } = $props();

  let probeStatus = $state<ProbeStatus>("idle");
  let probeSignature = $state("");
  let headStatusByAsset = $state<Record<string, boolean>>({});
  let probeGeneration = $state(0);

  const isTrainableCard = (): boolean =>
    card.rarityType === "rarity_3" || card.rarityType === "rarity_4";
  const isTrainedOnlyCard = (): boolean =>
    card.initialSpecialTrainingStatus === "done" && isTrainableCard();

  const urlBuilders: Record<GalleryAssetKind, (bundle: string, trained: boolean) => string> = {
    thumbnail: (bundle, trained) => getCardThumbnailAssetURL(bundle, trained, "jp"),
    small: (bundle, trained) => getCardSmallAssetURL(bundle, trained, "jp"),
    full: (bundle, trained) => getCardFullAssetURL(bundle, trained, "jp"),
    cutout: (bundle, trained) => getCardCutoutAssetURL(bundle, trained, "jp"),
    cutoutTrimmed: (bundle, trained) => getCardCutoutTrimmedAssetURL(bundle, trained, "jp"),
    gacha: (bundle, trained) => getCardGachaAssetURL(bundle, trained, "jp")
  };
  const kinds: GalleryAssetKind[] = [
    "thumbnail",
    "small",
    "full",
    "cutout",
    "cutoutTrimmed",
    "gacha"
  ];

  const galleryAssets = $derived.by<GalleryAsset[]>(() => {
    const assetBundleName = card.assetBundleName;
    if (!assetBundleName) {
      return [];
    }

    const variants = isTrainedOnlyCard()
      ? [{ trained: true, stateLabel: trainedLabel }]
      : isTrainableCard()
        ? [
            { trained: false, stateLabel: normalLabel },
            { trained: true, stateLabel: trainedLabel }
          ]
        : [{ trained: false, stateLabel: normalLabel }];

    return kinds.flatMap((kind) =>
      variants.map(({ trained, stateLabel }) => ({
        kind,
        key: `${kind}-${trained ? "trained" : "normal"}`,
        label: assetLabels[kind],
        detail: stateLabel,
        src: urlBuilders[kind](assetBundleName, trained),
        alt: `${card.title} — ${assetLabels[kind]} — ${stateLabel}`
      }))
    );
  });
  const galleryAssetSignature = $derived(
    `${card.id}|${galleryAssets.map((asset) => `${asset.key}:${asset.src}`).join("|")}`
  );
  const isCurrentProbeComplete = $derived(
    open && probeStatus === "complete" && probeSignature === galleryAssetSignature
  );
  const availableAssets = $derived(
    isCurrentProbeComplete
      ? galleryAssets.filter((asset) => headStatusByAsset[asset.key] === true)
      : []
  );

  $effect(() => {
    const assets = galleryAssets;
    const signature = galleryAssetSignature;

    if (!open || assets.length === 0) {
      probeStatus = "idle";
      probeSignature = "";
      headStatusByAsset = {};
      return;
    }

    const controller = new AbortController();
    const generation = untrack(() => probeGeneration) + 1;
    probeGeneration = generation;

    probeStatus = "loading";
    probeSignature = "";
    headStatusByAsset = {};

    void Promise.all(
      assets.map(async (asset) => {
        try {
          const response = await fetch(asset.src, { method: "HEAD", signal: controller.signal });
          return { key: asset.key, available: response.ok };
        } catch {
          return { key: asset.key, available: false };
        }
      })
    ).then((results) => {
      if (controller.signal.aborted || generation !== probeGeneration) {
        return;
      }

      headStatusByAsset = Object.fromEntries(results.map(({ key, available }) => [key, available]));
      probeSignature = signature;
      probeStatus = "complete";
    });

    return () => {
      controller.abort();
      if (probeGeneration === generation) {
        probeGeneration += 1;
      }
    };
  });
</script>

<GalleryDialog
  bind:open
  title={card.title}
  eyebrow={title}
  items={availableAssets}
  loading={galleryAssets.length > 0 && !isCurrentProbeComplete}
  formatOptions={GALLERY_FORMAT_OPTIONS}
  labels={{ ...labels, loading: loadingLabel }}
/>

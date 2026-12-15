<!-- Several chibi models on one stage. Both chibi pages render it: the list page with an empty
     stage (or `?model=`), a model's page with that model already on it. -->
<script lang="ts">
  import Icon from "@iconify/svelte";
  import { Autocomplete, Dialog, getSnackbars, Select } from "@platform/ui-classic";
  import { onMount } from "svelte";
  import {
    pickDefaultChibiAnimation,
    type ChibiCatalog
  } from "#media-lab/lib/chibi/chibi-catalog.js";
  import { resolveChibiModelDescriptor } from "#media-lab/lib/chibi/chibi-model.js";
  import ChibiCaptureSetting, { type ChibiRecordRequest } from "./ChibiCaptureSetting.svelte";
  import ChibiListItem, { type ChibiSpineState } from "./ChibiListItem.svelte";
  import CircularProgress from "#classic/components/classic/CircularProgress.svelte";
  import {
    chibiModelGroups,
    chibiModelOptionLabel,
    chibiModelsInGroup
  } from "#classic/chibi/chibi-model-groups.js";
  import {
    ChibiAssetLoadError,
    createChibiModelLoader,
    loadModelForScene,
    ownScene,
    type ChibiScene,
    type ChibiSpineModel
  } from "#classic/chibi/chibi-player.js";
  import { supportedChibiRecordTypes } from "#classic/chibi/chibi-scene.js";
  import { createChibiRuntimeFacade } from "#classic/chibi/chibi-spine-runtime.js";
  import {
    chibiImageExtension,
    recordChibiImages,
    supportedChibiImageFormats,
    type ChibiImageFormat
  } from "#classic/chibi/image-recording.js";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import { saveAs } from "#classic/live2d/l2d-view.js";

  type Props = {
    /** Streamed: a promise during the first render. */
    catalog: unknown;
    /** The story asset base the model files are read from. */
    assetBase: string;
    initialModels?: readonly string[];
  };

  let { catalog: catalogSource, assetBase, initialModels = [] }: Props = $props();

  const text = getClassicText();
  const t = $derived(text.t);
  const tf = $derived(text.tf);
  const snackbars = getSnackbars();

  let catalog = $state<ChibiCatalog | null>(null);
  $effect(() => {
    let current = true;
    void Promise.resolve(catalogSource as ChibiCatalog | PromiseLike<ChibiCatalog>).then(
      (next) => {
        if (current) catalog = next;
      },
      () => {
        if (current) catalog = { status: "error" };
      }
    );
    return () => {
      current = false;
    };
  });
  const ready = $derived(catalog?.status === "ready" ? catalog : null);

  // A group select before the model picker; "all" keeps the full list.
  let modelGroup = $state("all");
  const groupOptions = $derived(
    ready
      ? chibiModelGroups(ready.models, ready.characters).map((group) => ({
          value: group.value,
          label: `${
            group.value === "all"
              ? t("chibi.catalog.allModels")
              : group.value === "others"
                ? t("chibi.catalog.section.others")
                : (group.name ?? group.value)
          } (${group.count})`
        }))
      : [{ value: "all", label: t("chibi.catalog.allModels") }]
  );
  // The newer (v2) chibi family is marked "Updated model".
  const updatedModels = $derived(
    new Set(ready ? ready.models.filter((m) => m.family === "v2").map((m) => m.modelName) : [])
  );
  const characterNameByModel = $derived(
    new Map(
      ready
        ? ready.models.map((model) => [
            model.modelName,
            model.characterId === null
              ? null
              : (ready.characters.find(({ id }) => id === model.characterId)?.name ?? null)
          ])
        : []
    )
  );
  const spineOptions = $derived(
    ready
      ? [...new Set(chibiModelsInGroup(ready.models, modelGroup).map((m) => m.modelName))].map(
          (name) => ({
            value: name,
            label: chibiModelOptionLabel(
              name,
              characterNameByModel.get(name) ?? null,
              updatedModels.has(name) ? t("chibi.catalog.updatedModel") : null
            )
          })
        )
      : []
  );
  let selectedSpine = $state<string | null>(null);

  let spineList = $state<ChibiSpineState[]>([]);
  // Bookkeeping for the scene; the template reads `spineList`, never these maps.
  // eslint-disable-next-line svelte/prefer-svelte-reactivity
  const models = new Map<number, ChibiSpineModel>();
  // eslint-disable-next-line svelte/prefer-svelte-reactivity
  const loads = new Map<number, AbortController>();
  let stageHost = $state<HTMLDivElement | null>(null);
  const runtime = createChibiRuntimeFacade();
  const loadModel = createChibiModelLoader(runtime);

  let isCapture = $state(false);
  let captureMessage = $state("");
  let recordTypes = $state<{ type: string; mimeType: string }[]>([]);
  /** The recording in progress; leaving the page aborts it. */
  let recording: AbortController | null = null;

  const sceneOwner = ownScene<ChibiScene>(() =>
    runtime.loadSpine().then((spine) => {
      if (!stageHost) throw new Error("Chibi stage is unavailable");
      const scene = spine.createScene(stageHost);
      scene.resize(stageHost.clientWidth, stageHost.clientHeight);
      return scene;
    })
  );

  const updateChibiList = (list: readonly ChibiSpineState[]): void => {
    sceneOwner.current?.setModels(
      list.flatMap((entry) => {
        const model = models.get(entry.id);
        return entry.status === "loaded" && model ? [{ id: entry.id, model }] : [];
      })
    );
  };

  const patch = (id: number, change: Partial<ChibiSpineState>): void => {
    spineList = spineList.map((entry) => (entry.id === id ? { ...entry, ...change } : entry));
  };

  const addToScene = (spineName: string): void => {
    const resolved = resolveChibiModelDescriptor(spineName, assetBase);
    if (resolved.status !== "ok") return;
    const id = spineList.reduce((max, entry) => Math.max(max, entry.id), 0) + 1;
    spineList = [
      ...spineList,
      {
        id,
        spine: spineName,
        selectedAnimation: null,
        animationList: [],
        status: "loading",
        on: true,
        flip: false,
        scale: 1,
        rotation: 0,
        shadow: true
      }
    ];
    const controller = new AbortController();
    loads.set(id, controller);
    void loadModelForScene(
      sceneOwner.get(),
      (signal) => loadModel(resolved.descriptor, signal),
      controller.signal
    ).then(
      ({ scene: activeScene, model }) => {
        loads.delete(id);
        if (!spineList.some((entry) => entry.id === id)) {
          model.destroy();
          return;
        }
        models.set(id, model);
        const animationList = [...model.animationNames];
        const defaultAnimation = pickDefaultChibiAnimation(animationList) || null;
        patch(id, { status: "loaded", animationList, selectedAnimation: defaultAnimation });
        updateChibiList(spineList);
        if (defaultAnimation) activeScene.setAnimation(id, defaultAnimation);
      },
      (error: unknown) => {
        loads.delete(id);
        if (controller.signal.aborted) return;
        console.warn("Chibi model failed to load", error);
        spineList = spineList.filter((entry) => entry.id !== id);
        // Some catalogue names have no atlas on the asset host.
        const hasNoAtlas =
          error instanceof ChibiAssetLoadError && error.asset === "atlas" && error.status === 404;
        snackbars.enqueue(
          hasNoAtlas
            ? `${spineName}: ${t("chibi.viewer.unavailable.title")}`
            : tf("chibi.classic.loadFailed", { name: spineName }),
          { variant: hasNoAtlas ? "info" : "error" }
        );
      }
    );
  };

  const handleDelete = (id: number): void => {
    loads.get(id)?.abort();
    loads.delete(id);
    spineList = spineList.filter((entry) => entry.id !== id);
    updateChibiList(spineList);
    models.get(id)?.destroy();
    models.delete(id);
  };

  const handleMove = (id: number, offset: number): void => {
    const index = spineList.findIndex((entry) => entry.id === id);
    if (index < 0) return;
    let next = index + offset;
    if (next < 0) next += spineList.length;
    if (next >= spineList.length) next -= spineList.length;
    const list = [...spineList];
    const [moved] = list.splice(index, 1);
    if (!moved) return;
    list.splice(next, 0, moved);
    spineList = list;
    updateChibiList(list);
  };

  const handleChangeState = (state: ChibiSpineState): void => patch(state.id, state);

  const handleSetTransform = (state: ChibiSpineState): void => {
    patch(state.id, state);
    sceneOwner.current?.setTransform(state.id, {
      scale: state.scale,
      flip: state.flip,
      rotation: state.rotation
    });
  };

  const handleSetDisplay = (state: ChibiSpineState): void => {
    patch(state.id, state);
    sceneOwner.current?.setVisible(state.id, state.on);
  };

  const handleSetShadow = (state: ChibiSpineState): void => {
    patch(state.id, state);
    sceneOwner.current?.setShadow(state.id, state.shadow);
  };

  const timestamp = (): string => {
    const now = new Date();
    const pad = (value: number): string => String(value).padStart(2, "0");
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}-${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;
  };

  const handleScreenshot = async (): Promise<void> => {
    const scene = sceneOwner.current;
    if (!scene) return;
    captureMessage = t("chibi.classic.progress.save_screenshot");
    isCapture = true;
    try {
      const blob = await scene.screenshot();
      if (blob) saveAs(blob, `SekaiBestChibi-${timestamp()}.png`);
    } finally {
      isCapture = false;
      captureMessage = "";
    }
  };

  const handleRecord = async (request: ChibiRecordRequest): Promise<void> => {
    const scene = sceneOwner.current;
    if (!scene) return;
    captureMessage = t("chibi.classic.progress.get_ready");
    isCapture = true;
    const controller = new AbortController();
    recording = controller;
    try {
      if (request.type === "webp" || request.type === "gif" || request.type === "png") {
        const format: ChibiImageFormat = request.type;
        const blob = await recordChibiImages(scene, format, {
          fps: request.fps,
          dimension: request.dimension,
          length: request.length,
          signal: controller.signal,
          onProgress: (done, total) => {
            captureMessage = `${t("chibi.classic.progress.generate_frame")} ${done}/${total}`;
          }
        });
        saveAs(blob, `SekaiBestChibi-${timestamp()}.${chibiImageExtension(format)}`);
        return;
      }
      const blob = await scene.record({
        fps: request.fps,
        dimension: request.dimension,
        length: request.length,
        mimeType: request.mimeType,
        signal: controller.signal,
        onProgress: (elapsed, total) => {
          captureMessage = tf("chibi.classic.progress.recording", {
            elapsed: elapsed.toFixed(1),
            total: total.toFixed(1)
          });
        }
      });
      saveAs(blob, `SekaiBestChibi-${timestamp()}.${request.type}`);
    } catch (error) {
      if (controller.signal.aborted) return;
      console.warn("Chibi recording failed", error);
      snackbars.enqueue(t("chibi.classic.recordFailed"), { variant: "error" });
    } finally {
      if (recording === controller) recording = null;
      isCapture = false;
      captureMessage = "";
    }
  };

  onMount(() => {
    const images = supportedChibiImageFormats();
    const video = supportedChibiRecordTypes();
    recordTypes = [
      ...images
        .filter((type) => type !== "png")
        .map((type) => ({ type, mimeType: type === "gif" ? "image/gif" : "image/webp" })),
      ...video,
      ...(images.includes("png") ? [{ type: "png", mimeType: "application/zip" }] : [])
    ];
    // The stage follows the window's aspect ratio.
    const resize = (): void => {
      if (!stageHost) return;
      const width = stageHost.clientWidth;
      const height = Math.round(width * (window.innerHeight / Math.max(1, window.innerWidth)));
      stageHost.style.height = `${height}px`;
      sceneOwner.current?.resize(width, height);
    };
    resize();
    window.addEventListener("resize", resize);
    for (const name of initialModels) addToScene(name);
    return () => {
      window.removeEventListener("resize", resize);
      recording?.abort();
      for (const controller of loads.values()) controller.abort();
      sceneOwner.destroy();
      for (const model of models.values()) model.destroy();
      models.clear();
    };
  });

  const itemLabels = $derived({
    show: t("chibi.classic.show"),
    animation: t("chibi.classic.select.animation"),
    apply: t("chibi.classic.apply"),
    moveUp: t("chibi.classic.tooltip.moveup"),
    moveDown: t("chibi.classic.tooltip.movedown"),
    delete: t("chibi.classic.delete"),
    expand: t("chibi.classic.tooltip.expand"),
    flip: t("chibi.classic.tooltip.flip"),
    shadow: t("chibi.classic.tooltip.shadow"),
    rotation: t("chibi.classic.select.rotation"),
    zoom: t("chibi.classic.select.zoom"),
    noOptions: t("chibi.classic.noOptions"),
    clear: t("shared.action.clear"),
    open: t("chibi.classic.open"),
    close: t("shared.action.close")
  });

  const captureLabels = $derived({
    shot: t("chibi.classic.shot"),
    record: t("chibi.classic.record"),
    recordSettings: t("chibi.classic.record_settings"),
    recordUnsupported: t("chibi.classic.record_unsupported"),
    length: t("chibi.classic.input.length"),
    sec: t("chibi.classic.input.sec"),
    fps: t("chibi.classic.input.fps"),
    dimension: t("chibi.classic.input.dimension"),
    recordingType: t("chibi.classic.input.recording_type"),
    fileTypes: {
      webp: t("chibi.classic.filetype.webp"),
      gif: t("chibi.classic.filetype.gif"),
      webm: t("chibi.classic.filetype.webm"),
      mp4: t("chibi.classic.filetype.mp4"),
      png: t("chibi.classic.filetype.png_sequence")
    }
  });
</script>

<Dialog open={isCapture} disableBackdropClose ariaLabel={captureMessage}>
  <div class="flex flex-col items-center gap-4 p-2" data-chibi-capture-progress>
    <CircularProgress />
    <p class="cv-dialog-content-text" role="status">{captureMessage}</p>
  </div>
</Dialog>

<div class="cv-alert cv-alert--warning my-2" role="status">
  <span class="cv-alert__icon"><Icon icon="mdi:alert-outline" aria-hidden="true" /></span>
  <div class="cv-alert__message">{t("chibi.classic.betaIndicator")}</div>
</div>
{#if catalog && catalog.status !== "ready"}
  <div class="cv-alert cv-alert--error my-2" role="alert">
    <span class="cv-alert__icon"><Icon icon="mdi:alert-circle-outline" aria-hidden="true" /></span>
    <div class="cv-alert__message">{t("chibi.classic.catalogError")}</div>
  </div>
{/if}

<div class="flex flex-wrap items-center gap-2" data-chibi-picker>
  <div class="w-full sm:w-[calc(50%-4px)] lg:w-[calc(25%-4px)] xl:w-[calc(16.667%-4px)]">
    <Select
      bind:value={modelGroup}
      options={groupOptions}
      label={t("chibi.catalog.sectionNavigation")}
      size="small"
      fullWidth
      disabled={!ready}
      onchange={() => {
        if (selectedSpine && !spineOptions.some((option) => option.value === selectedSpine)) {
          selectedSpine = null;
        }
      }}
    />
  </div>
  <div class="w-full sm:w-[calc(50%-4px)] lg:w-[calc(41.667%-4px)] xl:w-[calc(33.333%-4px)]">
    <Autocomplete
      bind:value={selectedSpine}
      options={spineOptions}
      label={t("chibi.classic.model")}
      size="small"
      fullWidth
      disabled={!ready}
      noOptionsText={t("chibi.classic.noOptions")}
      clearLabel={t("shared.action.clear")}
      openLabel={t("chibi.classic.open")}
      closeLabel={t("shared.action.close")}
    />
  </div>
  <div class="flex grow sm:grow-0">
    <button
      type="button"
      class="cv-button cv-button--contained grow"
      disabled={!selectedSpine}
      onclick={() => selectedSpine && addToScene(selectedSpine)}
      >{t("chibi.classic.add_to_scene")}</button
    >
  </div>
  {#if catalog === null}
    <CircularProgress size={24} />
  {/if}
</div>

{#if spineList.length > 0}
  <ChibiCaptureSetting
    labels={captureLabels}
    spineListLength={spineList.filter((entry) => entry.on).length}
    {recordTypes}
    onScreenshot={handleScreenshot}
    onRecord={handleRecord}
  />
  <hr class="cv-divider my-2" />
{/if}

<div class="flex flex-col gap-2">
  {#each spineList as spine (spine.id)}
    <ChibiListItem
      state={spine}
      labels={itemLabels}
      onChangeState={handleChangeState}
      onSetDisplay={handleSetDisplay}
      onSetTransform={handleSetTransform}
      onSetShadow={handleSetShadow}
      onDelete={handleDelete}
      onMove={handleMove}
      onSetAnimation={(id, animation) => sceneOwner.current?.setAnimation(id, animation)}
      badge={updatedModels.has(spine.spine) ? t("chibi.catalog.updatedModel") : undefined}
    />
  {/each}
</div>

<div
  bind:this={stageHost}
  class="chibi-stage mt-2"
  role="img"
  aria-label={t("chibi.classic.stage")}
  data-chibi-stage
></div>

<style>
  .chibi-stage {
    position: relative;
    width: 100%;
    min-height: 200px;
    border: 1px solid #cccccc;
    overflow: hidden;
    touch-action: none;
  }

  .chibi-stage :global(canvas) {
    display: block;
    width: 100%;
    height: 100%;
  }
</style>

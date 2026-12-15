<!-- Building, exporting and importing the graph belongs to the story reader, not this page. -->
<script lang="ts">
  import { Dialog, Select, Switch } from "@platform/ui-classic";
  import ClassicSlider from "#classic/components/classic/ClassicSlider.svelte";
  import { EMBEDDING_MODELS, type LlmSettings } from "#classic/settings/llm-settings.js";

  type Props = {
    open: boolean;
    t: (key: string) => string;
    settings: LlmSettings;
    onchange: (patch: Partial<LlmSettings>) => void;
  };

  let { open = $bindable(false), t, settings, onchange }: Props = $props();
</script>

<Dialog bind:open title={t("settings.graphRag.title")} maxWidth="sm" fullWidth dividers>
  <div class="flex flex-col gap-6">
    <div class="cv-paper cv-paper--outlined p-4">
      <Switch
        label={t("settings.graphRag.enable")}
        checked={settings.enableGraphRAG}
        onchange={(checked) => onchange({ enableGraphRAG: checked })}
      />
      <p class="cv-body2 cv-text-secondary m-0">{t("settings.graphRag.enableDescription")}</p>
    </div>
    {#if settings.enableGraphRAG}
      <div>
        <span id="graph-rag-events" class="cv-form-label"
          >{t("settings.graphRag.eventsPerCharacter")}: {settings.graphRAGEventsPerCharacter}</span
        >
        <ClassicSlider
          value={settings.graphRAGEventsPerCharacter}
          min={5}
          max={20}
          step={1}
          ariaLabelledby="graph-rag-events"
          onchange={(value) => onchange({ graphRAGEventsPerCharacter: value })}
        />
        <span class="cv-caption cv-text-secondary"
          >{t("settings.graphRag.eventsPerCharacterDescription")}</span
        >
      </div>
      <div>
        <span id="graph-rag-relations" class="cv-form-label"
          >{t("settings.graphRag.directRelations")}: {settings.graphRAGMaxDirectCharacterRelations}</span
        >
        <ClassicSlider
          value={settings.graphRAGMaxDirectCharacterRelations}
          min={0}
          max={20}
          step={1}
          ariaLabelledby="graph-rag-relations"
          onchange={(value) => onchange({ graphRAGMaxDirectCharacterRelations: value })}
        />
        <span class="cv-caption cv-text-secondary"
          >{t("settings.graphRag.directRelationsDescription")}</span
        >
      </div>
      <div>
        <span id="graph-rag-similarity" class="cv-form-label"
          >{t("settings.graphRag.similarityThreshold")}: {settings.graphRAGSimilarityThreshold.toFixed(
            2
          )}</span
        >
        <ClassicSlider
          value={settings.graphRAGSimilarityThreshold}
          min={0.7}
          max={0.95}
          step={0.05}
          ariaLabelledby="graph-rag-similarity"
          onchange={(value) => onchange({ graphRAGSimilarityThreshold: value })}
        />
        <span class="cv-caption cv-text-secondary"
          >{t("settings.graphRag.similarityThresholdDescription")}</span
        >
      </div>
      <hr class="cv-divider" />
      <div>
        <Switch
          label={t("settings.graphRag.includeFutureContext")}
          checked={settings.graphRAGIncludeFutureContext}
          onchange={(checked) => onchange({ graphRAGIncludeFutureContext: checked })}
        />
        <p class="cv-caption cv-text-secondary m-0">
          {t("settings.graphRag.includeFutureContextDescription")}
        </p>
      </div>
      <hr class="cv-divider" />
      <div class="flex flex-col gap-2">
        <span class="cv-subtitle2 cv-bold">{t("settings.graphRag.embeddingModel")}</span>
        <span class="cv-caption cv-text-secondary"
          >{t("settings.graphRag.embeddingModelDescription")}</span
        >
        <Select
          size="small"
          fullWidth
          label={t("settings.graphRag.model")}
          value={settings.graphRAGEmbeddingModel}
          options={EMBEDDING_MODELS.map((model) => ({ value: model.id, label: model.name }))}
          onchange={(value) => onchange({ graphRAGEmbeddingModel: value })}
        />
      </div>
    {/if}
  </div>
  {#snippet actions()}
    <button type="button" class="cv-button" onclick={() => (open = false)}
      >{t("shared.action.close")}</button
    >
  {/snippet}
</Dialog>

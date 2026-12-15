<!-- A placeholder, as in the original viewer: the Event Analyzer has not been built yet. -->
<script lang="ts">
  import ClassicPage from "#classic/components/classic/ClassicPage.svelte";
  import { getClassicText } from "#classic/i18n/text.svelte.js";

  const text = getClassicText();
  const t = $derived(text.t);
</script>

<ClassicPage title={t("shared.nav.eventAnalyzer")}>
  <div class="cv-alert cv-alert--info" role="note">
    <div class="cv-alert__message">{t("eventAnalyzer.notAvailable")}</div>
  </div>
  <div class="flex flex-wrap items-center gap-2">
    <fieldset class="cv-form-control">
      <legend class="cv-form-label">{t("eventAnalyzer.mode")}</legend>
    </fieldset>
  </div>
</ClassicPage>

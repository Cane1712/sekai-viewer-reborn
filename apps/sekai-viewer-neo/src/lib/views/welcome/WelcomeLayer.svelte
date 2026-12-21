<script lang="ts">
  // The first visit's welcome sheet (DESIGN.md › Settings): a line on what the site is, then
  // questions, one at a time, each saved at once: the interface language, the servers the
  // visitor plays (My servers), their oshi (and whether the theme takes the oshi's color) and
  // reminders (left out where notifications are blocked or unsupported). Skip or × leaves the
  // rest as it is; My servers already holds the server in use.
  import SheetBody from "#lib/components/content/SheetBody.svelte";
  import Button from "#lib/components/content/Button.svelte";
  import CharacterList from "#lib/components/content/CharacterList.svelte";
  import Chip from "#lib/components/content/Chip.svelte";
  import RowList from "#lib/components/content/RowList.svelte";
  import Segmented from "#lib/components/Segmented.svelte";
  import Switch from "#lib/components/Switch.svelte";
  import { supportedUiLocales, uiLocaleNameByCode } from "#lib/i18n/config.js";
  import { useText } from "#lib/i18n/context.js";
  import { switchUiLocale, uiLocaleState } from "#lib/i18n/ui-locale.svelte.js";
  import { closeTopLayer } from "#lib/layers/controller.js";
  import { local } from "#lib/local/local-store.svelte.js";
  import { playedRegionsFor, regions } from "#lib/prefs/prefs.js";
  import { prefs } from "#lib/prefs/prefs.svelte.js";
  import { setRegion, togglePlayed } from "#lib/prefs/region.js";
  import NotifyGate from "#lib/reminders/NotifyGate.svelte";
  import ReminderSwitches from "#lib/reminders/ReminderSwitches.svelte";
  import { notificationAccess } from "#lib/reminders/permission.svelte.js";
  import CharacterPicker from "../characters/CharacterPicker.svelte";
  import {
    oshiColorByDefault,
    welcomeStepKeys,
    welcomeStepsFor,
    welcomeTheme
  } from "./welcome-steps.js";

  const text = useText();
  // Fixed when the sheet opens, so answering the browser's question keeps the step in place.
  notificationAccess.refresh();
  const steps = welcomeStepsFor(notificationAccess.state);
  let step = $state(0);
  const current = $derived(steps[step] ?? "language");
  const keys = $derived(welcomeStepKeys[current]);
  const played = $derived(playedRegionsFor(prefs.current));
  const last = $derived(step === steps.length - 1);

  // The theme found on opening; "My oshi's color" puts the first oshi's color over it, at once.
  // It starts on only on a fresh start (no oshi yet, the default theme), so it says what is shown.
  const foundTheme = prefs.current.theme;
  let useOshiColor = $state(local.data.oshi.length === 0 && oshiColorByDefault(foundTheme));
  const applyTheme = (): void =>
    prefs.set("theme", welcomeTheme(local.data.oshi, foundTheme, useOshiColor));
  const toggleOshi = (id: number): void => {
    local.toggleOshi(id);
    if (useOshiColor) applyTheme();
  };

  const next = (): void => {
    // The server in use is one the visitor plays.
    if (current === "servers" && !played.includes(prefs.current.region) && played[0]) {
      setRegion(played[0]);
    }
    if (last) closeTopLayer();
    else step += 1;
  };
</script>

<SheetBody>
  <p class="text-sm">{text().t("welcome.lead")}</p>

  <div class="flex gap-1" aria-hidden="true">
    {#each steps as name, index (name)}
      <span class={["h-1 flex-1", index <= step ? "bg-hi" : "bg-line"]}></span>
    {/each}
  </div>

  <div class="flex flex-col gap-1">
    <h3 id="welcome-step" class="text-[15px] font-black">
      <span class="sr-only">{step + 1}/{steps.length}</span>
      {text().t(keys.question)}
    </h3>
    {#if keys.line}
      <p class="text-sm text-muted">{text().t(keys.line)}</p>
    {/if}
  </div>

  {#if current === "language"}
    <Segmented
      label={text().t("shared.settings.interfaceLanguage")}
      options={supportedUiLocales.map((locale) => ({
        value: locale,
        label: uiLocaleNameByCode[locale],
        lang: locale
      }))}
      value={uiLocaleState.current}
      onchange={(value) => void switchUiLocale(value)}
    />
  {:else if current === "servers"}
    <div class="flex flex-wrap gap-2" role="group" aria-labelledby="welcome-step">
      {#each regions as region (region)}
        <Chip
          pressed={played.includes(region)}
          onclick={() => togglePlayed(region)}
          class="font-mono">{region.toUpperCase()}</Chip
        >
      {/each}
    </div>
  {:else if current === "oshi"}
    <CharacterPicker
      selected={local.data.oshi}
      ontoggle={toggleOshi}
      size={52}
      tick
      label={text().t("me.oshi.title")}
    />
    <div class="min-h-6" role="status">
      <CharacterList ids={local.data.oshi} size={24} />
    </div>
    <div class="border border-line">
      <Switch
        label={text().t("welcome.oshiColor")}
        checked={useOshiColor}
        onchange={(checked) => {
          useOshiColor = checked;
          applyTheme();
        }}
      />
    </div>
  {:else}
    <NotifyGate />
    <RowList as="div">
      <ReminderSwitches />
    </RowList>
  {/if}

  <div class="flex flex-wrap items-center gap-2">
    {#if step > 0}
      <Button variant="secondary" size="lg" onclick={() => (step -= 1)}
        >{text().t("welcome.back")}</Button
      >
    {/if}
    <Button variant="primary" size="lg" onclick={next}
      >{text().t(last ? "welcome.start" : "welcome.next")}</Button
    >
    {#if !last}
      <button
        type="button"
        class="ml-auto min-h-11 px-2 text-sm font-bold text-muted hover:text-hi"
        onclick={closeTopLayer}>{text().t("welcome.skip")}</button
      >
    {/if}
  </div>
</SheetBody>

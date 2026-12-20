<script lang="ts">
  import keyboardIcon from "@iconify-icons/mdi/keyboard-outline";
  import chevronRight from "@iconify-icons/mdi/chevron-right";
  import Icon from "./Icon.svelte";
  import Segmented from "./Segmented.svelte";
  import Switch from "./Switch.svelte";
  import ThemePicker from "./ThemePicker.svelte";
  import { useText } from "#lib/i18n/context.js";
  import { switchUiLocale, uiLocaleState } from "#lib/i18n/ui-locale.svelte.js";
  import { supportedUiLocales, uiLocaleNameByCode } from "#lib/i18n/config.js";
  import { openLayer } from "#lib/layers/controller.js";
  import {
    accentChoices,
    regions,
    playedRegionsFor,
    reminderRegionsFor,
    storyFontPx,
    storyFontSizes,
    themeModes,
    clockModes,
    dateFormats,
    timeZoneFor,
    timeZoneModes
  } from "#lib/prefs/prefs.js";
  import { formatDateTime } from "#lib/format.js";
  import { setRegion, setShowUnreleased, togglePlayed } from "#lib/prefs/region.js";
  import StatTile from "./content/StatTile.svelte";
  import { exportBackup } from "#lib/local/backup.js";
  import { local } from "#lib/local/local-store.svelte.js";
  import { formatNumber } from "#lib/format.js";
  import { version } from "../../../package.json";
  import { fxSwitches, introModes, motionLevels, pageModes, speeds } from "#lib/motion/fx.js";
  import { accentColors, colorDistance, type Accent } from "#lib/theme/palette.js";
  import { hit } from "#lib/motion/hit.js";
  import { prefs } from "#lib/prefs/prefs.svelte.js";
  import { onMount } from "svelte";
  import { reminderKinds, type Region, type ReminderKind } from "#lib/prefs/prefs.js";
  import Chip from "./content/Chip.svelte";
  import { notificationAccess } from "#lib/reminders/permission.svelte.js";
  import SettingsPreview from "./SettingsPreview.svelte";

  const text = useText();
  const t = (key: string): string => text().t(key);
  // Only the choices whose name alone does not say what they do get a line under them.
  const reminderHints = $derived<Partial<Record<ReminderKind, string>>>({
    oshiCard: t("settings.reminders.oshiCard.hint"),
    live: t("settings.reminders.live.hint")
  });
  const motionHints = $derived<Partial<Record<string, string>>>({
    subtle: t("settings.motion.hint.subtle"),
    standard: t("settings.motion.hint.standard")
  });
  const fxHints = $derived<Partial<Record<string, string>>>({
    hits: t("settings.fx.hits.hint"),
    wordmark: t("settings.fx.wordmark.hint")
  });

  // ---- sections: the desktop navigation lists them and marks the one in view ----
  const sections = [
    { id: "region", labelKey: "settings.regionAndLanguage" },
    { id: "spoilers", labelKey: "settings.spoilers" },
    { id: "look", labelKey: "settings.appearance" },
    { id: "time", labelKey: "settings.time" },
    { id: "reminders", labelKey: "settings.reminders" },
    { id: "motion", labelKey: "settings.motion" },
    { id: "keys", labelKey: "settings.keyboard" },
    { id: "data", labelKey: "settings.data" },
    { id: "about", labelKey: "settings.about" }
  ] as const;
  type SectionId = (typeof sections)[number]["id"];
  let currentSection = $state<SectionId>("region");
  let root = $state<HTMLDivElement>();
  /** Until then the navigation keeps the section clicked while the scroll runs to it. */
  let holdUntil = 0;

  /** The layer's scrolling element around the settings. */
  const scroller = (element: HTMLElement): HTMLElement | null => {
    for (let node = element.parentElement; node; node = node.parentElement) {
      if (/(auto|scroll)/.test(getComputedStyle(node).overflowY)) return node;
    }
    return null;
  };

  onMount(() => {
    notificationAccess.refresh();
    if (!root) return;
    const scroll = scroller(root);
    const visible: Record<string, boolean> = {};
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          visible[entry.target.id] = entry.isIntersecting;
        }
        if (performance.now() < holdUntil) return;
        const first = sections.find((section) => visible[`settings-sec-${section.id}`]);
        if (first) currentSection = first.id;
      },
      // A section is current while it crosses the top third of the layer.
      { root: scroll, rootMargin: "0px 0px -66% 0px" }
    );
    for (const section of root.querySelectorAll("[data-settings-section]")) {
      observer.observe(section);
    }
    return () => observer.disconnect();
  });

  const goToSection = (id: SectionId): void => {
    const target = document.getElementById(`settings-sec-${id}`);
    if (!target) return;
    currentSection = id;
    holdUntil = performance.now() + 900 * prefs.scale;
    target.scrollIntoView({ behavior: prefs.reducedMotion ? "auto" : "smooth", block: "start" });
    target.querySelector<HTMLElement>("h3")?.focus({ preventScroll: true });
  };

  // ---- restore defaults (the settings only; local data stays) ----
  let confirmReset = $state(false);
  let resetDone = $state(false);
  const onReset = (): void => {
    prefs.reset();
    confirmReset = false;
    resetDone = true;
  };

  // ---- reminders ----
  const setReminder = (kind: ReminderKind, on: boolean): void => {
    prefs.set("reminders", { ...prefs.current.reminders, [kind]: on });
    if (on) void notificationAccess.request();
  };
  const anyReminder = $derived(reminderKinds.some((kind) => prefs.current.reminders[kind]));
  const reminderRegions = $derived(reminderRegionsFor(prefs.current));
  const playedRegions = $derived(playedRegionsFor(prefs.current));
  /** At least one server stays chosen; just the server in use is stored as "follow it". */
  const toggleReminderRegion = (region: Region): void => {
    const next = regions.filter((each) => (each === region) !== reminderRegions.includes(each));
    if (next.length === 0) return;
    prefs.set(
      "reminderRegions",
      next.length === 1 && next[0] === prefs.current.region ? null : next
    );
  };

  // An accent this close to the theme color would not stand out from it.
  const closeToTheme = (accent: Accent): boolean =>
    colorDistance(accentColors[accent], prefs.seed) < 0.12;
  const speedLabels = { slow: "0.75×", normal: "1×", fast: "1.5×" } as const;

  const fontLabels = {
    s: { labelKey: "settings.storyFont.s" },
    m: { labelKey: "settings.storyFont.m" },
    l: { labelKey: "settings.storyFont.l" }
  } as const;
  const timeLabels = {
    local: { labelKey: "settings.time.local" },
    server: { labelKey: "settings.time.server" }
  } as const;

  // An example of how times read with the chosen time zone, date order and clock.
  const now = Date.now();
  const zoneName = $derived(
    new Intl.DateTimeFormat(text().locale, {
      timeZone: timeZoneFor(prefs.current),
      timeZoneName: "short"
    })
      .formatToParts(now)
      .find((part) => part.type === "timeZoneName")?.value ?? ""
  );
  const exampleTime = $derived(`${formatDateTime(now, text().locale)} ${zoneName}`);
  const dateFormatLabels: Record<string, string> = {
    ymd: "Y/M/D",
    mdy: "M/D/Y",
    dmy: "D/M/Y",
    "dmy-dot": "D.M.Y",
    "ymd-dot": "Y.M.D",
    "ymd-cjk": "Y年M月D日",
    iso: "Y-M-D"
  };
  const clockLabels: Record<string, string> = { "24h": "24h", "12h": "12h" };

  // ---- local data ----
  let exported = $state<{ name: string; size: number } | null>(null);
  let confirmClear = $state(false);
  let cleared = $state(false);
  const onExport = (): void => {
    exported = exportBackup();
  };
  const onClear = (): void => {
    local.clear();
    confirmClear = false;
    cleared = true;
  };
</script>

<div
  bind:this={root}
  class="mx-auto w-full max-w-2xl lg:grid lg:max-w-none lg:grid-cols-[176px_minmax(0,1fr)_288px] lg:items-start xl:grid-cols-[200px_minmax(0,1fr)_340px]"
>
  <nav
    aria-label={t("settings.sections")}
    class="sticky top-0 hidden flex-col gap-0.5 border-r border-line px-3 pt-5 pb-6 lg:flex"
  >
    {#each sections as section (section.id)}
      <a
        href="#settings-sec-{section.id}"
        aria-current={currentSection === section.id ? "true" : undefined}
        class={[
          "flex min-h-10 items-center border-l-3 px-3 text-[13px]",
          currentSection === section.id
            ? "border-hi bg-surf font-black text-hi"
            : "border-transparent font-medium hover:text-hi"
        ]}
        onclick={(event) => {
          event.preventDefault();
          goToSection(section.id);
        }}>{t(section.labelKey)}</a
      >
    {/each}
    <div class="mt-5 flex flex-col gap-1.5 px-1">
      <span class="text-xs text-muted" role="status"
        >{text().f("settings.changed", { count: prefs.changed })}</span
      >
      {#if confirmReset}
        <p class="text-xs font-bold">{t("settings.reset.confirm")}</p>
        <div class="flex flex-wrap gap-1.5">
          <button
            type="button"
            class="press min-h-10 px-2 text-[13px] font-bold hover:text-hi"
            onclick={() => (confirmReset = false)}>{t("settings.data.cancel")}</button
          >
          <button
            type="button"
            class="chamfer press min-h-10 bg-brand px-3 text-[13px] font-bold text-brand-fg"
            use:hit
            onclick={onReset}>{t("settings.reset.confirmButton")}</button
          >
        </div>
      {:else}
        <button
          type="button"
          class="press min-h-10 border border-line2 px-3 text-[13px] font-bold enabled:hover:text-hi disabled:opacity-50"
          disabled={prefs.changed === 0}
          use:hit
          onclick={() => {
            confirmReset = true;
            resetDone = false;
          }}>{t("settings.reset")}</button
        >
        {#if resetDone && prefs.changed === 0}
          <span class="text-xs font-bold text-hi" role="status">{t("settings.reset.done")}</span>
        {/if}
      {/if}
    </div>
  </nav>

  <div data-reveal class="flex w-full min-w-0 flex-col gap-6 px-4 pt-4 pb-10 lg:px-7 lg:pt-6">
    <section
      id="settings-sec-region"
      data-settings-section
      class="flex scroll-mt-4 flex-col gap-2"
      aria-labelledby="settings-region"
    >
      <h3
        id="settings-region"
        tabindex="-1"
        class="tick-heading outline-none text-[15px] font-black"
      >
        {t("settings.regionAndLanguage")}
      </h3>
      <div class="flex flex-col gap-px border border-line bg-line">
        <div class="flex flex-col gap-2 bg-surf px-3 py-2.5">
          <span class="text-sm font-bold">{t("settings.server")}</span>
          <Segmented
            label={t("settings.server")}
            mono
            options={regions.map((region) => ({ value: region, label: region.toUpperCase() }))}
            value={prefs.current.region}
            onchange={setRegion}
          />
        </div>
        <div class="flex flex-col gap-2 bg-surf px-3 py-2.5">
          <span id="settings-played-servers" class="text-sm font-bold">{t("layer.servers")}</span>
          <div class="flex flex-wrap gap-2" role="group" aria-labelledby="settings-played-servers">
            {#each regions as region (region)}
              <Chip
                pressed={playedRegions.includes(region)}
                onclick={() => togglePlayed(region)}
                class="font-mono">{region.toUpperCase()}</Chip
              >
            {/each}
          </div>
        </div>
        <div class="flex flex-col gap-2 bg-surf px-3 py-2.5">
          <span class="text-sm font-bold">{t("shared.settings.interfaceLanguage")}</span>
          <Segmented
            label={t("shared.settings.interfaceLanguage")}
            options={supportedUiLocales.map((locale) => ({
              value: locale,
              label: uiLocaleNameByCode[locale],
              lang: locale
            }))}
            value={uiLocaleState.current}
            onchange={(value) => void switchUiLocale(value)}
          />
        </div>
      </div>
    </section>

    <section
      id="settings-sec-spoilers"
      data-settings-section
      class="flex scroll-mt-4 flex-col gap-2"
      aria-labelledby="settings-spoilers"
    >
      <h3
        id="settings-spoilers"
        tabindex="-1"
        class="tick-heading outline-none text-[15px] font-black"
      >
        {t("settings.spoilers")}
      </h3>
      <div class="flex flex-col gap-px border border-line bg-line">
        <Switch
          label={t("settings.spoilers.show")}
          checked={prefs.current.showUnreleased}
          onchange={setShowUnreleased}
        />
      </div>
    </section>

    <section
      id="settings-sec-look"
      data-settings-section
      class="flex scroll-mt-4 flex-col gap-2"
      aria-labelledby="settings-look"
    >
      <h3 id="settings-look" tabindex="-1" class="tick-heading outline-none text-[15px] font-black">
        {t("settings.appearance")}
      </h3>
      <div class="flex flex-col gap-px border border-line bg-line">
        <div class="flex flex-col gap-2 bg-surf px-3 py-2.5">
          <span class="text-sm font-bold">{t("shared.theme.mode")}</span>
          <Segmented
            label={t("shared.theme.mode")}
            options={themeModes.map((mode) => ({ value: mode, label: t(`shared.theme.${mode}`) }))}
            value={prefs.current.themeMode}
            onchange={(value) => prefs.set("themeMode", value)}
          />
        </div>
        <div class="bg-surf p-3">
          <ThemePicker />
        </div>
        <div class="flex flex-col gap-2 bg-surf px-3 py-2.5">
          <span class="text-sm font-bold">{t("settings.accent")}</span>
          <div role="radiogroup" aria-label={t("settings.accent")} class="flex flex-wrap gap-2">
            {#each accentChoices as accent (accent)}
              <button
                type="button"
                role="radio"
                aria-checked={prefs.current.accent === accent}
                class={[
                  "press flex min-h-10 items-center gap-2 border px-3 text-[13px] font-bold",
                  prefs.current.accent === accent ? "border-fg" : "border-line2"
                ]}
                use:hit
                onclick={() => prefs.set("accent", accent)}
              >
                <span
                  class="size-3.5 rounded-full"
                  style:background={accentColors[accent === "auto" ? prefs.accent : accent]}
                ></span>
                {t(`settings.accent.${accent}`)}
                {#if accent === "auto"}
                  <span class="text-xs font-normal text-muted">
                    · {t(`settings.accent.${prefs.accent}`)}
                  </span>
                {:else if closeToTheme(accent)}
                  <span class="text-xs font-normal text-muted">· {t("settings.accentClose")}</span>
                {/if}
              </button>
            {/each}
          </div>
        </div>
        <div class="flex flex-col gap-2 bg-surf px-3 py-2.5">
          <span class="text-sm font-bold">{t("settings.storyFont")}</span>
          <Segmented
            label={t("settings.storyFont")}
            options={storyFontSizes.map((size) => ({
              value: size,
              label: t(fontLabels[size].labelKey)
            }))}
            value={prefs.current.storyFontSize}
            onchange={(value) => prefs.set("storyFontSize", value)}
          />
          <p
            class="border-l-2 border-hi bg-bg px-3 py-2"
            style:font-size="{storyFontPx[prefs.current.storyFontSize]}px"
          >
            {t("settings.storyFontSample")}
          </p>
        </div>
      </div>
    </section>

    <section
      id="settings-sec-time"
      data-settings-section
      class="flex scroll-mt-4 flex-col gap-2"
      aria-labelledby="settings-time"
    >
      <h3 id="settings-time" tabindex="-1" class="tick-heading outline-none text-[15px] font-black">
        {t("settings.time")}
      </h3>
      <div class="flex flex-col gap-px border border-line bg-line">
        <div class="flex flex-col gap-2 bg-surf px-3 py-2.5">
          <span class="text-sm font-bold">{t("settings.time.showIn")}</span>
          <Segmented
            label={t("settings.time.showIn")}
            options={timeZoneModes.map((mode) => ({
              value: mode,
              label: t(timeLabels[mode].labelKey)
            }))}
            value={prefs.current.timeZone}
            onchange={(value) => prefs.set("timeZone", value)}
          />
          <span class="text-sm font-bold">{t("settings.time.dates")}</span>
          <Segmented
            label={t("settings.time.dates")}
            columns={4}
            mono
            options={dateFormats.map((format) => ({
              value: format,
              label: format === "auto" ? t("settings.time.auto") : dateFormatLabels[format]
            }))}
            value={prefs.current.dateFormat}
            onchange={(value) => prefs.set("dateFormat", value)}
          />
          <span class="text-sm font-bold">{t("settings.time.clock")}</span>
          <Segmented
            label={t("settings.time.clock")}
            mono
            options={clockModes.map((mode) => ({
              value: mode,
              label: mode === "auto" ? t("settings.time.auto") : clockLabels[mode]
            }))}
            value={prefs.current.clock}
            onchange={(value) => prefs.set("clock", value)}
          />
          <span class="font-mono text-xs"
            >{text().f("settings.time.example", { time: exampleTime })}</span
          >
        </div>
      </div>
    </section>

    <section
      id="settings-sec-reminders"
      data-settings-section
      class="flex scroll-mt-4 flex-col gap-2"
      aria-labelledby="settings-reminders"
    >
      <h3
        id="settings-reminders"
        tabindex="-1"
        class="tick-heading outline-none text-[15px] font-black"
      >
        {t("settings.reminders")}
      </h3>
      <div class="flex flex-col gap-px border border-line bg-line">
        {#each reminderKinds as kind (kind)}
          <Switch
            label={t(`settings.reminders.${kind}`)}
            hint={reminderHints[kind]}
            checked={prefs.current.reminders[kind]}
            onchange={(checked) => setReminder(kind, checked)}
          />
        {/each}
        <div class="flex flex-col gap-2 bg-surf px-3 py-2.5">
          <span id="settings-reminder-servers" class="text-sm font-bold"
            >{t("settings.reminders.servers")}</span
          >
          <div
            class="flex flex-wrap gap-2"
            role="group"
            aria-labelledby="settings-reminder-servers"
          >
            {#each regions as region (region)}
              <Chip
                pressed={reminderRegions.includes(region)}
                onclick={() => toggleReminderRegion(region)}
                class="font-mono">{region.toUpperCase()}</Chip
              >
            {/each}
          </div>
        </div>
      </div>
      <p class="text-xs text-muted">{t("settings.reminders.note")}</p>
      {#if notificationAccess.state === "unsupported"}
        <p class="text-xs font-bold" role="status">{t("settings.reminders.unsupported")}</p>
      {:else if notificationAccess.state === "denied"}
        <p class="border-l-2 border-now bg-surf px-3 py-2 text-xs font-bold" role="status">
          {t("settings.reminders.denied")}
        </p>
      {:else if notificationAccess.state === "default" && anyReminder}
        <div class="flex flex-wrap items-center gap-2" role="status">
          <span class="text-xs font-bold">{t("settings.reminders.notAllowed")}</span>
          <button
            type="button"
            class="chamfer press min-h-10 bg-brand px-4 text-sm font-bold text-brand-fg"
            use:hit
            onclick={() => void notificationAccess.request()}
            >{t("settings.reminders.allow")}</button
          >
        </div>
      {:else if notificationAccess.state === "granted" && anyReminder}
        <p class="text-xs text-hi" role="status">{t("settings.reminders.allowed")}</p>
      {/if}
    </section>

    <section
      id="settings-sec-motion"
      data-settings-section
      class="flex scroll-mt-4 flex-col gap-2"
      aria-labelledby="settings-motion"
    >
      <h3
        id="settings-motion"
        tabindex="-1"
        class="tick-heading outline-none text-[15px] font-black"
      >
        {t("settings.motion")}
      </h3>
      <div class="flex flex-col gap-px border border-line bg-line">
        <div class="flex flex-col gap-2 bg-surf px-3 py-2.5">
          <span class="text-sm font-bold">{t("settings.motion.level")}</span>
          <Segmented
            label={t("settings.motion.level")}
            options={motionLevels.map((level) => ({
              value: level,
              label: t(`settings.motion.${level}`)
            }))}
            value={prefs.level}
            onchange={(value) => prefs.setLevel(value)}
          />
          {#if motionHints[prefs.level]}
            <span class="text-xs text-muted">{motionHints[prefs.level]}</span>
          {/if}
          {#if prefs.current.motion === "auto"}
            <span class="text-xs text-muted">{t("settings.motion.followingDevice")}</span>
          {:else}
            <button
              type="button"
              class="self-start text-xs font-bold text-hi underline underline-offset-2"
              onclick={() => prefs.setLevel("auto")}>{t("settings.motion.followDevice")}</button
            >
          {/if}
        </div>
        <div class="flex flex-col gap-2 bg-surf px-3 py-2.5">
          <span class="text-sm font-bold">{t("settings.speed")}</span>
          <Segmented
            label={t("settings.speed")}
            mono
            options={speeds.map((speed) => ({ value: speed, label: speedLabels[speed] }))}
            value={prefs.current.speed}
            onchange={(value) => prefs.set("speed", value)}
          />
        </div>
        {#if prefs.level === "custom"}
          <div class="flex flex-col gap-2 bg-surf px-3 py-2.5">
            <span class="text-sm font-bold">{t("settings.fx.intro")}</span>
            <Segmented
              label={t("settings.fx.intro")}
              options={introModes.map((mode) => ({
                value: mode,
                label: t(`settings.fx.intro.${mode}`)
              }))}
              value={prefs.current.customFx.intro}
              onchange={(value) => prefs.setFx("intro", value)}
            />
          </div>
          <div class="flex flex-col gap-2 bg-surf px-3 py-2.5">
            <span class="text-sm font-bold">{t("settings.fx.page")}</span>
            <Segmented
              label={t("settings.fx.page")}
              options={pageModes.map((mode) => ({
                value: mode,
                label: t(`settings.fx.page.${mode}`)
              }))}
              value={prefs.current.customFx.page}
              onchange={(value) => prefs.setFx("page", value)}
            />
          </div>
          {#each fxSwitches as name (name)}
            <Switch
              label={t(`settings.fx.${name}`)}
              hint={fxHints[name]}
              checked={prefs.current.customFx[name]}
              onchange={(checked) => prefs.setFx(name, checked)}
            />
          {/each}
        {/if}
      </div>
    </section>

    <section
      id="settings-sec-keys"
      data-settings-section
      class="hidden scroll-mt-4 flex-col gap-2 lg:flex"
      aria-labelledby="settings-keys"
    >
      <h3 id="settings-keys" tabindex="-1" class="tick-heading outline-none text-[15px] font-black">
        {t("settings.keyboard")}
      </h3>
      <button
        type="button"
        class="press flex min-h-14 items-center gap-3 border border-line bg-surf px-3 text-left hover:border-hi"
        use:hit
        onclick={() => openLayer("shortcuts")}
      >
        <Icon icon={keyboardIcon} class="text-hi" />
        <span class="flex-1 text-sm font-bold">{t("shortcuts.title")}</span>
        <kbd class="border border-line2 px-1.5 font-mono text-xs text-muted">?</kbd>
        <Icon icon={chevronRight} class="text-muted" />
      </button>
      <div class="border border-line">
        <Switch
          label={t("settings.shortcuts")}
          checked={prefs.current.shortcuts}
          onchange={(checked) => prefs.set("shortcuts", checked)}
        />
      </div>
    </section>

    <section
      id="settings-sec-data"
      data-settings-section
      class="flex scroll-mt-4 flex-col gap-2"
      aria-labelledby="settings-data"
    >
      <h3 id="settings-data" tabindex="-1" class="tick-heading outline-none text-[15px] font-black">
        {t("settings.data")}
      </h3>
      <div class="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <StatTile
          label={t("settings.data.oshi")}
          value={formatNumber(local.counts.oshi, text().locale)}
        />
        <StatTile
          label={t("settings.data.favorites")}
          value={formatNumber(local.counts.favorites, text().locale)}
        />
        <StatTile
          label={t("settings.data.owned")}
          value={formatNumber(local.counts.owned, text().locale)}
        />
        <StatTile
          label={t("settings.data.read")}
          value={formatNumber(local.counts.read, text().locale)}
        />
      </div>
      <div class="flex flex-wrap gap-2">
        <button
          type="button"
          class="chamfer press min-h-10 bg-brand px-4 text-sm font-bold text-brand-fg"
          use:hit
          onclick={onExport}>{t("settings.data.export")}</button
        >
        <button
          type="button"
          class="chamfer press min-h-10 bg-surf px-4 text-sm font-bold ring-1 ring-line2 ring-inset hover:text-hi"
          use:hit
          onclick={() => openLayer("import")}>{t("settings.data.restore")}</button
        >
      </div>
      <p class="text-xs text-muted" role="status">
        {exported
          ? text().f("settings.data.exported", {
              file: exported.name,
              size: Math.max(1, Math.round(exported.size / 1024))
            })
          : t("settings.data.hint")}
      </p>
      <div
        class={[
          "flex flex-col gap-2 border bg-surf px-3 py-2.5",
          confirmClear ? "border-now" : "border-line"
        ]}
      >
        <div class="flex items-center gap-3">
          <span class="flex min-w-0 flex-1 flex-col gap-0.5">
            <span class="text-sm font-bold">{t("settings.data.clear")}</span>
            <span class="text-xs text-muted">{t("settings.data.clearHint")}</span>
          </span>
          {#if !confirmClear}
            <button
              type="button"
              class="chamfer press min-h-10 shrink-0 bg-surf px-4 text-sm font-bold ring-1 ring-line2 ring-inset hover:text-hi"
              use:hit
              onclick={() => {
                confirmClear = true;
                cleared = false;
              }}>{t("settings.data.clearAsk")}</button
            >
          {/if}
        </div>
        {#if confirmClear}
          <p class="text-sm font-bold">{t("settings.data.clearConfirm")}</p>
          <div class="flex gap-2">
            <button
              type="button"
              class="press min-h-10 px-4 text-sm font-bold hover:text-hi"
              onclick={() => (confirmClear = false)}>{t("settings.data.cancel")}</button
            >
            <button
              type="button"
              class="chamfer press min-h-10 bg-brand px-4 text-sm font-bold text-brand-fg"
              use:hit
              onclick={onClear}>{t("settings.data.clearConfirmButton")}</button
            >
          </div>
        {:else if cleared}
          <p class="text-xs font-bold text-hi" role="status">{t("settings.data.cleared")}</p>
        {/if}
      </div>
    </section>

    <section
      id="settings-sec-about"
      data-settings-section
      class="flex scroll-mt-4 flex-col gap-2"
      aria-labelledby="settings-about"
    >
      <h3
        id="settings-about"
        tabindex="-1"
        class="tick-heading outline-none text-[15px] font-black"
      >
        {t("settings.about")}
      </h3>
      <dl class="flex flex-col gap-px border border-line bg-line">
        <div class="flex items-center gap-3 bg-surf px-3 py-2.5">
          <dt class="flex-1 text-sm font-bold">{t("settings.about.version")}</dt>
          <dd class="font-mono text-sm">{version}</dd>
        </div>
        <div class="flex flex-col gap-0.5 bg-surf px-3 py-2.5">
          <dt class="text-sm font-bold">{t("settings.about.credits")}</dt>
          <dd class="text-xs text-muted">{t("settings.about.creditsText")}</dd>
        </div>
      </dl>
      <ul class="flex flex-col gap-px border border-line bg-line">
        {#each [{ href: "/updates", key: "updates.title" }, { href: "/support", key: "support.title" }] as link (link.href)}
          <li>
            <a
              href={link.href}
              class="flex min-h-11 items-center gap-3 bg-surf px-3 py-2.5 text-sm font-bold hover:text-hi"
              >{t(link.key)}<span class="ml-auto text-muted" aria-hidden="true">›</span></a
            >
          </li>
        {/each}
      </ul>
    </section>
  </div>

  <aside
    aria-label={t("settings.preview")}
    class="sticky top-0 hidden border-l border-line bg-surf px-5 pt-5 pb-6 lg:block"
  >
    <SettingsPreview />
  </aside>
</div>

<script lang="ts">
  // The form of a poll: one language's texts at a time (English is needed), its times and options.
  import closeIcon from "@iconify-icons/mdi/close";
  import { onMount, tick, untrack } from "svelte";
  import { adminApi } from "#lib/admin/admin-api.js";
  import Icon from "#lib/components/Icon.svelte";
  import Segmented from "#lib/components/Segmented.svelte";
  import Button from "#lib/components/content/Button.svelte";
  import { useText } from "#lib/i18n/context.js";
  import type { Poll, PollLanguage } from "#lib/polls/polls.js";
  import { displayTimeZone } from "#lib/prefs/display-time-zone.svelte.js";
  import AskRow from "#lib/views/account/AskRow.svelte";
  import { RowSteps } from "#lib/views/account/row-steps.svelte.js";
  import { fieldClass } from "./field.js";
  import { MAX_OPTIONS, MIN_OPTIONS, formOf, inputOf, newOption } from "./poll-form.js";

  let {
    poll,
    ondone,
    oncancel,
    onfailed
  }: {
    poll: Poll | null;
    /** With the poll as it is now, or null once deleted. */
    ondone: (id: string, poll: Poll | null) => unknown;
    oncancel: () => void;
    /** The change may have been made all the same. */
    onfailed: () => void;
  } = $props();
  const text = useText();
  const t = (key: string): string => text().t(key);
  const id = $props.id();

  const languages: readonly { value: PollLanguage; label: string }[] = [
    { value: "en", label: "EN" },
    { value: "ja", label: "日本語" },
    { value: "ko", label: "한국어" },
    { value: "zh-CN", label: "简体" },
    { value: "zh-TW", label: "繁體" }
  ];
  let language = $state<PollLanguage>("en");
  // The zone the page shows times in (Settings › Time), as it was when the form opened.
  const zone = untrack(() => displayTimeZone.current);
  const form = $state(untrack(() => formOf(poll, Date.now(), zone)));
  const input = $derived(inputOf(form, poll, zone));
  const hasVotes = $derived(form.options.some((option) => option.votes > 0));

  let row = $state<HTMLElement>();
  const steps = new RowSteps<"none" | "delete">("none", () => row);
  const { step, busy, problem } = $derived(steps);
  const other = "support.ticket.problem.other";

  onMount(() => row?.querySelector<HTMLElement>("input[type=text]")?.focus());
  const optionFields = (): HTMLElement[] => [
    ...(row?.querySelectorAll<HTMLElement>("fieldset input") ?? [])
  ];
  const addOption = async (): Promise<void> => {
    form.options.push(newOption());
    await tick();
    optionFields().at(-1)?.focus();
  };
  const removeOption = async (index: number): Promise<void> => {
    form.options.splice(index, 1);
    await tick();
    const fields = optionFields();
    (fields[index] ?? fields.at(-1))?.focus();
  };

  const run = (change: () => Promise<void>, done: () => unknown): void => {
    const ask = async (): Promise<void> => {
      try {
        await change();
      } catch (error) {
        onfailed();
        throw error;
      }
    };
    void steps.run(ask, done, { other });
  };
  const save = (event: SubmitEvent): void => {
    event.preventDefault();
    const sent = input;
    if (!sent) return;
    let saved: Poll | null = null;
    run(
      async () => {
        saved = await adminApi.savePoll(poll?.id ?? null, sent);
      },
      () => saved && ondone(saved.id, saved)
    );
  };
  const remove = (): void => {
    if (!poll) return;
    const { id } = poll;
    run(
      () => adminApi.deletePoll(id),
      () => ondone(id, null)
    );
  };
</script>

<form bind:this={row} class="flex flex-col gap-3" onsubmit={save} novalidate>
  <Segmented
    label={t("admin.poll.language")}
    options={languages}
    value={language}
    onchange={(value) => (language = value)}
  />
  <div class="flex flex-col gap-1">
    <label for={`${id}-title`} class="text-xs font-bold">{t("admin.poll.title")}</label>
    <input
      id={`${id}-title`}
      class={fieldClass}
      type="text"
      autocomplete="off"
      maxlength="200"
      lang={language}
      placeholder={language === "en" ? undefined : form.title.en}
      bind:value={form.title[language]}
    />
  </div>
  <div class="grid gap-3 sm:grid-cols-2">
    {#each [{ key: "opensAt", labelKey: "admin.poll.opens" }, { key: "closesAt", labelKey: "admin.poll.closes" }] as const as time (time.key)}
      <div class="flex min-w-0 flex-col gap-1">
        <label for={`${id}-${time.key}`} class="text-xs font-bold">{t(time.labelKey)}</label>
        <input
          id={`${id}-${time.key}`}
          class={[fieldClass, "font-mono"]}
          type="datetime-local"
          bind:value={form[time.key]}
        />
      </div>
    {/each}
  </div>
  <fieldset class="flex flex-col gap-2">
    <legend class="mb-1 text-xs font-bold">{t("admin.poll.options")}</legend>
    {#each form.options as option, index (option.key)}
      <div class="flex gap-2">
        <input
          class={fieldClass}
          type="text"
          autocomplete="off"
          maxlength="200"
          lang={language}
          aria-label={text().f("admin.poll.option", { number: index + 1 })}
          placeholder={language === "en" ? undefined : option.text.en}
          bind:value={option.text[language]}
        />
        <Button
          size="lg"
          class="w-11 px-0!"
          aria-label={text().f("admin.poll.removeOption", { number: index + 1 })}
          disabled={busy || option.votes > 0 || form.options.length <= MIN_OPTIONS}
          onclick={() => removeOption(index)}><Icon icon={closeIcon} size={20} /></Button
        >
      </div>
    {/each}
    {#if form.options.length < MAX_OPTIONS}
      <Button size="lg" disabled={busy} onclick={addOption}>{t("admin.poll.addOption")}</Button>
    {/if}
  </fieldset>
  {#if step === "delete"}
    <AskRow
      ask={t("admin.poll.deleteAsk")}
      label={t("admin.poll.delete")}
      {busy}
      onconfirm={remove}
      oncancel={() => steps.cancel("none")}
    />
  {:else}
    <div class="flex flex-wrap gap-2">
      <button
        type="button"
        class="press min-h-11 px-4 text-sm font-bold hover:text-hi"
        disabled={busy}
        onclick={oncancel}>{t("settings.data.cancel")}</button
      >
      {#if poll && !hasVotes}
        <Button
          size="lg"
          disabled={busy}
          data-step="delete"
          onclick={() => steps.show("delete", "[data-cancel]")}>{t("admin.poll.delete")}</Button
        >
      {/if}
      <Button type="submit" size="lg" variant="primary" {busy} disabled={busy || !input}
        >{t("admin.poll.save")}</Button
      >
    </div>
  {/if}
  {#if problem}<p class="text-xs font-bold text-now" role="alert">{t(problem)}</p>{/if}
</form>

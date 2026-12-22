<script lang="ts">
  // Makes a ticket by hand and shows its code, for support no site reports.
  import { adminApi } from "#lib/admin/admin-api.js";
  import Segmented from "#lib/components/Segmented.svelte";
  import Button from "#lib/components/content/Button.svelte";
  import RowList from "#lib/components/content/RowList.svelte";
  import { useText } from "#lib/i18n/context.js";
  import type { SupporterLevel } from "#lib/support/entitlements.js";
  import CodeLine from "#lib/views/account/CodeLine.svelte";
  import { RowSteps } from "#lib/views/account/row-steps.svelte.js";
  import { fieldClass } from "./field.js";

  let { onchanged }: { onchanged: () => void } = $props();
  const text = useText();
  const t = (key: string): string => text().t(key);
  const id = $props.id();

  const MAX_DAYS = 372;
  const levels = (["1", "2", "3", "4"] as const).map((value) => ({ value, label: `Lv. ${value}` }));

  let level = $state<(typeof levels)[number]["value"]>("2");
  let days = $state<number | null>(31);
  let note = $state("");
  let code = $state("");
  let row = $state<HTMLElement>();
  const steps = new RowSteps<"none">("none", () => row);
  const { busy, problem } = $derived(steps);
  const daysValid = $derived(
    days !== null && Number.isInteger(days) && days >= 1 && days <= MAX_DAYS
  );

  const issue = (event: SubmitEvent): void => {
    event.preventDefault();
    if (days === null) return;
    const ticket = { level: Number(level) as SupporterLevel, days, note: note.trim() };
    // The code of the ticket before must not pass for this one's.
    code = "";
    const ask = async (): Promise<void> => {
      try {
        code = await adminApi.issue(ticket);
      } finally {
        // Also after a failure: only the answer may have been lost.
        onchanged();
      }
    };
    const done = (): Promise<void> => {
      note = "";
      return steps.show("none", "[data-copy]");
    };
    void steps.run(ask, done, { other: "support.ticket.problem.other" });
  };
</script>

<RowList as="div">
  <div bind:this={row} class="flex flex-col gap-3 bg-surf p-3">
    {#if code}{#key code}<CodeLine {code} />{/key}{/if}
    <form class="flex flex-col gap-3" onsubmit={issue} novalidate>
      <Segmented
        label={t("admin.level")}
        options={levels}
        value={level}
        onchange={(value) => (level = value)}
      />
      <div class="flex gap-3">
        <div class="flex w-24 shrink-0 flex-col gap-1">
          <label for={`${id}-days`} class="text-xs font-bold"
            >{text().f("admin.days", { max: MAX_DAYS })}</label
          >
          <input
            id={`${id}-days`}
            class={[fieldClass, "font-mono"]}
            type="number"
            inputmode="numeric"
            min="1"
            max={MAX_DAYS}
            aria-invalid={!daysValid}
            bind:value={days}
          />
        </div>
        <div class="flex min-w-0 flex-1 flex-col gap-1">
          <label for={`${id}-note`} class="text-xs font-bold">{t("admin.note")}</label>
          <input
            id={`${id}-note`}
            class={fieldClass}
            type="text"
            autocomplete="off"
            maxlength="200"
            bind:value={note}
          />
        </div>
      </div>
      <Button type="submit" size="lg" variant="primary" {busy} disabled={busy || !daysValid}
        >{t("admin.issue")}</Button
      >
    </form>
    {#if problem}<p class="text-xs font-bold text-now" role="alert">{t(problem)}</p>{/if}
  </div>
</RowList>

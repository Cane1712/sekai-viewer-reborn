<script lang="ts">
  // A running Ko-fi membership on the admin page, ended by hand after a refund.
  import { problemOf } from "#lib/account/supporter.svelte.js";
  import { adminApi, type AdminMember } from "#lib/admin/admin-api.js";
  import Button from "#lib/components/content/Button.svelte";
  import { formatDate } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import { displayTimeZone } from "#lib/prefs/display-time-zone.svelte.js";
  import SupporterBadge from "#lib/support/SupporterBadge.svelte";
  import AskRow from "#lib/views/account/AskRow.svelte";
  import { RowSteps } from "#lib/views/account/row-steps.svelte.js";

  let { member, onchanged }: { member: AdminMember; onchanged: () => void } = $props();
  const text = useText();
  const t = (key: string): string => text().t(key);
  const id = $props.id();

  let row = $state<HTMLElement>();
  let ended = $state(false);
  /** It ended, or was ended, since it was found. */
  let gone = $state(false);
  const steps = new RowSteps<"none" | "end">("none", () => row);
  const { step, busy, problem } = $derived(steps);

  const end = (): void => {
    const ask = async (): Promise<void> => {
      try {
        await adminApi.endMember(member.key);
        ended = true;
      } catch (error) {
        if (problemOf(error) !== "NOTHING_TO_CHANGE") throw error;
        gone = true;
      } finally {
        // Also after a failure: only the answer may have been lost.
        onchanged();
      }
    };
    const done = (): Promise<void> => steps.show("none", "[data-facts]");
    void steps.run(ask, done, { other: "support.ticket.problem.other" });
  };
</script>

<li bind:this={row} class="flex min-h-14 flex-col justify-center gap-3 bg-surf px-3 py-2">
  <div class="flex items-center gap-3">
    <SupporterBadge level={member.level} size={24} />
    <span
      id={`${id}-member`}
      class="flex min-w-0 flex-1 flex-col gap-0.5 outline-none"
      tabindex="-1"
      data-facts
    >
      <span class="text-sm font-bold">{t("admin.member")}</span>
      <span class="font-mono text-xs text-muted"
        >{ended
          ? t("admin.ticket.state.ended")
          : text().f("support.until", {
              date: formatDate(Date.parse(member.until), text().locale, displayTimeZone.current)
            })}</span
      >
    </span>
    {#if step === "none" && !ended && !gone}
      <Button
        size="lg"
        data-step="end"
        aria-describedby={`${id}-member`}
        onclick={() => steps.show("end", "[data-cancel]")}>{t("admin.end")}</Button
      >
    {/if}
  </div>
  {#if step === "end"}
    <AskRow
      ask={t("admin.endAsk")}
      label={t("admin.end")}
      {busy}
      onconfirm={end}
      oncancel={() => steps.cancel("none")}
    />
  {/if}
  {#if gone || problem}
    <p class="text-xs font-bold text-now" role="alert">{t(problem ?? "admin.problem.gone")}</p>
  {/if}
</li>

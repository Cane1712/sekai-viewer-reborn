<script lang="ts">
  // The latest changes admins made.
  import { adminApi, type AdminAction } from "#lib/admin/admin-api.js";
  import Empty from "#lib/components/content/Empty.svelte";
  import RowList from "#lib/components/content/RowList.svelte";
  import { formatDateTime } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import { displayTimeZone } from "#lib/prefs/display-time-zone.svelte.js";
  import Retry from "./Retry.svelte";

  /** `changes` goes up when there is something new to read. */
  let { changes }: { changes: number } = $props();
  const text = useText();

  let actions = $state.raw<readonly AdminAction[] | null>(null);
  let failed = $state(false);
  let asked = 0;
  const load = async (): Promise<void> => {
    const turn = ++asked;
    failed = false;
    try {
      const read = await adminApi.actions();
      if (turn === asked) actions = read;
    } catch {
      if (turn === asked) failed = true;
    }
  };
  $effect(() => {
    void changes;
    void load();
  });

  const labels: Readonly<Record<string, { labelKey: string }>> = {
    "ticket.issue": { labelKey: "admin.newTicket" },
    "ticket.code": { labelKey: "support.ticket.newCode" },
    "ticket.revoke": { labelKey: "admin.revoke" },
    "member.end": { labelKey: "admin.action.memberEnd" }
  };
  const labelOf = (action: string): string => {
    const label = labels[action];
    return label ? text().t(label.labelKey) : action;
  };
  const factsOf = ({ level, days, note, ticket }: AdminAction["details"]): string =>
    [
      typeof level === "number" ? `Lv. ${level}` : "",
      typeof days === "number" ? text().f("support.ticket.days", { days }) : "",
      typeof note === "string" ? note : "",
      typeof ticket === "string" ? ticket : ""
    ]
      .filter(Boolean)
      .join(" · ");
</script>

{#if failed}
  <RowList as="div"><Retry onclick={load} /></RowList>
{:else if actions === null}
  <div class="lanes h-14 border border-line bg-surf" aria-busy="true"></div>
{:else if actions.length === 0}
  <Empty>{text().t("admin.records.none")}</Empty>
{:else}
  <RowList>
    {#each actions as action (action.id)}
      <li class="flex min-h-14 flex-col justify-center gap-0.5 bg-surf px-3 py-2">
        <span class="flex flex-wrap items-baseline justify-between gap-x-3">
          <span class="text-sm font-bold">{labelOf(action.action)}</span>
          <span class="font-mono text-xs text-muted"
            >{formatDateTime(
              Date.parse(action.at),
              text().locale,
              displayTimeZone.current
            )}{action.name ? ` · ${action.name}` : ""}</span
          >
        </span>
        <span class="text-xs wrap-break-word text-muted">{factsOf(action.details)}</span>
      </li>
    {/each}
  </RowList>
{/if}

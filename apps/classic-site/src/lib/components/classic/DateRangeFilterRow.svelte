<!-- Dates are `YYYY-MM-DD` strings; Before keeps only `to`, After only `from`, both ends
     inclusive. -->
<script lang="ts">
  import { Select, TextField } from "@platform/ui-classic";
  import FilterRow from "./FilterRow.svelte";

  type Range = { from: string | null; to: string | null };
  type Mode = "irrelevant" | "before" | "after" | "between";

  type Props = {
    label: string;
    from: string | null;
    to: string | null;
    onchange: (range: Range) => void;
    labels: {
      mode: string;
      irrelevant: string;
      before: string;
      after: string;
      between: string;
      from: string;
      to: string;
    };
    labelSpan?: 1 | 2;
  };

  let { label, from, to, onchange, labels, labelSpan = 1 }: Props = $props();

  const modeOf = (range: Range): Mode =>
    range.from && range.to ? "between" : range.to ? "before" : range.from ? "after" : "irrelevant";

  // The fields follow the props; a change from outside (Reset, Clear, the URL) replaces them.
  let mode = $derived<Mode>(modeOf({ from, to }));
  let first = $derived((mode === "before" ? to : from) ?? "");
  let second = $derived(to ?? "");

  const report = (): void => {
    if (mode === "irrelevant") onchange({ from: null, to: null });
    else if (mode === "before" && first) onchange({ from: null, to: first });
    else if (mode === "after" && first) onchange({ from: first, to: null });
    else if (mode === "between" && first && second) {
      onchange(first <= second ? { from: first, to: second } : { from: second, to: first });
    }
  };

  const options = $derived([
    { value: "irrelevant", label: labels.irrelevant },
    { value: "before", label: labels.before },
    { value: "after", label: labels.after },
    { value: "between", label: labels.between }
  ]);
</script>

<FilterRow {label} {labelSpan}>
  <div class="grid grid-cols-12 items-center gap-2">
    <div class="col-span-6 md:col-span-3">
      <Select
        value={mode}
        {options}
        label={labels.mode}
        size="small"
        fullWidth
        onchange={(value) => {
          mode = value as Mode;
          report();
        }}
      />
    </div>
    {#if mode !== "irrelevant"}
      <div class="col-span-6 md:col-span-3">
        <TextField
          bind:value={first}
          type="date"
          size="small"
          fullWidth
          aria-label={mode === "before" ? labels.to : labels.from}
          onchange={report}
        />
      </div>
    {/if}
    {#if mode === "between"}
      <div class="col-span-6 md:col-span-3">
        <TextField
          bind:value={second}
          type="date"
          size="small"
          fullWidth
          aria-label={labels.to}
          onchange={report}
        />
      </div>
    {/if}
  </div>
</FilterRow>

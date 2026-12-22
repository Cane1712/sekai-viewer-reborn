// The poll form's values and what it sends (DESIGN.md › Admin).
import type { PollInput } from "#lib/admin/admin-api.js";
import { pollLanguages, type Poll, type PollLanguage, type PollTexts } from "#lib/polls/polls.js";

export type FormTexts = Record<PollLanguage, string>;
export type FormOption = {
  readonly key: string;
  /** Null for a new option. */
  readonly id: string | null;
  readonly votes: number;
  text: FormTexts;
};
export type PollForm = {
  title: FormTexts;
  /** Date and time as `datetime-local` holds them. */
  opensAt: string;
  closesAt: string;
  options: FormOption[];
};

export const MIN_OPTIONS = 2;
export const MAX_OPTIONS = 20;

const DAY_MS = 86_400_000;

/** A time as `datetime-local` holds it, in a time zone (undefined is the browser's own). */
export const toLocalInput = (time: number, timeZone: string | undefined): string => {
  if (Number.isNaN(new Date(time).getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  }).formatToParts(time);
  const part = (type: string): string => parts.find((each) => each.type === type)?.value ?? "";
  // While a year is typed the field holds years such as 0002.
  return `${part("year").padStart(4, "0")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}`;
};

/** The time a `datetime-local` value means in a time zone, NaN without one. */
export const fromLocalInput = (value: string, timeZone: string | undefined): number => {
  const wall = Date.parse(`${value}Z`);
  if (Number.isNaN(wall)) return NaN;
  const offsetAt = (time: number): number => Date.parse(`${toLocalInput(time, timeZone)}Z`) - time;
  // The second look is for a clock change between the two.
  return wall - offsetAt(wall - offsetAt(wall));
};

const formTexts = (texts?: PollTexts): FormTexts =>
  Object.fromEntries(pollLanguages.map((each) => [each, texts?.[each] ?? ""])) as FormTexts;

let keys = 0;
export const newOption = (): FormOption => ({
  key: `new-${++keys}`,
  id: null,
  votes: 0,
  text: formTexts()
});

/** The form of a poll, or of a new one that opens now for a week. */
export const formOf = (poll: Poll | null, now: number, timeZone: string | undefined): PollForm => ({
  title: formTexts(poll?.title),
  opensAt: toLocalInput(poll ? Date.parse(poll.opensAt) : now, timeZone),
  closesAt: toLocalInput(poll ? Date.parse(poll.closesAt) : now + 7 * DAY_MS, timeZone),
  options: poll
    ? poll.options.map(({ id, votes, text }) => ({ key: id, id, votes, text: formTexts(text) }))
    : [newOption(), newOption()]
});

const textsOf = (texts: FormTexts): PollTexts | null => {
  const filled = pollLanguages.flatMap((each) =>
    texts[each].trim() ? [[each, texts[each].trim()]] : []
  );
  return texts.en.trim() ? (Object.fromEntries(filled) as PollTexts) : null;
};

/** What the form sends, or null while something is missing. A time left as it was stays exact. */
export const inputOf = (
  form: PollForm,
  poll: Poll | null,
  timeZone: string | undefined
): PollInput | null => {
  const timeOf = (value: string, before?: string): number =>
    before !== undefined && toLocalInput(Date.parse(before), timeZone) === value
      ? Date.parse(before)
      : fromLocalInput(value, timeZone);
  const title = textsOf(form.title);
  const opensAt = timeOf(form.opensAt, poll?.opensAt);
  const closesAt = timeOf(form.closesAt, poll?.closesAt);
  const options = form.options.flatMap(({ id, text }) => {
    const texts = textsOf(text);
    return texts ? [{ ...(id === null ? {} : { id }), text: texts }] : [];
  });
  const complete =
    title !== null &&
    closesAt > opensAt &&
    options.length === form.options.length &&
    options.length >= MIN_OPTIONS;
  return complete
    ? {
        title,
        opensAt: new Date(opensAt).toISOString(),
        closesAt: new Date(closesAt).toISOString(),
        options
      }
    : null;
};

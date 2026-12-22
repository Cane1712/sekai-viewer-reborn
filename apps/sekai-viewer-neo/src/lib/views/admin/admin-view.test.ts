// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const account = vi.hoisted(() => ({
  enabled: true,
  profile: null as { sub: string } | null,
  signIn: vi.fn()
}));
vi.mock("#lib/account/account.svelte.js", () => ({ account }));
vi.mock("#lib/i18n/context.js", () => ({
  useText: () => () => ({ locale: "en", t: (key: string) => key, f: (key: string) => key })
}));
window.matchMedia = vi.fn(() => ({ matches: false, addEventListener: vi.fn() })) as never;
const { supporter } = await import("#lib/account/supporter.svelte.js");
const { default: AdminView } = await import("./AdminView.svelte");

const at = "2026-12-22T00:00:00.000Z";
const ticket = (id: string, more: object = {}) => ({
  id,
  source: "kofi",
  level: 2,
  days: 31,
  state: "unused",
  createdAt: at,
  until: "2027-12-22T00:00:00.000Z",
  sentAt: null,
  hasCode: false,
  ...more
});

type Answer = { status?: number; body: unknown };
let answers: Record<string, Answer>;
const fetch = vi.fn(async (url: string, init: RequestInit) => {
  const path = url.replace("/api/account/", "");
  const { status = 200, body } = answers[path] ?? { status: 502, body: {} };
  void init;
  return new Response(JSON.stringify(body), { status });
});
const sent = (path: string): unknown[] =>
  fetch.mock.calls
    .filter(([url]) => url === `/api/account/admin/${path}`)
    .map(([, init]) => (init.body ? JSON.parse(init.body as string) : null));

beforeEach(() => {
  answers = {
    "admin/tickets/undelivered": { body: { tickets: [] } },
    "admin/actions": { body: { actions: [] } }
  };
  fetch.mockClear();
  vi.stubGlobal("fetch", fetch);
  account.profile = { sub: "u1" };
  supporter.follow({ sub: "u1", token: async () => "t" });
});
afterEach(() => {
  cleanup();
  supporter.leave();
  vi.unstubAllGlobals();
});

const button = (name: string) => screen.findByRole("button", { name });
const find = async (query: string): Promise<void> => {
  await fireEvent.input(await screen.findByLabelText("admin.find.field"), {
    target: { value: query }
  });
  await press("admin.find.go");
};
const press = async (name: string): Promise<void> =>
  void (await fireEvent.click(await button(name)));

describe("the admin page", () => {
  it("offers to sign in, and tells anyone without the role that it is for admins", async () => {
    account.profile = null;
    render(AdminView);
    await button("account.signIn");
    cleanup();

    account.profile = { sub: "u1" };
    answers["admin/tickets/undelivered"] = { status: 403, body: { code: "NOT_ADMIN" } };
    render(AdminView);
    expect(await screen.findByText("admin.notAdmin")).toBeTruthy();
    expect(screen.queryByText("admin.newTicket")).toBeNull();
  });

  it("asks again after a failure", async () => {
    const good = answers["admin/tickets/undelivered"];
    answers["admin/tickets/undelivered"] = { status: 502, body: {} };
    render(AdminView);
    const retry = await button("support.link.retry");
    answers["admin/tickets/undelivered"] = good;
    await fireEvent.click(retry);
    await button("admin.issue");
  });

  it("makes a code for a payer who got none", async () => {
    answers["admin/tickets/undelivered"] = { body: { tickets: [ticket("t1", { payer: "tx-1" })] } };
    answers["admin/tickets/t1/code"] = { body: { code: "CODE-1" } };
    render(AdminView);
    expect(await screen.findByText(/tx-1/)).toBeTruthy();
    await press("support.ticket.newCode");
    expect(await screen.findByText("CODE-1")).toBeTruthy();
    // It asks before it replaces that one.
    await press("support.ticket.newCode");
    await screen.findByText("support.ticket.newCodeAsk");
    expect(sent("tickets/t1/code")).toHaveLength(1);
  });

  it("finds support, takes a ticket back and ends a membership, asking first", async () => {
    const key = "k".repeat(64);
    answers["admin/support/find"] = {
      body: {
        tickets: [ticket("t1", { state: "used" }), ticket("t2", { state: "revoked" })],
        members: [{ key, level: 3, until: "2027-01-22T00:00:00.000Z" }]
      }
    };
    answers["admin/tickets/t1/revoke"] = { body: null };
    answers["admin/members/end"] = { body: null };
    render(AdminView);
    await fireEvent.input(await screen.findByLabelText("admin.find.field"), {
      target: { value: " a@b.test " }
    });
    await press("admin.find.go");
    await waitFor(() => expect(sent("support/find")).toEqual([{ query: "a@b.test" }]));

    // Only the ticket in use can be taken back.
    await press("admin.revoke");
    expect(sent("tickets/t1/revoke")).toHaveLength(0);
    await press("admin.revoke");
    await waitFor(() => expect(screen.getAllByText(/state\.revoked/)).toHaveLength(2));

    await press("admin.end");
    await press("admin.end");
    await waitFor(() => expect(sent("members/end")).toEqual([{ key }]));
    expect(await screen.findByText("admin.ticket.state.ended")).toBeTruthy();
  });

  it("makes a ticket by hand", async () => {
    answers["admin/tickets"] = { body: { id: "t9", code: "CODE-9" } };
    render(AdminView);
    await fireEvent.click(await screen.findByRole("radio", { name: "Lv. 3" }));
    await fireEvent.input(screen.getByLabelText("admin.days"), { target: { value: "0" } });
    expect((await button("admin.issue")).hasAttribute("disabled")).toBe(true);
    await fireEvent.input(screen.getByLabelText("admin.days"), { target: { value: "62" } });
    await fireEvent.input(screen.getByLabelText("admin.note"), { target: { value: "Patreon" } });
    await press("admin.issue");
    expect(await screen.findByText("CODE-9")).toBeTruthy();
    expect(sent("tickets")).toEqual([{ level: 3, days: 62, note: "Patreon" }]);
  });

  it("shows what was changed, by whom", async () => {
    answers["admin/actions"] = {
      body: {
        actions: [
          { id: "2", at, name: "miku", action: "ticket.issue", details: { level: 2, note: "Rin" } },
          { id: "1", at, name: null, action: "something.new", details: {} }
        ]
      }
    };
    render(AdminView);
    await fireEvent.click(await screen.findByRole("tab", { name: "admin.records" }));
    const [first, second] = (await screen.findByText(/miku/)).closest("ul")!.children;
    expect(within(first as HTMLElement).getByText("Lv. 2 · Rin")).toBeTruthy();
    expect(within(second as HTMLElement).getByText("something.new")).toBeTruthy();
  });

  it("never leaves the code of the ticket before when the next one fails", async () => {
    answers["admin/tickets"] = { body: { id: "t9", code: "CODE-9" } };
    render(AdminView);
    await press("admin.issue");
    await screen.findByText("CODE-9");
    await waitFor(() => expect(document.activeElement?.textContent).toContain("share.copy"));
    answers["admin/tickets"] = { status: 502, body: {} };
    await press("admin.issue");
    await screen.findByRole("alert");
    expect(screen.queryByText("CODE-9")).toBeNull();
  });

  it("shows what was done to a ticket in both lists that hold it", async () => {
    answers["admin/tickets/undelivered"] = { body: { tickets: [ticket("t1")] } };
    answers["admin/support/find"] = { body: { tickets: [ticket("t1")], members: [] } };
    answers["admin/tickets/t1/code"] = { body: { code: "CODE-1" } };
    answers["admin/tickets/t1/revoke"] = { body: null };
    render(AdminView);
    await find("a@b.test");
    await waitFor(() => expect(screen.getAllByText(/state\.unused/)).toHaveLength(2));
    const row = (index: number) =>
      within(screen.getAllByText(/state\.(unused|revoked)/)[index]!.closest("li")!);
    const pressIn = (index: number, name: string) => {
      const pressed = row(index).getByRole("button", { name });
      pressed.focus();
      return fireEvent.click(pressed);
    };

    await pressIn(0, "support.ticket.newCode");
    await waitFor(() => expect(screen.getAllByText("CODE-1")).toHaveLength(2));
    // The other row asks before it ends that code.
    await pressIn(1, "support.ticket.newCode");
    expect(sent("tickets/t1/code")).toHaveLength(1);
    await pressIn(1, "settings.data.cancel");

    await pressIn(1, "admin.revoke");
    row(1).getByText("admin.revokeAskUnused");
    await pressIn(1, "admin.revoke");
    await waitFor(() => expect(screen.getAllByText(/state\.revoked/)).toHaveLength(2));
    expect(screen.queryByText("CODE-1")).toBeNull();
    expect(document.activeElement?.textContent).toContain("state.revoked");
  });

  it("drops a code once its ticket is found used", async () => {
    answers["admin/support/find"] = { body: { tickets: [ticket("t1")], members: [] } };
    answers["admin/tickets/t1/code"] = { body: { code: "CODE-1" } };
    render(AdminView);
    await find("a@b.test");
    await press("support.ticket.newCode");
    await screen.findByText("CODE-1");
    answers["admin/support/find"] = {
      body: { tickets: [ticket("t1", { state: "used" })], members: [] }
    };
    await find("a@b.test");
    await screen.findByText(/state\.used/);
    expect(screen.queryByText("CODE-1")).toBeNull();
  });

  it("clears what it found when the next search fails", async () => {
    answers["admin/support/find"] = { body: { tickets: [ticket("t1")], members: [] } };
    render(AdminView);
    await find("a@b.test");
    await screen.findByText(/state\.unused/);
    answers["admin/support/find"] = { status: 502, body: {} };
    await find("c@d.test");
    await screen.findByRole("alert");
    expect(screen.queryByText(/state\.unused/)).toBeNull();
  });

  it("offers nothing more on what has changed elsewhere", async () => {
    const nothing = { status: 404, body: { code: "NOTHING_TO_CHANGE" } };
    answers["admin/support/find"] = {
      body: {
        tickets: [ticket("t1")],
        members: [{ key: "k".repeat(64), level: 3, until: "2027-01-22T00:00:00.000Z" }]
      }
    };
    answers["admin/tickets/t1/code"] = nothing;
    answers["admin/members/end"] = nothing;
    render(AdminView);
    await find("a@b.test");
    await press("support.ticket.newCode");
    await screen.findByText("admin.problem.gone");
    expect(screen.queryByRole("button", { name: "admin.revoke" })).toBeNull();
    await press("admin.end");
    await press("admin.end");
    await waitFor(() => expect(screen.getAllByText("admin.problem.gone")).toHaveLength(2));
    expect(screen.queryByRole("button", { name: "admin.end" })).toBeNull();
  });

  it("makes a poll in several languages", async () => {
    const poll = {
      id: "p1",
      title: { en: "What next?" },
      opensAt: at,
      closesAt: "2027-01-01T00:00:00.000Z",
      options: [
        { id: "a", text: { en: "A" }, votes: 0 },
        { id: "b", text: { en: "B" }, votes: 0 }
      ]
    };
    answers["admin/polls"] = { body: { polls: [poll] } };
    answers["admin/polls/p1"] = { body: poll };
    render(AdminView);
    await fireEvent.click(await screen.findByRole("tab", { name: "admin.polls" }));
    await screen.findByText("What next?");
    const type = (label: string, value: string) =>
      fireEvent.input(screen.getByLabelText(label), { target: { value } });

    await press("admin.poll.new");
    expect(document.activeElement).toBe(screen.getByLabelText("admin.poll.title"));
    await type("admin.poll.title", "Q");
    await fireEvent.click(screen.getByRole("radio", { name: "日本語" }));
    await type("admin.poll.title", "問");
    await fireEvent.click(screen.getByRole("radio", { name: "EN" }));
    const [first, second] = screen.getAllByLabelText("admin.poll.option");
    await fireEvent.input(first!, { target: { value: "One" } });
    expect((await button("admin.poll.save")).hasAttribute("disabled")).toBe(true);
    await fireEvent.input(second!, { target: { value: "Two" } });
    // The list and the new poll come from the same path here.
    answers["admin/polls"] = { body: { ...poll, polls: [poll] } };
    await press("admin.poll.save");
    await waitFor(() => expect(sent("polls").filter(Boolean)).toHaveLength(1));
    expect(sent("polls").find(Boolean)).toMatchObject({
      title: { en: "Q", ja: "問" },
      options: [{ text: { en: "One" } }, { text: { en: "Two" } }]
    });
    await waitFor(() => expect(document.activeElement?.textContent).toContain("admin.poll.new"));
  });

  it("asks before it deletes a poll, and offers no delete once it has votes", async () => {
    const poll = (id: string, votes: number) => ({
      id,
      title: { en: `Question ${id}` },
      opensAt: at,
      closesAt: "2027-01-01T00:00:00.000Z",
      options: ["a", "b"].map((each) => ({ id: `${id}${each}`, text: { en: each }, votes }))
    });
    answers["admin/polls"] = { body: { polls: [poll("p1", 0), poll("p2", 1)] } };
    answers["admin/polls/p1"] = { body: null };
    render(AdminView);
    await fireEvent.click(await screen.findByRole("tab", { name: "admin.polls" }));
    const [first, second] = await screen.findAllByRole("button", { name: "admin.poll.edit" });
    await fireEvent.click(second!);
    expect(screen.queryByRole("button", { name: "admin.poll.delete" })).toBeNull();
    await fireEvent.click(first!);
    await press("admin.poll.delete");
    expect(sent("polls/p1")).toHaveLength(0);
    await press("admin.poll.delete");
    await waitFor(() => expect(sent("polls/p1")).toHaveLength(1));
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "admin.poll.save" })).toBeNull()
    );
  });

  it("sends a new poll once, and looks for it when the answer was lost", async () => {
    answers["admin/polls"] = { body: { polls: [] } };
    render(AdminView);
    await fireEvent.click(await screen.findByRole("tab", { name: "admin.polls" }));
    await press("admin.poll.new");
    const type = (field: HTMLElement, value: string) =>
      fireEvent.input(field, { target: { value } });
    await type(screen.getByLabelText("admin.poll.title"), "Q");
    for (const field of screen.getAllByLabelText("admin.poll.option")) await type(field, "O");

    // The form stays as it is while another tab is open.
    await fireEvent.click(screen.getByRole("tab", { name: "admin.records" }));
    await fireEvent.click(screen.getByRole("tab", { name: "admin.polls" }));
    expect(screen.getByLabelText<HTMLInputElement>("admin.poll.title").value).toBe("Q");

    answers["admin/polls"] = { status: 502, body: {} };
    const reads = () => sent("polls").filter((body) => body === null).length;
    const before = reads();
    await press("admin.poll.save");
    await waitFor(() => expect(reads()).toBe(before + 1));

    const poll = {
      id: "p1",
      title: { en: "Q" },
      opensAt: at,
      closesAt: "2027-01-01T00:00:00.000Z",
      options: ["a", "b"].map((id) => ({ id, text: { en: "O" }, votes: 0 }))
    };
    answers["admin/polls"] = { body: poll };
    await press("admin.poll.save");
    // Closed with the answer, not after the list was read again.
    await screen.findByRole("button", { name: "admin.poll.edit" });
    expect(screen.queryByRole("button", { name: "admin.poll.save" })).toBeNull();
  });

  it("reads the record again after a change that was still under way", async () => {
    let answer = (): void => {};
    fetch.mockImplementationOnce(async () => Response.json({ tickets: [] }));
    render(AdminView);
    await button("admin.issue");
    fetch.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          answer = () => resolve(Response.json({ id: "t9", code: "CODE-9" }));
        })
    );
    await press("admin.issue");
    await fireEvent.click(screen.getByRole("tab", { name: "admin.records" }));
    await waitFor(() => expect(sent("actions")).toHaveLength(1));
    answer();
    await waitFor(() => expect(sent("actions")).toHaveLength(2));
  });

  it("closes the form of a poll that is gone", async () => {
    const poll = {
      id: "p1",
      title: { en: "Q" },
      opensAt: at,
      closesAt: "2027-01-01T00:00:00.000Z",
      options: ["a", "b"].map((id) => ({ id, text: { en: "O" }, votes: 0 }))
    };
    answers["admin/polls"] = { body: { polls: [poll] } };
    render(AdminView);
    await fireEvent.click(await screen.findByRole("tab", { name: "admin.polls" }));
    await press("admin.poll.edit");
    await press("admin.poll.delete");
    answers["admin/polls"] = { body: { polls: [] } };
    // Its answer is lost: `admin/polls/p1` has none here.
    await press("admin.poll.delete");
    await waitFor(async () =>
      expect((await button("admin.poll.new")).hasAttribute("disabled")).toBe(false)
    );
  });

  it("hides a supporter and shows them again, but not one who hid themselves", async () => {
    const row = (key: string, name: string, hidden: string | null) => ({
      key,
      name,
      level: 4,
      sites: ["patreon"],
      avatar: null,
      hidden
    });
    const listed = (hidden: string | null) => ({
      body: { supporters: [row("k1", "Miku", hidden), row("k2", "Rin", "self")] }
    });
    answers["admin/supporters"] = listed(null);
    answers["admin/supporters/hidden"] = { body: {} };
    render(AdminView);
    await fireEvent.click(await screen.findByRole("tab", { name: "admin.supporters" }));
    const hide = await button("admin.supporters.hide");
    expect(screen.queryByRole("button", { name: "admin.supporters.show" })).toBeNull();
    screen.getByText("admin.supporters.hiddenSelf");

    answers["admin/supporters"] = listed("owner");
    await fireEvent.click(hide);
    await screen.findByText("admin.supporters.hidden");
    answers["admin/supporters"] = listed(null);
    await press("admin.supporters.show");
    await waitFor(() =>
      expect(sent("supporters/hidden")).toEqual([
        { key: "k1", hidden: true },
        { key: "k1", hidden: false }
      ])
    );

    // The change stays on screen when the list cannot be read after it.
    const again = await button("admin.supporters.hide");
    await waitFor(() => expect(again.hasAttribute("disabled")).toBe(false));
    delete answers["admin/supporters"];
    await fireEvent.click(again);
    await button("support.link.retry");
    screen.getByText("admin.supporters.hidden");

    // Changed elsewhere since: the list says how.
    answers["admin/supporters"] = listed(null);
    answers["admin/supporters/hidden"] = { status: 404, body: { code: "NOTHING_TO_CHANGE" } };
    await press("admin.supporters.show");
    await button("admin.supporters.hide");
    expect(screen.queryByRole("button", { name: "support.link.retry" })).toBeNull();
  });
});

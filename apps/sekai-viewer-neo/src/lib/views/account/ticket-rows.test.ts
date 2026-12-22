// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const supporter = vi.hoisted(() => ({
  useTicket: vi.fn(),
  ticketCode: vi.fn(),
  redeem: vi.fn()
}));
vi.mock("#lib/account/supporter.svelte.js", () => ({
  supporter,
  problemOf: (error: Error) => error.message,
  problemKey: (code: string) => `problem ${code}`
}));
vi.mock("#lib/i18n/context.js", () => ({
  useText: () => () => ({ locale: "en", t: (key: string) => key, f: (key: string) => key })
}));

const { default: TicketRow } = await import("./TicketRow.svelte");
const { default: RedeemRow } = await import("./RedeemRow.svelte");

const { focusIsFree } = await import("./row-steps.svelte.js");

const ticket = {
  id: "t1",
  level: 2 as const,
  days: 31,
  expiresAt: "2027-12-22T00:00:00.000Z",
  hasCode: false
};

beforeEach(() => {
  for (const each of Object.values(supporter)) each.mockReset().mockResolvedValue(undefined);
});
afterEach(cleanup);

const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

describe("TicketRow", () => {
  it("asks before it uses the ticket", async () => {
    const onused = vi.fn();
    render(TicketRow, { ticket, onused });
    await press("support.ticket.use");
    expect(supporter.useTicket).not.toHaveBeenCalled();
    supporter.useTicket.mockRejectedValueOnce(new Error(""));
    await press("support.ticket.use");
    expect((await screen.findByRole("alert")).textContent).toBe("problem ");
    expect(onused).not.toHaveBeenCalled();
    await press("support.ticket.use");
    expect(supporter.useTicket).toHaveBeenLastCalledWith("t1");
    await waitFor(() => expect(onused).toHaveBeenCalledTimes(1));
  });

  it("shows a code to copy", async () => {
    supporter.ticketCode.mockResolvedValue("7K3M-9QXA-2B4C-HJ5T");
    const writeText = vi.fn().mockRejectedValueOnce(new Error("x")).mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    render(TicketRow, { ticket, onused: vi.fn() });
    await press("support.ticket.code");
    expect(await screen.findByText("7K3M-9QXA-2B4C-HJ5T")).toBeTruthy();
    await press("share.copy");
    await press(await screen.findByText("share.copyFailed").then((each) => each.textContent ?? ""));
    expect(await screen.findByText("share.copied")).toBeTruthy();
    expect(writeText).toHaveBeenLastCalledWith("7K3M-9QXA-2B4C-HJ5T");
    vi.unstubAllGlobals();
  });

  it("asks before it replaces a code, and never shows one that may be dead", async () => {
    const row = { onused: vi.fn(), ticket };
    supporter.ticketCode.mockResolvedValueOnce("CODE-1").mockRejectedValueOnce(new Error(""));
    const { rerender } = render(TicketRow, row);
    await press("support.ticket.code");
    expect(await screen.findByText("CODE-1")).toBeTruthy();
    await rerender({ ...row, ticket: { ...ticket, hasCode: true } });
    await press("support.ticket.newCode");
    expect(supporter.ticketCode).toHaveBeenCalledTimes(1);
    expect(screen.getByText("CODE-1")).toBeTruthy();
    await press("support.ticket.newCode");
    await screen.findByRole("alert");
    expect(screen.queryByText("CODE-1")).toBeNull();
  });

  it("keeps the code, and the focus on the button that asked, after Cancel", async () => {
    supporter.ticketCode.mockResolvedValue("CODE-1");
    render(TicketRow, { ticket, onused: vi.fn() });
    await press("support.ticket.code");
    await screen.findByText("CODE-1");
    await press("support.ticket.use");
    await waitFor(() => expect(document.activeElement?.textContent).toBe("settings.data.cancel"));
    await press("settings.data.cancel");
    expect(screen.getByText("CODE-1")).toBeTruthy();
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole("button", { name: "support.ticket.use" })
      )
    );
  });

  it("bears its row closing before the answer", async () => {
    let answer: () => void = () => {};
    supporter.useTicket.mockReturnValue(new Promise<void>((resolve) => (answer = resolve)));
    const other = document.body.appendChild(document.createElement("button"));
    const onused = vi.fn();
    const { unmount } = render(TicketRow, { ticket, onused });
    await press("support.ticket.use");
    await press("support.ticket.use");
    unmount();
    other.focus();
    answer();
    await waitFor(() => expect(onused).toHaveBeenCalled());
    expect(focusIsFree(null)).toBe(false);
    other.remove();
  });

  it("offers nothing more for a ticket that is gone", async () => {
    supporter.useTicket.mockRejectedValue(new Error("UNKNOWN_TICKET"));
    render(TicketRow, { ticket, onused: vi.fn() });
    await press("support.ticket.use");
    await press("support.ticket.use");
    expect((await screen.findByRole("alert")).textContent).toBe("problem UNKNOWN_TICKET");
    expect(screen.queryAllByRole("button")).toEqual([]);
  });
});

describe("RedeemRow", () => {
  it("redeems a code, keeping a refused one to correct", async () => {
    const onused = vi.fn();
    render(RedeemRow, { onused });
    const field = screen.getByLabelText<HTMLInputElement>("support.ticket.field");
    const redeem = screen.getByRole<HTMLButtonElement>("button", { name: "support.ticket.redeem" });
    expect(redeem.disabled).toBe(true);
    await fireEvent.input(field, { target: { value: " 7k3m " } });
    supporter.redeem.mockRejectedValueOnce(new Error("INVALID_TICKET_CODE"));
    await press("support.ticket.redeem");
    expect((await screen.findByRole("alert")).textContent).toBe("problem INVALID_TICKET_CODE");
    expect(field.value).toBe(" 7k3m ");
    await press("support.ticket.redeem");
    await waitFor(() => expect(onused).toHaveBeenCalledTimes(1));
    expect(supporter.redeem).toHaveBeenLastCalledWith("7k3m");
    expect(field.value).toBe("");
  });
});

import { render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Countdown from "./Countdown.svelte";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("Countdown", () => {
  it("restarts the clock for a new end time after the first one passed", async () => {
    const onend = vi.fn();
    const view = render(Countdown, { to: Date.now() + 1_000, onend });
    await vi.advanceTimersByTimeAsync(1_000);
    expect(onend).toHaveBeenCalledOnce();
    expect(screen.queryByRole("timer")).toBeNull();

    await view.rerender({ to: Date.now() + 10_000 });
    await tick();
    expect(screen.getByRole("timer").textContent).toContain("10 Seconds");
    await vi.advanceTimersByTimeAsync(3_000);
    expect(screen.getByRole("timer").textContent).toContain("7 Seconds");
    await vi.advanceTimersByTimeAsync(7_000);
    expect(screen.queryByRole("timer")).toBeNull();
    expect(onend).toHaveBeenCalledTimes(2);
    expect(vi.getTimerCount()).toBe(0);
  });
});

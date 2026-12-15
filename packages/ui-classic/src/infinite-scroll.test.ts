import { fireEvent, render, screen } from "@testing-library/svelte";
import { createRawSnippet } from "svelte";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import InfiniteScroll from "./InfiniteScroll.svelte";

// Like a real observer, the fake reports on every target it starts observing, asynchronously, with
// the sentinel's state at that later moment; `inView` stands in for the layout.
let inView = false;
let observers: FakeIntersectionObserver[] = [];

class FakeIntersectionObserver {
  private connected = true;
  constructor(private readonly callback: (entries: { isIntersecting: boolean }[]) => void) {
    observers.push(this);
  }
  report(): void {
    if (this.connected) this.callback([{ isIntersecting: inView }]);
  }
  observe(): void {
    setTimeout(() => this.report(), 0);
  }
  unobserve(): void {}
  disconnect(): void {
    this.connected = false;
  }
}

const scrollIntoView = (): void => {
  inView = true;
  for (const observer of observers) observer.report();
};

beforeEach(() => {
  inView = false;
  observers = [];
  vi.stubGlobal("IntersectionObserver", FakeIntersectionObserver);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const settle = async (): Promise<void> => {
  for (let i = 0; i < 10; i++) await new Promise<void>((resolve) => setTimeout(resolve, 0));
};

it("keeps loading while the sentinel stays in view", async () => {
  const onload = vi.fn(() =>
    onload.mock.calls.length < 3 ? Promise.resolve() : new Promise<void>(() => {})
  );
  render(InfiniteScroll, { onload, hasMore: true });
  scrollIntoView();
  await settle();
  expect(onload).toHaveBeenCalledTimes(3);
});

it("stops when the appended rows push the sentinel out of view", async () => {
  const onload = vi.fn(() => {
    if (onload.mock.calls.length > 5) return new Promise<void>(() => {});
    inView = false;
    return Promise.resolve();
  });
  render(InfiniteScroll, { onload, hasMore: true });
  scrollIntoView();
  await settle();
  expect(onload).toHaveBeenCalledTimes(1);
});

it("asks for no more pages once destroyed, even with a load in flight", async () => {
  let finish!: () => void;
  const onload = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
  const { unmount } = render(InfiniteScroll, { onload, hasMore: true });
  scrollIntoView();
  expect(onload).toHaveBeenCalledTimes(1);

  unmount();
  finish();
  await settle();
  expect(onload).toHaveBeenCalledTimes(1);
});

it("reports a failed load once and pauses until the sentinel comes back into view", async () => {
  const failure = new Error("offline");
  const onload = vi.fn(() =>
    onload.mock.calls.length === 1 ? Promise.reject(failure) : new Promise<void>(() => {})
  );
  const onerror = vi.fn();
  render(InfiniteScroll, { onload, onerror, hasMore: true });
  scrollIntoView();
  await settle();
  scrollIntoView();
  await settle();
  expect(onload).toHaveBeenCalledTimes(1);
  expect(onerror).toHaveBeenCalledExactlyOnceWith(failure);

  inView = false;
  for (const observer of observers) observer.report();
  scrollIntoView();
  await settle();
  expect(onload).toHaveBeenCalledTimes(2);
});

it("loads again when the failed snippet's retry is called", async () => {
  const onload = vi.fn(() =>
    onload.mock.calls.length === 1 ? Promise.reject(new Error("offline")) : Promise.resolve()
  );
  const failed = createRawSnippet((retry: () => () => void) => ({
    render: () => `<button type="button">Retry</button>`,
    setup: (button) => button.addEventListener("click", () => retry()())
  }));
  render(InfiniteScroll, { onload, failed, hasMore: true });
  scrollIntoView();
  await settle();
  expect(onload).toHaveBeenCalledTimes(1);

  inView = false;
  await fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  await settle();
  expect(onload).toHaveBeenCalledTimes(2);
  expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
});

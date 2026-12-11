import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import ListPager from "./ListPager.svelte";

const labels = {
  navigation: "Pages",
  previous: "Previous",
  next: "Next",
  position: (page: number, totalPages: number | null) =>
    totalPages === null ? `Page ${page}` : `Page ${page} of ${totalPages}`
};
const hrefFor = (page: number) => `/cards/jp?page=${page}`;

afterEach(() => cleanup());

describe("ListPager", () => {
  it("links the neighbouring pages and names the current one", () => {
    render(ListPager, { page: 10, totalPages: 20, hasNext: true, hrefFor, labels });

    const nav = screen.getByRole("navigation", { name: "Pages" });
    expect(screen.getByRole("link", { name: "Previous" }).getAttribute("href")).toBe(
      "/cards/jp?page=9"
    );
    expect(screen.getByRole("link", { name: "Next" }).getAttribute("href")).toBe(
      "/cards/jp?page=11"
    );
    expect(within(nav).getByText("Page 10 of 20")).toBeTruthy();
  });

  it("disables Previous on the first page and Next on the last", () => {
    render(ListPager, { page: 1, totalPages: 3, hasNext: true, hrefFor, labels });
    expect(screen.queryByRole("link", { name: "Previous" })).toBeNull();
    expect(screen.getByRole("button", { name: "Previous" }).hasAttribute("disabled")).toBe(true);
    expect(screen.getByRole("link", { name: "Next" })).toBeTruthy();
    cleanup();

    render(ListPager, { page: 3, totalPages: 3, hasNext: false, hrefFor, labels });
    expect(screen.getByRole("link", { name: "Previous" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Next" })).toBeNull();
  });

  it("uses hasNext when the page count is unknown", () => {
    render(ListPager, { page: 2, totalPages: null, hasNext: true, hrefFor, labels });
    expect(screen.getByRole("link", { name: "Next" })).toBeTruthy();
    expect(screen.getByText("Page 2")).toBeTruthy();
  });

  it("leads back to the last page from past the end", () => {
    render(ListPager, { page: 99, totalPages: 10, hasNext: false, hrefFor, labels });
    expect(screen.getByRole("link", { name: "Previous" }).getAttribute("href")).toBe(
      "/cards/jp?page=10"
    );
    expect(screen.queryByRole("link", { name: "Next" })).toBeNull();
  });

  it("shows a single page with both steps disabled, like Game news", () => {
    render(ListPager, { page: 1, totalPages: 1, hasNext: false, hrefFor, labels });
    expect(screen.getByText("Page 1 of 1")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Previous" }).hasAttribute("disabled")).toBe(true);
    expect(screen.getByRole("button", { name: "Next" }).hasAttribute("disabled")).toBe(true);
  });

  it("uses buttons that report the page when the list pages in place", async () => {
    const onPageChange = vi.fn();
    render(ListPager, { page: 2, totalPages: 3, onPageChange, labels });
    expect(screen.queryByRole("link")).toBeNull();
    await fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await fireEvent.click(screen.getByRole("button", { name: "Previous" }));
    expect(onPageChange.mock.calls).toEqual([[3], [1]]);
  });
});

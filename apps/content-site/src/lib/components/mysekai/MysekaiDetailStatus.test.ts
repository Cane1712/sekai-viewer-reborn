import { cleanup, render, screen } from "@testing-library/svelte";
import { afterEach, describe, expect, it } from "vitest";
import MysekaiDetailStatus from "./MysekaiDetailStatus.svelte";

afterEach(cleanup);

const labels = {
  loadingLabel: "Loading details...",
  notFoundLabel: "Not here.",
  errorLabel: "Failed."
};

describe("MysekaiDetailStatus", () => {
  it("shows the material skeleton: the hero frame without facts and one tile panel", () => {
    render(MysekaiDetailStatus, { status: "loading", kind: "material", ...labels });

    const status = screen.getByRole("status", { name: "Loading details..." });
    expect(status.getAttribute("aria-busy")).toBe("true");
    const skeleton = screen.getByTestId("detail-skeleton");
    expect(skeleton.getAttribute("aria-hidden")).toBe("true");
    expect(screen.queryByTestId("detail-skeleton-facts")).toBeNull();
    expect(screen.getByTestId("detail-hero-frame").className).toMatch(
      /\bsize-40\b.*\blg:size-44\b/
    );
    expect(skeleton.querySelectorAll(".content-card-shell.rounded-2xl")).toHaveLength(1);
    expect(skeleton.querySelectorAll(".aspect-square.rounded-xl")).toHaveLength(6);
  });

  it("matches the costume and furniture fact rows", () => {
    const { unmount } = render(MysekaiDetailStatus, {
      status: "loading",
      kind: "costume",
      ...labels
    });
    const costumeFacts = screen.getByTestId("detail-skeleton-facts");
    expect(costumeFacts.children).toHaveLength(3);
    expect(costumeFacts.className).toContain("sm:grid-cols-3");
    unmount();

    render(MysekaiDetailStatus, { status: "loading", kind: "fixture", ...labels });
    const fixtureFacts = screen.getByTestId("detail-skeleton-facts");
    expect(fixtureFacts.children).toHaveLength(4);
    expect(fixtureFacts.className).toContain("md:grid-cols-4");
  });

  it("shows the error and not-found messages", () => {
    const { unmount } = render(MysekaiDetailStatus, {
      status: "error",
      kind: "fixture",
      ...labels
    });
    expect(screen.getByRole("status").textContent).toContain("Failed.");
    unmount();
    render(MysekaiDetailStatus, { status: "notFound", kind: "fixture", ...labels });
    expect(screen.getByRole("status").textContent).toContain("Not here.");
  });
});

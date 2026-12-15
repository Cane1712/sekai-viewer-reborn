import { render, screen } from "@testing-library/svelte";
import { expect, it } from "vitest";
import SkinToggle from "./skin-toggle.svelte";

const labels = { group: "Site appearance", classic: "Classic", reborn: "Reborn" };
const location = { pathname: "/card/jp/4", search: "?trained=1", hash: "" };

it("renders nothing when the classic skin is not configured", () => {
  const { container } = render(SkinToggle, { classicBaseUrl: "", location, labels });
  expect(container.querySelector("[data-skin-toggle]")).toBeNull();
});

it("links to the same page in the classic skin and marks Reborn as current", () => {
  render(SkinToggle, { classicBaseUrl: "/classic", location, labels });

  const group = screen.getByRole("group", { name: "Site appearance" });
  const classic = screen.getByRole("link", { name: "Classic" });
  expect(group.contains(classic)).toBe(true);
  expect(classic.getAttribute("href")).toBe("/classic/card/jp/4?trained=1");
  // A different build: the router must not try to handle or preload it.
  expect(classic.hasAttribute("data-sveltekit-reload")).toBe(true);
  expect(screen.getByText("Reborn").getAttribute("aria-current")).toBe("true");
});

it("hides the whole group, never only the current skin, at narrow widths", () => {
  render(SkinToggle, { classicBaseUrl: "/classic", location, labels, class: "max-sm:hidden" });

  // A hidden current segment would leave assistive technology a lone "Classic" link.
  const current = screen.getByText("Reborn");
  expect([...current.classList].filter((name) => name.endsWith("hidden"))).toEqual([]);
  expect(screen.getByRole("group", { name: "Site appearance" }).classList).toContain(
    "max-sm:hidden"
  );
});

it("follows the current page after the first render", async () => {
  const { rerender } = render(SkinToggle, { classicBaseUrl: "/classic", location, labels });

  await rerender({ location: { pathname: "/music/en/7", search: "?tab=mv", hash: "#lyrics" } });

  expect(screen.getByRole("link", { name: "Classic" }).getAttribute("href")).toBe(
    "/classic/music/en/7?tab=mv#lyrics"
  );
});

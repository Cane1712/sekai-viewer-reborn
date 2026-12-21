import { describe, expect, it } from "vitest";
import { rowClass } from "./row.js";

describe("rowClass", () => {
  it("is a 56 px surface row by default, without the link hover", () => {
    const c = rowClass().split(" ");
    expect(c).toEqual(expect.arrayContaining(["flex", "min-h-14", "bg-surf", "px-3", "py-2"]));
    expect(c).not.toContain("hover:text-hi");
  });

  it("maps md, lg and xl to 48, 56 and 64 px", () => {
    expect(rowClass("md")).toContain("min-h-12");
    expect(rowClass("lg")).toContain("min-h-14");
    expect(rowClass("xl")).toContain("min-h-16");
  });

  it("adds the hover color to a row that opens something", () => {
    expect(rowClass("md", true).split(" ")).toContain("hover:text-hi");
  });
});

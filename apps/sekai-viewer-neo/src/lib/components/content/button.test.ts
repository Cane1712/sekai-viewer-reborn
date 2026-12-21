import { describe, expect, it } from "vitest";
import { buttonClass } from "./button.js";

const classes = (value: unknown): string[] => (value as string[]).join(" ").split(" ");

describe("buttonClass", () => {
  it("is a 40 px secondary button by default", () => {
    const c = classes(buttonClass());
    expect(c).toEqual(
      expect.arrayContaining(["chamfer", "press", "min-h-10", "px-4", "bg-surf", "ring-line2"])
    );
    expect(c).not.toContain("bg-brand");
  });

  it("fills a primary button with the brand color", () => {
    const c = classes(buttonClass("primary"));
    expect(c).toEqual(expect.arrayContaining(["bg-brand", "text-brand-fg"]));
    expect(c).not.toContain("ring-line2");
  });

  it("sizes sm tight and lg at 44 px", () => {
    expect(classes(buttonClass("secondary", "sm"))).toEqual(
      expect.arrayContaining(["min-h-10", "px-3"])
    );
    expect(classes(buttonClass("primary", "lg"))).toEqual(
      expect.arrayContaining(["min-h-11", "px-5"])
    );
  });
});

import { describe, expect, it } from "vitest";
import { formatSiteVersionLabel } from "./site-version-label";

describe("formatSiteVersionLabel", () => {
  it("fills the version placeholder wherever the translation puts it", () => {
    expect(formatSiteVersionLabel("Current version {version}", "0.5.0")).toBe(
      "Current version 0.5.0"
    );
    expect(formatSiteVersionLabel("{version} is running", "0.5.0")).toBe("0.5.0 is running");
  });

  it("appends the version when the translation lacks the placeholder", () => {
    expect(formatSiteVersionLabel("Current version", "0.5.0")).toBe("Current version 0.5.0");
    expect(formatSiteVersionLabel("Current version ", "0.5.0")).toBe("Current version 0.5.0");
  });
});

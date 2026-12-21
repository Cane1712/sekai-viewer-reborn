import { describe, expect, it } from "vitest";
import { textLinkClass } from "./text-link.js";

describe("textLinkClass", () => {
  it("is a bold, highlighted text action that sits at the start of its block", () => {
    expect(textLinkClass.split(" ")).toEqual(
      expect.arrayContaining(["self-start", "text-sm", "font-bold", "text-hi", "hover:underline"])
    );
  });
});

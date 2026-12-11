// @vitest-environment node
import { createRawSnippet } from "svelte";
import { render } from "svelte/server";
import { describe, expect, it } from "vitest";
import DetailHeroStage from "./DetailHeroStage.svelte";

const children = createRawSnippet(() => ({ render: () => "<h1 id='stage-title'>Title</h1>" }));

describe("DetailHeroStage server render", () => {
  it("shows the backdrop art over the placeholder without waiting for hydration", () => {
    const { body } = render(DetailHeroStage, {
      props: {
        titleId: "stage-title",
        art: { backdrop: "https://assets.example.test/bg.webp" },
        children
      }
    });

    const image = /<img[^>]*src="https:\/\/assets\.example\.test\/bg\.webp"[^>]*>/.exec(body)?.[0];
    expect(image).toBeDefined();
    expect(image).toContain('fetchpriority="high"');
    expect(image).toContain("opacity-100");
    expect(image).not.toContain("opacity-0");
    // The placeholder stays under the visible image until it has loaded.
    expect(body).toContain("skeleton");
  });
});

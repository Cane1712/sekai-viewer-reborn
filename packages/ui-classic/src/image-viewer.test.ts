import { render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import { describe, expect, it, vi } from "vitest";
import ImageViewer from "./ImageViewer.svelte";

const images = [
  { src: "/a.webp", alt: "A" },
  { src: "/b.webp", alt: "B" }
];

describe("ImageViewer", () => {
  it("locks the page while it shows an image", async () => {
    const view = render(ImageViewer, { open: true, images });
    await tick();
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(document.body.style.overflow).toBe("hidden");
    view.unmount();
    expect(document.body.style.overflow).toBe("");
  });

  it("closes instead of locking the page when there is no image to show", async () => {
    const onclose = vi.fn();
    render(ImageViewer, { open: true, images: [], onclose });
    await tick();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.body.style.overflow).toBe("");
    expect(onclose).toHaveBeenCalledOnce();
  });

  it("closes and unlocks when the collection shrinks below the shown index", async () => {
    const onclose = vi.fn();
    const view = render(ImageViewer, { open: true, images, index: 1, onclose });
    await tick();
    expect(document.body.style.overflow).toBe("hidden");
    await view.rerender({ images: images.slice(0, 1) });
    await tick();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.body.style.overflow).toBe("");
    expect(onclose).toHaveBeenCalledOnce();
  });
});

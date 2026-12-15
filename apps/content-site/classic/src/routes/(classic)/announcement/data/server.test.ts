import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ loadAnnouncementList: vi.fn() }));
vi.mock("#classic/server/announcements.js", () => ({
  ANNOUNCEMENT_PAGE_SIZE: 30,
  loadAnnouncementList: mocks.loadAnnouncementList
}));

import { GET } from "./+server";

const request = () =>
  GET({
    url: new URL("https://content.example.test/classic/announcement/data?locale=ja")
  } as never);

const ready = { status: "ready", items: [], total: 0 };

describe("classic announcement data route", () => {
  beforeEach(() => vi.resetAllMocks());

  it("lets browsers keep a page in the requested language", async () => {
    mocks.loadAnnouncementList.mockResolvedValue(ready);
    const response = await request();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("public, max-age=300");
  });

  it.each([
    [
      "the English list stands in for the language",
      200,
      async ({ onIncomplete }: { onIncomplete: () => void }) => {
        onIncomplete();
        return ready;
      }
    ],
    ["announcements are not set up", 200, async () => ({ status: "unavailable" })],
    ["the list failed", 502, async () => ({ status: "error" })]
  ])("lets no one keep the answer when %s", async (_name, status, load) => {
    mocks.loadAnnouncementList.mockImplementation(load);
    const response = await request();
    expect(response.status).toBe(status);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });
});

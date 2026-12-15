import { describe, expect, it, vi } from "vitest";
import { TeamBuilderData } from "./client.js";

const unavailable = () => Response.json({ status: "unavailable", eventId: 5, cards: [] });

describe("TeamBuilderData", () => {
  it("asks again after an unavailable index and keeps the first one that loads", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(unavailable())
      .mockResolvedValueOnce(Response.json({ status: "available", characters: [], skills: [] }));
    const data = new TeamBuilderData("jp", fetcher);

    await expect(data.index()).rejects.toThrow();
    expect((await data.index()).status).toBe("available");
    expect((await data.index()).status).toBe("available");
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("asks again after unavailable event bonuses", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(unavailable())
      .mockResolvedValueOnce(Response.json({ status: "available", eventId: 5 }));
    const data = new TeamBuilderData("jp", fetcher);

    await expect(data.event(5)).rejects.toThrow();
    expect((await data.event(5)).status).toBe("available");
  });

  it("rejects unavailable card details so the team shows the error", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(unavailable());
    await expect(new TeamBuilderData("jp", fetcher).details([4])).rejects.toThrow();
  });
});

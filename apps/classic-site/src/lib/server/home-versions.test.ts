import { describe, expect, it, vi } from "vitest";
import { getRawVersionsUrl, loadMultiPlayVersion, loadMultiPlayVersions } from "./home-versions";

const HOUR = 60 * 60 * 1000;
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe("multiplayer versions", () => {
  it("reads each region's versions file from its diff repository", () => {
    expect(getRawVersionsUrl("jp")).toBe(
      "https://sekai-world.github.io/sekai-master-db-diff/versions.json"
    );
    expect(getRawVersionsUrl("tw")).toBe(
      "https://sekai-world.github.io/sekai-master-db-tc-diff/versions.json"
    );
  });

  it("answers the trimmed version and keeps it for an hour", async () => {
    const fetcher = vi.fn(async () => json({ multiPlayVersion: " 5.1.0 " }));
    const onFailure = vi.fn();
    expect(await loadMultiPlayVersion("jp", fetcher, 0, onFailure)).toBe("5.1.0");
    expect(fetcher).toHaveBeenCalledWith(getRawVersionsUrl("jp"), {
      signal: expect.any(AbortSignal)
    });
    expect(await loadMultiPlayVersion("jp", fetcher, HOUR - 1, onFailure)).toBe("5.1.0");
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(onFailure).not.toHaveBeenCalled();
    fetcher.mockResolvedValueOnce(json({ multiPlayVersion: "5.2.0" }));
    expect(await loadMultiPlayVersion("jp", fetcher, HOUR, onFailure)).toBe("5.2.0");
  });

  it("answers null without a failure for a file that lacks the version", async () => {
    const onFailure = vi.fn();
    const bodies = [{ multiPlayVersion: "  " }, { multiPlayVersion: 5 }, null, "text"];
    const fetcher = vi.fn(async () => json(bodies.shift()));
    // Each answer is kept a minute, so each read is a minute after the last.
    for (const minute of [0, 1, 2, 3]) {
      expect(await loadMultiPlayVersion("en", fetcher, minute * 60_000, onFailure)).toBeNull();
    }
    expect(fetcher).toHaveBeenCalledTimes(4);
    expect(onFailure).not.toHaveBeenCalled();
  });

  it("reports a failure for an unreachable file, also while it is cached", async () => {
    const onFailure = vi.fn();
    const failing = vi.fn(async () => json({}, 500));
    expect(await loadMultiPlayVersion("kr", failing, 0, onFailure)).toBeNull();
    expect(await loadMultiPlayVersion("kr", failing, 59_999, onFailure)).toBeNull();
    expect(failing).toHaveBeenCalledTimes(1);
    expect(onFailure).toHaveBeenCalledTimes(2);
    const throwing = vi.fn(async (): Promise<Response> => {
      throw new Error("offline");
    });
    expect(await loadMultiPlayVersion("kr", throwing, 60_000, onFailure)).toBeNull();
    expect(onFailure).toHaveBeenCalledTimes(3);
  });

  it("loads every region and never rejects", async () => {
    vi.useFakeTimers({ now: 100 * HOUR, toFake: ["Date"] });
    try {
      const fetcher = vi.fn(async (url: string | URL | Request) =>
        String(url).includes("-cn-") ? json({}, 404) : json({ multiPlayVersion: "6.0.0" })
      );
      const onFailure = vi.fn();
      expect(await loadMultiPlayVersions(fetcher as typeof fetch, onFailure)).toEqual({
        jp: "6.0.0",
        en: "6.0.0",
        tw: "6.0.0",
        kr: "6.0.0",
        cn: null
      });
      expect(onFailure).toHaveBeenCalledTimes(1);
      expect(await loadMultiPlayVersions(fetcher as typeof fetch)).toMatchObject({ jp: "6.0.0" });
    } finally {
      vi.useRealTimers();
    }
  });
});

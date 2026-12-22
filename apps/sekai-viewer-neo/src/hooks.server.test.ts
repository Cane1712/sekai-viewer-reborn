import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const env = vi.hoisted(() => ({ PAGE_CACHE: "true", ROBOTS_NOINDEX: "" }));
vi.mock("$app/env/private", () => ({
  get PAGE_CACHE() {
    return env.PAGE_CACHE;
  },
  get ROBOTS_NOINDEX() {
    return env.ROBOTS_NOINDEX;
  }
}));

import type { RequestEvent } from "@sveltejs/kit";
import { UI_LOCALE_HEAD_SCRIPT_PLACEHOLDER } from "@platform/i18n-runtime";
import { handle, handleError } from "./hooks.server.js";

type HandleInput = Parameters<typeof handle>[0];
type ErrorInput = Parameters<typeof handleError>[0];

const requestEvent = (
  routeId: string | null,
  options: { method?: string; locals?: App.Locals } = {}
) =>
  ({
    request: new Request("https://neo.test/", { method: options.method ?? "GET" }),
    route: { id: routeId },
    locals: options.locals ?? {},
    isDataRequest: false
  }) as unknown as RequestEvent;

const run = (
  event: RequestEvent,
  response: Response,
  render?: (chunk: (input: { html: string }) => string | undefined) => void
) =>
  handle({
    event,
    resolve: async (_event: RequestEvent, options?: { transformPageChunk?: unknown }) => {
      const transform = options?.transformPageChunk as
        ((input: { html: string; done: boolean }) => string) | undefined;
      render?.((input) => transform?.({ ...input, done: true }));
      return response;
    }
  } as unknown as HandleInput);

const html = () =>
  new Response("<!doctype html><p>page</p>", { headers: { "content-type": "text/html" } });

beforeEach(() => {
  env.PAGE_CACHE = "true";
  env.ROBOTS_NOINDEX = "";
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("handle", () => {
  it("fills the head script placeholder once with the locale picker", async () => {
    const chunks: (string | undefined)[] = [];
    await run(requestEvent("/"), html(), (transform) => {
      chunks.push(transform({ html: `<head>${UI_LOCALE_HEAD_SCRIPT_PLACEHOLDER}</head>` }));
      chunks.push(transform({ html: `<body>${UI_LOCALE_HEAD_SCRIPT_PLACEHOLDER}</body>` }));
    });
    expect(chunks[0]).toContain("<script>");
    expect(chunks[0]).not.toContain(UI_LOCALE_HEAD_SCRIPT_PLACEHOLDER);
    // The script names the dictionary files the layout renders with.
    expect(chunks[0]).toContain("sekai-viewer-neo/common");
    expect(chunks[0]).toContain("shared/shared");
    expect(chunks[1]).toBe(`<body>${UI_LOCALE_HEAD_SCRIPT_PLACEHOLDER}</body>`);
  });

  it("applies the edge cache headers of the route's tier", async () => {
    const answer = await run(requestEvent("/library"), html());
    expect(await answer.text()).toBe("<!doctype html><p>page</p>");
    expect(answer.headers.get("cache-control")).toBe("public, max-age=0");
    expect(answer.headers.get("cloudflare-cdn-cache-control")).toBe(
      "max-age=60, stale-while-revalidate=3600"
    );
    expect(answer.headers.get("cache-tag")).toBe("neo-pages,neo-pages-neo.test");
    expect(answer.headers.get("x-robots-tag")).toBeNull();
  });

  it("keeps a route without a tier off the edge", async () => {
    const answer = await run(requestEvent("/unknown"), html());
    expect(answer.headers.get("cache-control")).toBe("private, no-store");
    expect(answer.headers.get("cloudflare-cdn-cache-control")).toBeNull();
  });

  it("leaves the answer alone while PAGE_CACHE is off", async () => {
    env.PAGE_CACHE = "false";
    const response = html();
    const answer = await run(requestEvent("/library"), response);
    expect(answer).toBe(response);
    expect(answer.headers.get("cache-control")).toBeNull();
  });

  it("marks every answer noindex on a non-production host", async () => {
    env.ROBOTS_NOINDEX = "true";
    const answer = await run(requestEvent("/library"), html());
    expect(answer.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(answer.headers.get("cache-tag")).toBe("neo-pages,neo-pages-neo.test");
  });
});

describe("handleError", () => {
  const failure = (
    kind: "unknown" | "expected",
    error: unknown,
    locals: App.Locals = {},
    method = "POST"
  ) => {
    const event = {
      request: new Request("https://neo.test/secret?token=abc", { method }),
      route: { id: "/event/[region]/[id]" },
      locals
    } as unknown as RequestEvent;
    return {
      locals,
      result: handleError({
        kind,
        error,
        event,
        status: 500,
        message: "x"
      } as unknown as ErrorInput)
    };
  };

  it("hands an unexpected error the generic message and a correlation id", () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { result, locals } = failure("unknown", new Error("boom"));
    expect(result).toEqual({
      message: "Internal Error",
      errorId: expect.stringMatching(/^[0-9a-f-]{36}$/)
    });
    expect(locals.edgeCache).toBe("skip");
    expect(logged).toHaveBeenCalledTimes(1);
    const [label, details, trail] = logged.mock.calls[0] as [
      string,
      Record<string, unknown>,
      string
    ];
    expect(label).toBe("sekai-viewer-neo: unexpected server error");
    expect(details).toEqual({
      errorId: (result as { errorId: string }).errorId,
      status: 500,
      method: "POST",
      routeId: "/event/[region]/[id]"
    });
    expect(trail).toContain("Error: boom");
    // Neither the URL nor its query reach the log.
    expect(JSON.stringify(logged.mock.calls)).not.toContain("token=abc");
    expect(JSON.stringify(logged.mock.calls)).not.toContain("/secret");
  });

  it("logs the whole cause chain, once per error", () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const root = new Error("root", { cause: "plain reason" });
    const top = new Error("top", { cause: root });
    failure("unknown", top);
    const trail = String(logged.mock.calls[0]?.[2]);
    expect(trail).toContain("Error: top");
    expect(trail).toContain("\nCaused by: ");
    expect(trail).toContain("Error: root");
    expect(trail.endsWith("\nCaused by: plain reason")).toBe(true);
  });

  it("stops at a cause that loops back", () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const first = new Error("first");
    const second = new Error("second", { cause: first });
    first.cause = second;
    failure("unknown", first);
    const trail = String(logged.mock.calls[0]?.[2]);
    expect(trail.match(/Error: first/g)).toHaveLength(1);
    expect(trail.match(/Error: second/g)).toHaveLength(1);
  });

  it("describes an error without a stack by its name and message", () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const bare = new Error("no stack");
    bare.stack = undefined;
    failure("unknown", bare);
    expect(String(logged.mock.calls[0]?.[2])).toContain("Error: no stack");
  });

  it("logs a thrown value that is not an error as text", () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    failure("unknown", "just a string");
    expect(String(logged.mock.calls[0]?.[2])).toBe("\njust a string");
  });

  it("keeps the default message of an expected error and does not log it", () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { result, locals } = failure("expected", new Error("not found"));
    expect(result).toBeUndefined();
    expect(logged).not.toHaveBeenCalled();
    // The answer still stays off the edge.
    expect(locals.edgeCache).toBe("skip");
  });
});

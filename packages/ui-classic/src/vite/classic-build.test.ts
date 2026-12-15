import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join, sep } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Plugin, ViteDevServer } from "vite";
import {
  ignoreClassicBuildOutput,
  readClassicBasePath,
  rebornStaticPlugin,
  routeKeyPlugin
} from "./classic-build.js";

describe("CLASSIC_BASE_PATH", () => {
  it("defaults to the root of the site's own host", () => {
    expect(readClassicBasePath(undefined)).toBe("");
    expect(readClassicBasePath("")).toBe("");
    expect(readClassicBasePath(" / ")).toBe("");
  });

  it("drops a trailing slash and rejects values SvelteKit would refuse", () => {
    expect(readClassicBasePath("/old/classic/")).toBe("/old/classic");
    expect(() => readClassicBasePath("classic")).toThrow();
    expect(() => readClassicBasePath("/a b")).toThrow();
  });

  it("accepts one or more segments of unreserved URL characters", () => {
    expect(readClassicBasePath("/classic")).toBe("/classic");
    expect(readClassicBasePath("  /a.b_c~d-e/F9  ")).toBe("/a.b_c~d-e/F9");
    expect(readClassicBasePath("/x///")).toBe("/x");
  });

  it("rejects an empty segment inside the path", () => {
    expect(() => readClassicBasePath("//classic")).toThrow(
      "CLASSIC_BASE_PATH must be empty or a path such as /classic."
    );
    expect(() => readClassicBasePath("/old//classic")).toThrow();
  });

  it("rejects reserved and non-ASCII characters in a segment", () => {
    for (const value of ["/a?b", "/a#b", "/a%20b", "/クラシック", "/a/b:c", "/a\\b"]) {
      expect(() => readClassicBasePath(value), value).toThrow();
    }
  });

  it("accepts and rejects exactly what the former single regular expression did", () => {
    const former = /^(?:\/[A-Za-z0-9._~-]+)+$/;
    const samples = ["/a", "/a/b", "a/b", "/a//b", "//", "/a/", "/-/~", "/ä", "/a b/c", "/a/b/c.d"];
    for (const sample of samples) {
      const accepted = (() => {
        try {
          readClassicBasePath(sample);
          return true;
        } catch {
          return false;
        }
      })();
      const trimmed = sample.replace(/\/+$/, "");
      expect(accepted, sample).toBe(trimmed === "" || former.test(trimmed));
    }
  });
});

const callHook = <T>(hook: unknown, ...args: unknown[]): T => {
  const handler = typeof hook === "function" ? hook : (hook as { handler: unknown }).handler;
  return (handler as (...values: unknown[]) => T)(...args);
};

describe("routeKeyPlugin", () => {
  const plugin = routeKeyPlugin();

  it("resolves every ?route-key import to one shared module", () => {
    const first = callHook<string | null>(plugin.resolveId, "/src/routes/a/+page.svelte?route-key");
    const second = callHook<string | null>(plugin.resolveId, "/src/routes/b/+page.ts?route-key");
    expect(first).toBe("\0classic-route-key");
    expect(second).toBe(first);
  });

  it("leaves other imports to the next resolver", () => {
    expect(callHook(plugin.resolveId, "/src/routes/a/+page.svelte")).toBeNull();
    expect(callHook(plugin.resolveId, "/src/route-key.ts")).toBeNull();
  });

  it("loads the shared module as an empty default export and nothing else", () => {
    expect(callHook(plugin.load, "\0classic-route-key")).toBe("export default null;");
    expect(callHook(plugin.load, "/src/lib/other.ts")).toBeNull();
  });

  it("runs before other plugins", () => {
    expect(plugin.enforce).toBe("pre");
  });
});

type Middleware = (request: IncomingMessage, response: ServerResponse, next: () => void) => void;

const writeTree = (root: string, files: Record<string, string>): void => {
  for (const [file, content] of Object.entries(files)) {
    const path = join(root, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  }
};

describe("rebornStaticPlugin", () => {
  let root: string;
  let rebornStaticDir: string;
  let classicStaticDir: string;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "classic-build-"));
    rebornStaticDir = join(root, "reborn-static");
    classicStaticDir = join(root, "classic-static");
    writeTree(rebornStaticDir, {
      "chr_ts/miku.png": "reborn-miku",
      "sprite.SVG": "<svg/>",
      "data.bin": "binary",
      "shared.css": "reborn-css",
      "nested/deep/file.json": "{}"
    });
    writeTree(classicStaticDir, { "shared.css": "classic-css" });
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  const createPlugin = (basePath = "/classic"): Plugin =>
    rebornStaticPlugin({ rebornStaticDir, classicStaticDir, basePath });

  const middlewareOf = (plugin: Plugin): Middleware => {
    let middleware: Middleware | undefined;
    const server = {
      middlewares: {
        use: (handler: Middleware) => {
          middleware = handler;
        }
      }
    } as unknown as ViteDevServer;
    callHook(plugin.configureServer, server);
    if (!middleware) throw new Error("configureServer registered no middleware");
    return middleware;
  };

  const serve = (plugin: Plugin, url: string | undefined) => {
    const response = { setHeader: vi.fn(), end: vi.fn() };
    const next = vi.fn();
    middlewareOf(plugin)({ url } as IncomingMessage, response as unknown as ServerResponse, next);
    return { response, next };
  };

  describe("in dev", () => {
    it("answers a Reborn static file below the base path with its content type", () => {
      const { response, next } = serve(createPlugin(), "/classic/chr_ts/miku.png?v=1");
      expect(next).not.toHaveBeenCalled();
      expect(response.setHeader).toHaveBeenCalledWith("content-type", "image/png");
      expect(String(response.end.mock.calls[0]?.[0])).toBe("reborn-miku");
    });

    it("matches the content type case-insensitively", () => {
      const { response } = serve(createPlugin(), "/classic/sprite.SVG");
      expect(response.setHeader).toHaveBeenCalledWith("content-type", "image/svg+xml");
    });

    it("falls back to a binary content type for unknown extensions", () => {
      const { response } = serve(createPlugin(), "/classic/data.bin");
      expect(response.setHeader).toHaveBeenCalledWith("content-type", "application/octet-stream");
    });

    it("decodes the request path before looking the file up", () => {
      writeTree(rebornStaticDir, { "with space.json": "{}" });
      const { response, next } = serve(createPlugin(), "/classic/with%20space.json");
      expect(next).not.toHaveBeenCalled();
      expect(response.setHeader).toHaveBeenCalledWith("content-type", "application/json");
    });

    it("passes on a request outside the base path", () => {
      const { response, next } = serve(createPlugin(), "/other/chr_ts/miku.png");
      expect(next).toHaveBeenCalledOnce();
      expect(response.end).not.toHaveBeenCalled();
    });

    it("passes on a request without a URL", () => {
      const { next } = serve(createPlugin(), undefined);
      expect(next).toHaveBeenCalledOnce();
    });

    it("passes on a file Reborn does not have", () => {
      const { response, next } = serve(createPlugin(), "/classic/missing.png");
      expect(next).toHaveBeenCalledOnce();
      expect(response.end).not.toHaveBeenCalled();
    });

    it("lets the classic folder's own file win", () => {
      const { response, next } = serve(createPlugin(), "/classic/shared.css");
      expect(next).toHaveBeenCalledOnce();
      expect(response.end).not.toHaveBeenCalled();
    });

    it("serves from the root when the base path is empty", () => {
      const { response, next } = serve(createPlugin(""), "/nested/deep/file.json");
      expect(next).not.toHaveBeenCalled();
      expect(String(response.end.mock.calls[0]?.[0])).toBe("{}");
    });

    it("serves nothing when the Reborn folder does not exist", () => {
      rebornStaticDir = join(root, "absent");
      const { next } = serve(createPlugin(), "/classic/chr_ts/miku.png");
      expect(next).toHaveBeenCalledOnce();
    });
  });

  describe("in a build", () => {
    const writeBundle = (plugin: Plugin, dir: string | undefined): void => {
      callHook(plugin.writeBundle, { dir }, {});
    };

    it("copies Reborn files the classic folder lacks into the client output", () => {
      const outDir = join(root, "build", "output", "client");
      mkdirSync(outDir, { recursive: true });
      writeBundle(createPlugin(), outDir);
      expect(readFileSync(join(outDir, "chr_ts", "miku.png"), "utf8")).toBe("reborn-miku");
      expect(readFileSync(join(outDir, "nested", "deep", "file.json"), "utf8")).toBe("{}");
      expect(existsSync(join(outDir, "shared.css"))).toBe(false);
    });

    it("keeps a file the build already wrote", () => {
      const outDir = join(root, "build", "output", "client");
      writeTree(outDir, { "data.bin": "from-build" });
      writeBundle(createPlugin(), outDir);
      expect(readFileSync(join(outDir, "data.bin"), "utf8")).toBe("from-build");
    });

    it("copies nothing into the server output or an unnamed output", () => {
      const serverDir = join(root, "build", "output", "server");
      mkdirSync(serverDir, { recursive: true });
      writeBundle(createPlugin(), serverDir);
      writeBundle(createPlugin(), undefined);
      expect(existsSync(join(serverDir, "chr_ts"))).toBe(false);
    });
  });
});

describe("ignoreClassicBuildOutput", () => {
  const classicRoot = join(sep, "repo", "apps", "classic-site");
  const ignored = ignoreClassicBuildOutput(classicRoot);
  const buildDir = join(classicRoot, "build");

  it("ignores the build folder and everything below it", () => {
    expect(ignored(buildDir)).toBe(true);
    expect(ignored(join(buildDir, "output", "client", "index.html"))).toBe(true);
  });

  it("watches the sources and look-alike folders", () => {
    expect(ignored(join(classicRoot, "src", "app.html"))).toBe(false);
    expect(ignored(`${buildDir}-cache`)).toBe(false);
    expect(ignored(classicRoot)).toBe(false);
  });
});

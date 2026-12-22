import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import { ANSWER_STORAGE_KEY, PENDING_STORAGE_KEY } from "./session.js";

describe("the sign-in script in app.html", () => {
  const html = readFileSync(new URL("../../app.html", import.meta.url), "utf8");
  const script = /<script id="neo-sign-in">([\s\S]*?)<\/script>/.exec(html)?.[1] ?? "";

  const run = (href: string, pending: boolean) => {
    const url = new URL(href);
    const store = new Map<string, string>(pending ? [[PENDING_STORAGE_KEY, "{}"]] : []);
    const replaced: unknown[][] = [];
    runInNewContext(script, {
      location: { href, hash: url.hash, pathname: url.pathname, search: url.search },
      history: { state: { kept: 1 }, replaceState: (...args: unknown[]) => replaced.push(args) },
      sessionStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => store.set(key, value)
      }
    });
    return { answer: store.get(ANSWER_STORAGE_KEY), replaced };
  };

  it("keeps the answer and takes it out of the address bar", () => {
    for (const fragment of ["#state=s&code=c", "#error=access_denied&state=s"]) {
      const href = `https://neo.test/me?region=en${fragment}`;
      const { answer, replaced } = run(href, true);
      expect(answer).toBe(href);
      expect(replaced).toEqual([[{ kept: 1 }, "", "/me?region=en"]]);
    }
  });

  it("leaves every other URL alone", () => {
    for (const [href, pending] of [
      ["https://neo.test/me", true],
      ["https://neo.test/me#about", true],
      ["https://neo.test/me#state=s&code=c", false]
    ] as const) {
      expect(run(href, pending)).toEqual({ answer: undefined, replaced: [] });
    }
  });

  it("runs before the script that may replace the URL with the visitor's server", () => {
    expect(html.indexOf('id="neo-sign-in"')).toBeLessThan(html.indexOf('id="neo-view-query"'));
  });
});

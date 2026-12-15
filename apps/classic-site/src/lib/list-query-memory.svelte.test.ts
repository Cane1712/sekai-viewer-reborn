// `rememberListQuery` on a list page: the navigation hooks are captured from the `$app/navigation`
// double, and the setup runs inside an effect root as a component's would.
import { flushSync } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type NavigationLike = {
  type: string;
  to?: { url: URL } | null;
  cancel?: () => void;
};

const navigation = vi.hoisted(() => ({
  after: [] as ((navigation: NavigationLike) => void)[],
  before: [] as ((navigation: NavigationLike) => void)[],
  goto: vi.fn<(href: string, options?: Record<string, unknown>) => Promise<void>>(async () => {})
}));
const current = vi.hoisted(() => ({ url: new URL("https://classic.test/classic/musics/jp") }));

vi.mock("$app/navigation", () => ({
  afterNavigate: (callback: (navigation: NavigationLike) => void) => {
    navigation.after.push(callback);
  },
  beforeNavigate: (callback: (navigation: NavigationLike) => void) => {
    navigation.before.push(callback);
  },
  goto: navigation.goto
}));
vi.mock("$app/state", () => ({
  page: {
    get url() {
      return current.url;
    }
  }
}));
vi.mock("#content/lib/list-return.svelte.js", () => ({
  getCurrentListUrl: () => current.url
}));

const { rememberListQuery } = await import("./list-query-memory.svelte.js");

const STORAGE_KEY = "classic_list_query_musics";
const PARAMS = ["sort_by", "composer"];
const at = (path: string): URL => new URL(path, "https://classic.test");

let destroy: (() => void) | undefined;

const setUp = (key: (url: { pathname: string }) => string | null = () => STORAGE_KEY): void => {
  destroy = $effect.root(() => {
    rememberListQuery({ key, params: PARAMS, context: ["family"] });
  });
  flushSync();
};

const arrive = (type: string, url: URL | null): void => {
  current.url = url ?? current.url;
  navigation.after[0]?.({ type, to: url ? { url } : null });
};

const settle = async (): Promise<void> => {
  await Promise.resolve();
  await Promise.resolve();
  flushSync();
};

describe("rememberListQuery", () => {
  beforeEach(() => {
    localStorage.clear();
    navigation.after.length = 0;
    navigation.before.length = 0;
    navigation.goto.mockClear();
    current.url = at("/classic/musics/jp");
  });

  afterEach(() => {
    destroy?.();
    destroy = undefined;
  });

  describe("on the navigation that opened the page", () => {
    it("opens the saved query in place of a bare list URL", () => {
      localStorage.setItem(STORAGE_KEY, "composer=A&sort_by=id");
      setUp();
      arrive("link", at("/classic/musics/jp?family=x"));
      expect(navigation.goto).toHaveBeenCalledWith(
        "/classic/musics/jp?composer=A&sort_by=id&family=x",
        { replace: true, reset: false }
      );
    });

    it("starts remembering once the saved query is open", async () => {
      localStorage.setItem(STORAGE_KEY, "composer=A");
      setUp();
      arrive("enter", at("/classic/musics/jp"));
      current.url = at("/classic/musics/jp?composer=A&name=x");
      await settle();
      expect(localStorage.getItem(STORAGE_KEY)).toBe("composer=A");
    });

    it("keeps the history entry on Back or Forward", () => {
      localStorage.setItem(STORAGE_KEY, "composer=A");
      setUp();
      arrive("popstate", at("/classic/musics/jp"));
      expect(navigation.goto).not.toHaveBeenCalled();
    });

    it("reads the page's URL when the navigation names none", () => {
      localStorage.setItem(STORAGE_KEY, "sort_by=id");
      setUp();
      current.url = at("/classic/musics/jp");
      arrive("enter", null);
      expect(navigation.goto).toHaveBeenCalledWith("/classic/musics/jp?sort_by=id", {
        replace: true,
        reset: false
      });
    });

    it("remembers the query of a URL with search criteria at once", () => {
      localStorage.setItem(STORAGE_KEY, "composer=A");
      setUp();
      arrive("link", at("/classic/musics/jp?composer=B&page=2"));
      flushSync();
      expect(navigation.goto).not.toHaveBeenCalled();
      expect(localStorage.getItem(STORAGE_KEY)).toBe("composer=B");
    });

    it("acts only on the first navigation", () => {
      setUp();
      arrive("link", at("/classic/musics/jp?composer=B"));
      localStorage.setItem(STORAGE_KEY, "composer=A");
      arrive("link", at("/classic/musics/jp"));
      expect(navigation.goto).not.toHaveBeenCalled();
    });
  });

  it("neither restores nor remembers a URL without a storage key", () => {
    localStorage.setItem(STORAGE_KEY, "composer=A");
    setUp(() => null);
    arrive("link", at("/classic/musics/jp?composer=B"));
    flushSync();
    expect(navigation.goto).not.toHaveBeenCalled();
    expect(localStorage.getItem(STORAGE_KEY)).toBe("composer=A");
  });

  it("remembers nothing before the opening navigation", () => {
    setUp();
    current.url = at("/classic/musics/jp?composer=B");
    flushSync();
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  describe("on a later link to the same list", () => {
    const leave = (type: string, url: URL | null) => {
      const cancel = vi.fn();
      navigation.before[0]?.({ type, to: url ? { url } : null, cancel });
      return cancel;
    };

    const ready = (): void => {
      setUp();
      arrive("link", at("/classic/musics/jp?composer=B"));
      flushSync();
      navigation.goto.mockClear();
    };

    it("opens the saved query instead of the bare list URL", () => {
      ready();
      const cancel = leave("link", at("/classic/musics/jp"));
      expect(cancel).toHaveBeenCalledOnce();
      expect(navigation.goto).toHaveBeenCalledWith("/classic/musics/jp?composer=B", {
        reset: false
      });
    });

    it("follows a link that carries search criteria", () => {
      ready();
      const cancel = leave("link", at("/classic/musics/jp?composer=C"));
      expect(cancel).not.toHaveBeenCalled();
      expect(navigation.goto).not.toHaveBeenCalled();
    });

    it("leaves other navigations alone", () => {
      ready();
      for (const [type, url] of [
        ["popstate", at("/classic/musics/jp")],
        ["link", at("/classic/cards/jp")],
        ["link", null]
      ] as const) {
        expect(leave(type, url)).not.toHaveBeenCalled();
      }
      expect(navigation.goto).not.toHaveBeenCalled();
    });

    it("does nothing before the opening navigation", () => {
      localStorage.setItem(STORAGE_KEY, "composer=A");
      setUp();
      expect(leave("link", at("/classic/musics/jp"))).not.toHaveBeenCalled();
    });
  });
});

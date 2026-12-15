import { describe, expect, it } from "vitest";
import { callRebornLoad, rebornHandler, toRebornEvent, withoutCookies } from "./reborn-load";

class FakeCookies {
  readonly values = new Map([["theme", "dark"]]);
  get(name: string): string | undefined {
    return this.values.get(name);
  }
  getAll(): { name: string; value: string }[] {
    return [...this.values].map(([name, value]) => ({ name, value }));
  }
}

class FakeEvent {
  route = { id: "/(classic)/card/[region]/[id]" as string | null };
  params = { region: "jp", id: "4" };
  url = new URL("https://viewer.test/classic/card/jp/4");
  cookies = new FakeCookies();
  request = new Request("https://viewer.test/classic/card/jp/4", {
    headers: { cookie: "region=tw", accept: "text/html" }
  });
  dependencies: string[] = [];
  headers: Record<string, string> = {};
  setHeaders(headers: Record<string, string>): void {
    Object.assign(this.headers, headers);
  }
  depends(key: string): void {
    this.dependencies.push(key);
  }
}

const classicEvent = () => new FakeEvent();

describe("toRebornEvent", () => {
  it("reads the route id without route groups", () => {
    expect(toRebornEvent(classicEvent()).route.id).toBe("/card/[region]/[id]");
    const root = Object.assign(classicEvent(), { route: { id: "/(classic)" } });
    expect(toRebornEvent(root).route.id).toBe("/");
    const none = Object.assign(classicEvent(), { route: { id: null } });
    expect(toRebornEvent(none).route.id).toBeNull();
  });

  it("passes other values through and keeps methods bound to the original event", () => {
    const event = classicEvent();
    const reborn = toRebornEvent(event);
    expect(reborn.params).toBe(event.params);
    expect(reborn.url).toBe(event.url);
    expect(reborn.cookies).toBe(event.cookies);

    const { depends } = reborn;
    depends("app:card");
    expect(event.dependencies).toEqual(["app:card"]);
  });

  it("leaves the original event unchanged", () => {
    const event = classicEvent();
    const route = event.route;
    void toRebornEvent(event).route;
    expect(event.route).toBe(route);
    expect(event.route.id).toBe("/(classic)/card/[region]/[id]");
  });
});

describe("callRebornLoad", () => {
  it("calls the load with the Reborn event and returns its result", async () => {
    const seen: (string | null)[] = [];
    const load = (event: { route: { id: string | null }; params: { id: string } }) => {
      seen.push(event.route.id);
      return Promise.resolve({ card: Number(event.params.id) });
    };
    await expect(callRebornLoad<{ card: number }>(load, classicEvent())).resolves.toEqual({
      card: 4
    });
    expect(seen).toEqual(["/card/[region]/[id]"]);
  });

  it("passes a rejection through", async () => {
    const failure = new Error("not found");
    const load = () => Promise.reject(failure);
    await expect(callRebornLoad(load, classicEvent())).rejects.toBe(failure);
  });
});

describe("rebornHandler", () => {
  // The shape of SvelteKit's `RequestEvent<Params, RouteId>` that matters here.
  type RebornEvent = Omit<FakeEvent, "route"> & { route: { id: "/card/[region]/[id]" } };

  it("runs the handler with Reborn's route id and the classic event's own values", async () => {
    const seen: unknown[] = [];
    const rebornGET = (event: RebornEvent) => {
      seen.push(event.route.id, event.params, event.url.pathname);
      event.setHeaders({ "cache-control": "max-age=60" });
      event.depends("app:card");
      return Promise.resolve(new Response(event.params.id));
    };
    const GET = rebornHandler(rebornGET);
    const event = classicEvent();
    const response = await GET(event);

    await expect(response.text()).resolves.toBe("4");
    expect(seen).toEqual(["/card/[region]/[id]", event.params, "/classic/card/jp/4"]);
    expect(event.headers).toEqual({ "cache-control": "max-age=60" });
    expect(event.dependencies).toEqual(["app:card"]);
    expect(event.route.id).toBe("/(classic)/card/[region]/[id]");
  });

  it("fits a classic handler type and rejects a classic event without Reborn's params", () => {
    type ClassicHandler = (event: FakeEvent) => Promise<Response>;
    const rebornGET = (event: RebornEvent) => Promise.resolve(new Response(event.params.id));
    const GET: ClassicHandler = rebornHandler(rebornGET);
    expect(typeof GET).toBe("function");

    type RenamedEvent = Omit<FakeEvent, "params"> & { params: { region: string; cardId: string } };
    // @ts-expect-error The classic route names the parameter differently.
    const renamed: (event: RenamedEvent) => Promise<Response> = rebornHandler(rebornGET);
    expect(typeof renamed).toBe("function");
  });
});

describe("withoutCookies", () => {
  it("hides cookies and keeps everything else", () => {
    const event = classicEvent();
    const anonymous = withoutCookies(event);
    expect(anonymous.cookies.get("theme")).toBeUndefined();
    expect(anonymous.cookies.getAll()).toEqual([]);
    expect(anonymous.params).toBe(event.params);
    anonymous.depends("app:live2d");
    expect(event.dependencies).toEqual(["app:live2d"]);
  });

  it("leaves the original event's cookies readable", () => {
    const event = classicEvent();
    void withoutCookies(event).cookies;
    expect(event.cookies.get("theme")).toBe("dark");
    void withoutCookies(event).request;
    expect(event.request.headers.get("cookie")).toBe("region=tw");
  });

  it("drops the cookie header from the request and keeps the rest of it", () => {
    const event = classicEvent();
    const anonymous = withoutCookies(event);
    expect(anonymous.request.headers.get("cookie")).toBeNull();
    expect(anonymous.request.headers.get("accept")).toBe("text/html");
    expect(anonymous.request.url).toBe(event.request.url);
    expect(anonymous.request).toBe(anonymous.request);
  });
});
